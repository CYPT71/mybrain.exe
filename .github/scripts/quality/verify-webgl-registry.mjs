import assert from "node:assert/strict";

globalThis.document = new EventTarget();
document.documentElement = { dataset: { shadersActive: "true" } };
document.hidden = false;
globalThis.window = new EventTarget();
const registry = await import("../../../theme/assets/js/webgl-registry.js");
const live = new Set();
const logs = [];
let peak = 0;
function scene(id, fail = false) {
  return {
    mount() { live.add(id); peak = Math.max(peak, live.size); if (fail) throw new Error("Unavailable context"); },
    unmount() { live.delete(id); logs.push(`release:${id}`); },
    resume() { logs.push(`resume:${id}`); },
    pause() { logs.push(`pause:${id}`); },
    render() {},
    destroy() { logs.push(`destroy:${id}`); },
    onContextRestored() { logs.push(`restore:${id}`); },
  };
}
const disposers = [];
for (let index = 0; index < 6; index += 1) disposers.push(registry.registerWebGlScene(`card-${index}`, scene(`card-${index}`), { priority: 100 }));
assert.equal(live.size, 4);
assert.equal(registry.webGlSceneDebugSnapshot().contexts, 4);
const interaction = registry.registerWebGlScene("turn", scene("turn"), { priority: 300 });
assert.ok(live.has("turn"));
assert.equal(live.size, 4);
registry.resumeWebGlScene("card-0");
assert.equal(registry.isWebGlSceneActive("card-0"), true, "Resuming an active scene must remain possible at capacity.");
assert.equal(registry.renderWebGlScene("card-0"), true);
assert.equal(registry.renderWebGlScene("card-5"), false);
assert.equal(registry.webGlSceneDebugSnapshot().scenes.find(({ id }) => id === "card-0").frames, 1);
registry.setWebGlSceneVisible("turn", false);
assert.ok(!live.has("turn"));
assert.ok(live.has("card-3"), "Lower-priority scenes resume when a slot is freed.");
registry.pauseWebGlScene("card-0");
assert.ok(!live.has("card-0"));
registry.resumeWebGlScene("card-0");
assert.ok(live.has("card-0"));
const replacement = registry.registerWebGlScene("card-0", scene("replacement"), { priority: 100 });
assert.ok(logs.includes("destroy:card-0"));
disposers[0]();
assert.ok(registry.webGlSceneDebugSnapshot().scenes.some(({ id }) => id === "card-0"), "Stale disposers cannot destroy a replacement scene.");
const loss = new Event("webglcontextlost", { cancelable: true });
registry.webGlContextLost("card-1", loss);
assert.ok(loss.defaultPrevented);
assert.equal(registry.isWebGlSceneActive("card-1"), false);
registry.webGlContextRestored("card-1");
assert.ok(logs.includes("restore:card-1"));
assert.equal(registry.isWebGlSceneActive("card-1"), true);
document.hidden = true;
document.dispatchEvent(new Event("visibilitychange"));
assert.equal(live.size, 0);
assert.equal(registry.webGlSceneDebugSnapshot().active, 0);
document.hidden = false;
document.dispatchEvent(new Event("visibilitychange"));
assert.equal(live.size, 4);
window.dispatchEvent(new CustomEvent("mybrain:shaders-change", { detail: { active: false } }));
assert.equal(live.size, 0);
window.dispatchEvent(new CustomEvent("mybrain:shaders-change", { detail: { active: true } }));
assert.equal(live.size, 4);
const broken = registry.registerWebGlScene("broken", scene("broken", true), { priority: 500 });
assert.ok(!live.has("broken"), "Partial mounts are cleaned up after an allocation error.");
assert.equal(live.size, 4, "Failed scenes return their slot to a waiting scene.");
assert.ok(peak <= 4, `Context limit exceeded: ${peak}`);
broken();
interaction();
replacement();
disposers.forEach((dispose) => dispose());
assert.equal(live.size, 0);
assert.equal(registry.webGlSceneDebugSnapshot().registered, 0);
console.log("Verified WebGL priorities, four-context limit, replacement, visibility, OFF/ON, context restoration, metrics and failure cleanup.");
