import { registerHooks } from "node:module";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const cacheStub = "data:text/javascript," + encodeURIComponent(`
  export function revalidateTag() {}
  export function revalidatePath() {}
  export function unstable_cache(fn) { return fn; }
`);

const serverStub = "data:text/javascript," + encodeURIComponent(`
  export function after(task) { if (typeof task === "function") queueMicrotask(task); }
`);

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/cache" || specifier === "next/cache.js") {
      return { shortCircuit: true, url: cacheStub };
    }
    if (specifier === "next/server" || specifier === "next/server.js") {
      return { shortCircuit: true, url: serverStub };
    }
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (specifier.startsWith(".") && !specifier.endsWith(".ts") && !specifier.endsWith(".js") && !specifier.endsWith(".mjs")) {
        const resolved = nextResolve(`${specifier}.ts`, context);
        if (existsSync(fileURLToPath(resolved.url))) return resolved;
      }
      throw error;
    }
  }
});
