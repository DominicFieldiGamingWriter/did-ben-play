import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const workflow = readFileSync(new URL("../.github/workflows/refresh.yml", import.meta.url), "utf8");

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
