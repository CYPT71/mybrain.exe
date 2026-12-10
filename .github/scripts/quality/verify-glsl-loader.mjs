import assert from "node:assert/strict";
import { loadGlsl } from "../../../theme/assets/js/glsl-loader.js";

const originalFetch = globalThis.fetch;
const originalTimeout = globalThis.setTimeout;
try {
  let requests = 0;
  globalThis.fetch = async () => {
    requests += 1;
    return new Response("void main() {}", { status: requests === 1 ? 503 : 200 });
  };
  const first = loadGlsl("retry.glsl", "http://localhost/");
  assert.equal(first, loadGlsl("retry.glsl", "http://localhost/"));
  await assert.rejects(first, /Unable to load GLSL/);
  assert.equal(await loadGlsl("retry.glsl", "http://localhost/"), "void main() {}");
  await loadGlsl("retry.glsl", "http://localhost/");
  assert.equal(requests, 2, "Successful sources remain cached; failures can be retried.");

  globalThis.setTimeout = (callback) => originalTimeout(callback, 5);
  globalThis.fetch = (_url, { signal }) => new Promise((_resolve, reject) => {
    signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
  });
  await assert.rejects(loadGlsl("timeout.glsl", "http://localhost/"), { name: "AbortError" });
  globalThis.fetch = async () => new Response("recovered");
  assert.equal(await loadGlsl("timeout.glsl", "http://localhost/"), "recovered");
  console.log("Verified GLSL request sharing, success caching, retry after failure and timeout.");
} finally {
  globalThis.fetch = originalFetch;
  globalThis.setTimeout = originalTimeout;
}
