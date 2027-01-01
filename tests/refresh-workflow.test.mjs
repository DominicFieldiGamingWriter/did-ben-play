import test from "node:test";
import assert from "node:assert/strict";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const workflow = readFileSync(new URL("../.github/workflows/refresh.yml", import.meta.url), "utf8");
const EXPECTED_SHA = "abc123pushedsha";

test("post-merge workflow waits for the pushed production SHA before refresh and backfill", () => {
  assert.match(workflow, /\/api\/refresh\?check_build=1/);
  assert.match(workflow, /SECONDS \+ 600/);
  assert.match(workflow, /delay=\$\(\(delay \* 2\)\)/);
  assert.match(workflow, /Production never served the pushed SHA \$EXPECTED_SHA within 10 minutes/);
  assert.match(workflow, /Refresh still reported older build \$refresh_sha/);
  assert.match(workflow, /Refresh never completed on the pushed SHA \$EXPECTED_SHA within 10 minutes/);
  assert.match(workflow, /Season match archive backfill complete/);
  assert.match(workflow, /remaining" = "0"/);
  assert.match(workflow, /exit 1/);
  assert.match(workflow, /secrets\.SITE_URL/);
  assert.match(workflow, /secrets\.CRON_SECRET/);
  assert.doesNotMatch(workflow, /seq 1 36/);
});

test("backfill requires ok true and the pushed build_sha before treating remaining 0 as complete", () => {
  assert.match(workflow, /backfill_ok" != "true"/);
  assert.match(workflow, /backfill_sha" != "\$EXPECTED_SHA"/);
  assert.match(workflow, /Backfill response must have ok true and build_sha \$EXPECTED_SHA/);
});

test("data-writing steps fail fast on 4xx and stop 5xx after 2 retries", () => {
  assert.match(workflow, /client errors are not retried/);
  assert.match(workflow, /after 2 retries/);
  assert.match(workflow, /network error or timeout/);
});

test("backfill rejects remaining 0 when build_sha is missing or ok is false", () => {
  for (const body of [
    { ok: true, remaining: 0 },
    { ok: true, remaining: 0, build_sha: null },
    { ok: false, remaining: 0, build_sha: EXPECTED_SHA }
  ]) {
    const result = runStep("Backfill season match archive", [{ status: 200, body }]);
    assert.notEqual(result.status, 0, JSON.stringify(body));
    assert.match(result.stderr, /ok true and build_sha/);
    assert.equal(result.calls, 1);
  }
});

test("backfill stops when remaining has not reached a new minimum in 3 passes", () => {
  assert.match(workflow, /Backfill made no progress/);
  const result = runStep("Backfill season match archive", [
    { status: 200, body: { ok: true, remaining: 5, processed: 4, build_sha: EXPECTED_SHA, skipped: [] } },
    { status: 200, body: { ok: true, remaining: 5, processed: 4, build_sha: EXPECTED_SHA, skipped: [] } },
    { status: 200, body: { ok: true, remaining: 5, processed: 4, build_sha: EXPECTED_SHA, skipped: [] } },
    { status: 200, body: { ok: true, remaining: 5, processed: 4, build_sha: EXPECTED_SHA, skipped: [] } }
  ]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /did not reach a new minimum in 3 passes/);
  assert.equal(result.calls, 4);
});

test("backfill reports deferred when a live match skips the write", () => {
  const result = runStep("Backfill season match archive", [
    { status: 200, body: { ok: true, remaining: 2, processed: 2, build_sha: EXPECTED_SHA, skipped: [], skippedWrite: true, reason: "live_match" } }
  ]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /deferred/);
  assert.doesNotMatch(result.stdout, /backfill complete/);
  assert.equal(result.calls, 1);
});

test("backfill completes only when ok is true, build_sha matches, and remaining is 0", () => {
  const result = runStep("Backfill season match archive", [
    { status: 200, body: { ok: true, remaining: 0, build_sha: EXPECTED_SHA, skipped: [] } }
  ]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Season match archive backfill complete/);
});

test("backfill retries a SHA mismatch and a timeout, then succeeds", () => {
  const result = runStep("Backfill season match archive", [
    { status: 200, body: { ok: true, remaining: 0, build_sha: "older-sha" } },
    { curlExit: 28 },
    { status: 200, body: { ok: true, remaining: 0, build_sha: EXPECTED_SHA, skipped: [] } }
  ]);
  assert.equal(result.status, 0, result.stderr + result.stdout);
  assert.equal(result.calls, 3);
});

test("backfill fails immediately on 401 and 403", () => {
  for (const status of [401, 403, 404]) {
    const result = runStep("Backfill season match archive", [{ status, body: { ok: false } }]);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, new RegExp(`HTTP ${status}`));
    assert.equal(result.calls, 1);
  }
});

test("backfill retries a 5xx twice and then fails", () => {
  const result = runStep("Backfill season match archive", [
    { status: 500, body: { ok: false } },
    { status: 503, body: { ok: false } },
    { status: 500, body: { ok: false } }
  ]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /after 2 retries/);
  assert.equal(result.calls, 3);
});

test("refresh fails immediately on 401 and retries a timeout", () => {
  const unauthorized = runStep("Refresh player data after verified production deployment", [
    { status: 401, body: { ok: false } }
  ]);
  assert.notEqual(unauthorized.status, 0);
  assert.equal(unauthorized.calls, 1);

  const recovered = runStep("Refresh player data after verified production deployment", [
    { curlExit: 28 },
    { status: 200, body: { ok: true, build_sha: EXPECTED_SHA } }
  ]);
  assert.equal(recovered.status, 0, recovered.stderr + recovered.stdout);
  assert.equal(recovered.calls, 2);
});

function mockJq() {
  return `#!/usr/bin/env python3
import json, sys
raw = "-r" in sys.argv
filt = sys.argv[-1]
data = json.load(sys.stdin)
if filt.startswith("{"):
    print(json.dumps(data))
    raise SystemExit(0)
key = filt.split()[0].lstrip(".")
value = data.get(key) if isinstance(data, dict) else None
if "//" in filt:
    fallback = filt.split("//", 1)[1].strip()
    if value is None:
        if fallback == "empty":
            raise SystemExit(0)
        if fallback == "false":
            value = False
        else:
            value = fallback.strip('"')
if raw:
    if isinstance(value, bool):
        print("true" if value else "false")
    elif value is None:
        print("")
    else:
        print(value)
else:
    print(json.dumps(value))
`;
}

function stepScript(name) {
  const start = workflow.indexOf(`- name: ${name}`);
  assert.notEqual(start, -1, name);
  const runAt = workflow.indexOf("run: |", start);
  const lines = workflow.slice(runAt).split("\n").slice(1);
  const body = [];
  for (const line of lines) {
    if (line.startsWith("          ")) body.push(line.slice(10));
    else if (line.trim() === "") body.push("");
    else break;
  }
  return body.join("\n");
}

function runStep(name, responses) {
  const dir = mkdtempSync(join(tmpdir(), "ben-workflow-"));
  const log = join(dir, "calls.log");
  const queue = join(dir, "queue.json");
  writeFileSync(queue, JSON.stringify(responses));
  writeFileSync(log, "");
  writeFileSync(join(dir, "curl"), `#!/usr/bin/env bash
set -euo pipefail
out=""
prev=""
for arg in "$@"; do
  if [ "$prev" = "--output" ]; then out="$arg"; fi
  prev="$arg"
done
python3 - "$MOCK_QUEUE" "$MOCK_LOG" "$out" <<'PY'
import json, sys
queue_path, log_path, out_path = sys.argv[1:4]
queue = json.load(open(queue_path))
with open(log_path) as fh:
    calls = len([line for line in fh if line.strip()])
if calls >= len(queue):
    raise SystemExit("mock curl queue exhausted")
item = queue[calls]
open(log_path, "a").write("call\\n")
if item.get("curlExit"):
    raise SystemExit(item["curlExit"])
body = item.get("body", "")
if not isinstance(body, str):
    body = json.dumps(body)
open(out_path, "w").write(body)
print(item.get("status", 200), end="")
PY
`);
  writeFileSync(join(dir, "sleep"), "#!/usr/bin/env bash\nexit 0\n");
  writeFileSync(join(dir, "jq"), mockJq());
  chmodSync(join(dir, "curl"), 0o755);
  chmodSync(join(dir, "sleep"), 0o755);
  chmodSync(join(dir, "jq"), 0o755);
  const result = spawnSync("bash", ["-c", stepScript(name)], {
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${dir}:${process.env.PATH}`,
      SITE_URL: "https://example.test",
      CRON_SECRET: "secret",
      EXPECTED_SHA,
      MOCK_QUEUE: queue,
      MOCK_LOG: log
    }
  });
  const calls = readFileSync(log, "utf8").trim().split("\n").filter(Boolean).length;
  return { status: result.status, stdout: result.stdout, stderr: result.stderr, calls };
}
