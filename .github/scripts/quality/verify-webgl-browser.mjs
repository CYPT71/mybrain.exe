/**
 * Real theme modules and WebGL contexts in Chromium/SwiftShader.
 * Same _site argument, PLAYWRIGHT_MODULE and CHROMIUM_EXECUTABLE as verify-site-browser.mjs.
 */
import assert from "node:assert/strict";
import { openThemeBrowser } from "./theme-browser.mjs";
const fixture = (prefix) => `<!doctype html><html data-shaders-active="true"><head>
<link rel="stylesheet" href="${prefix}/assets/theme/css/style.css">
<script src="${prefix}/assets/theme/js/shader-activation.js" defer></script>
<style>body{min-height:1800px}.cards{display:grid;grid-template-columns:repeat(3,260px);gap:10px}.three-shader-card{width:260px;height:180px;min-height:0;margin:0}.article-page{width:700px;max-width:90%;margin:16px;padding:24px}.site-header{position:relative}</style>
</head><body><canvas id="ink-grain"></canvas><header class="site-header">Bureau</header>
<div class="cards">${Array.from({ length: 6 }, (_, index) => `<section data-three-shader-card class="three-shader-card" data-variant="${index % 2 ? "neural-network" : "metal"}"><canvas></canvas><span data-shader-status></span><button hidden data-shader-retry>Réessayer</button></section>`).join("")}</div>
<main><article class="article-page" data-journal-root="${prefix}/ressources/"><p>Texte à préserver</p><pre><code>const livre = true;</code></pre><svg width="50" height="20"><rect width="50" height="20" fill="green"/></svg></article></main></body></html>`;
const harness = await openThemeBrowser({ "/__webgl-check__/": fixture });
const { browser, origin } = harness;
const errors = [];
async function instrument(page) {
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (/too many active WebGL|VALIDATE_STATUS|shader error|precisions .* differ/i.test(message.text())) errors.push(message.text()); });
  await page.addInitScript(() => {
    const live = new Set();
    window.gpuStats = { peak: 0, created: 0, live: 0, ballBuffers: [] };
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (...args) {
      const gl = getContext.apply(this, args);
      if (!gl || !/^webgl2?$/.test(args[0]) || this.dataset.instrumented) return gl;
      this.dataset.instrumented = "true";
      const canvas = this;
      function acquired() { live.add(canvas); window.gpuStats.live = live.size; window.gpuStats.peak = Math.max(window.gpuStats.peak, live.size); }
      function released() { live.delete(canvas); window.gpuStats.live = live.size; }
      window.gpuStats.created += 1;
      acquired();
      canvas.addEventListener("webglcontextlost", released);
      canvas.addEventListener("webglcontextrestored", acquired);
      const getExtension = gl.getExtension.bind(gl);
      gl.getExtension = (name) => {
        const extension = getExtension(name);
        if (name !== "WEBGL_lose_context" || !extension) return extension;
        return { loseContext() { released(); extension.loseContext(); }, restoreContext() { extension.restoreContext(); } };
      };
      const bufferData = gl.bufferData.bind(gl);
      gl.bufferData = (...values) => {
        if (canvas.classList.contains("paper-ball-webgl")) window.gpuStats.ballBuffers.push(values[1].length);
        return bufferData(...values);
      };
      return gl;
    };
  });
}
async function setup(page, decorations = false) {
  await instrument(page);
  await page.goto(origin + "/__webgl-check__/");
  await page.evaluate(async ({ origin, decorations }) => {
    window.registry = await import(origin + "/assets/theme/js/webgl-registry.js");
    window.destinations = [];
    window.siteNavigate = (url) => {
      window.destinations.push({ url, time: performance.now() });
      document.dispatchEvent(new CustomEvent("site:before-navigation"));
    };
    await import(origin + "/assets/theme/js/paper-actions.js");
    if (decorations) await Promise.all(["webgl-materials", "living-room-shader", "three-shader-card"].map((name) => import(`${origin}/assets/theme/js/${name}.js`)));
  }, { origin, decorations });
}
async function startDiscard(page) {
  return page.evaluate(() => {
    const article = document.querySelector(".article-page");
    article.classList.remove("is-discarded", "is-folding");
    article.style.removeProperty("--paper-opacity");
    window.startedDiscard = performance.now();
    window.dispatchEvent(new CustomEvent("mybrain:discard-reader", { cancelable: true, detail: { page: article } }));
    return window.destinations.length;
  });
}
async function verifyContextRestoration(page, selector, id) {
  await page.evaluate((selector) => {
    const canvas = document.querySelector(selector);
    const gl = canvas.getContext(canvas.classList.contains("three-shader-card-canvas") ? "webgl2" : "webgl");
    window.lostExtension = gl.getExtension("WEBGL_lose_context");
    window.lostExtension.loseContext();
  }, selector);
  await page.waitForFunction((id) => registry.webGlSceneDebugSnapshot().scenes.some((scene) => scene.id === id && scene.lost), id);
  await page.waitForTimeout(150);
  await page.evaluate(() => window.lostExtension.restoreContext());
  await page.waitForFunction((id) => registry.webGlSceneDebugSnapshot().scenes.some((scene) => scene.id === id && !scene.lost && scene.active), id);
}
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await setup(page, true);
  await page.waitForFunction(() => registry.webGlSceneDebugSnapshot().scenes.filter((scene) => scene.id.startsWith("card-") && scene.frames > 1).length === 4, null, { timeout: 45000 });
  assert.equal(await page.evaluate(() => registry.webGlSceneDebugSnapshot().contexts), 4);
  assert.ok(await page.evaluate(() => gpuStats.peak <= 4));
  await page.evaluate(() => document.querySelector(".cards").style.marginTop = "3000px");
  await page.waitForFunction(() => registry.webGlSceneDebugSnapshot().scenes.every((scene) => !scene.id.startsWith("card-") || !scene.mounted));
  const pausedFrames = await page.evaluate(() => registry.webGlSceneDebugSnapshot().scenes.filter((scene) => scene.id.startsWith("card-")).map((scene) => scene.frames));
  await page.waitForTimeout(300);
  assert.deepEqual(await page.evaluate(() => registry.webGlSceneDebugSnapshot().scenes.filter((scene) => scene.id.startsWith("card-")).map((scene) => scene.frames)), pausedFrames);
  await page.evaluate(() => { Object.defineProperty(document, "hidden", { configurable: true, value: true }); document.dispatchEvent(new Event("visibilitychange")); });
  assert.equal(await page.evaluate(() => gpuStats.live), 0);
  await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event("visibilitychange")); window.activateMyBrainShaders(false); });
  assert.equal(await page.evaluate(() => registry.webGlSceneDebugSnapshot().contexts), 0);
  await page.evaluate(() => { window.activateMyBrainShaders(true); document.querySelector(".cards").style.marginTop = "0"; });
  await page.waitForFunction(() => registry.webGlSceneDebugSnapshot().scenes.filter((scene) => scene.id.startsWith("card-") && scene.active).length === 4);
  const cardId = await page.evaluate(() => registry.webGlSceneDebugSnapshot().scenes.find((scene) => scene.id.startsWith("card-") && scene.active).id);
  const activeCanvas = `[data-three-shader-card]:nth-child(${Number(cardId.split("-")[1])}) canvas`;
  await verifyContextRestoration(page, activeCanvas, cardId);
  await page.evaluate(() => { document.querySelector(".cards").remove(); document.dispatchEvent(new Event("site:navigation")); });
  await page.waitForFunction(() => registry.webGlSceneDebugSnapshot().registered === 2);
  await verifyContextRestoration(page, ".webgl-material-stage", "decorative-materials");
  await verifyContextRestoration(page, "#ink-grain", "living-room");
  console.log("PASS real Three.js cards, four-context limit, priorities, offscreen pause, hidden tab, OFF/ON and restoration of all decorative scenes.");

  await startDiscard(page);
  await page.waitForSelector(".paper-ball.is-webgl-ready");
  const visual = await page.evaluate(() => {
    const result = {
      transform: getComputedStyle(document.querySelector(".article-page")).transform,
      filters: [...document.querySelectorAll("pre, code, svg")].map((node) => getComputedStyle(node).filter),
      trashOpacity: getComputedStyle(document.querySelector(".paper-trashcan")).opacity,
      buffers: gpuStats.ballBuffers,
    };
    window.activateMyBrainShaders(false);
    result.canvasAfterOff = document.querySelectorAll(".paper-ball-webgl").length;
    result.sceneAfterOff = document.querySelectorAll(".paper-discard-scene").length;
    result.fallbackVisibility = getComputedStyle(document.querySelector(".paper-ball-core")).visibility;
    return result;
  });
  assert.equal(visual.transform, "none");
  assert.deepEqual(visual.filters, ["none", "none", "none"]);
  assert.equal(visual.trashOpacity, "1");
  assert.ok(visual.buffers.includes(1617 * 3) && visual.buffers.includes(3072 * 3));
  assert.equal(visual.canvasAfterOff, 0);
  assert.equal(visual.sceneAfterOff, 1);
  assert.equal(visual.fallbackVisibility, "visible");
  await page.waitForFunction(() => destinations.length === 1);
  assert.ok(await page.evaluate(() => destinations[0].time - startedDiscard >= 1700));
  assert.equal(await page.locator(".paper-discard-scene").count(), 0);
  await page.evaluate(() => window.activateMyBrainShaders(true));

  const destinationCount = await startDiscard(page);
  await page.waitForSelector(".paper-ball.is-webgl-ready");
  await page.evaluate(() => document.dispatchEvent(new Event("site:before-navigation")));
  assert.equal(await page.locator(".paper-discard-scene").count(), 0);
  assert.equal(await page.locator(".article-page.is-discarded").count(), 0);
  await page.waitForTimeout(1900);
  assert.equal(await page.evaluate(() => destinations.length), destinationCount);
  await startDiscard(page);
  await page.waitForSelector(".paper-ball.is-webgl-ready");
  await page.evaluate(() => window.dispatchEvent(new Event("resize")));
  assert.equal(await page.locator(".paper-discard-scene").count(), 0);
  await page.waitForTimeout(1900);
  assert.equal(await page.evaluate(() => destinations.length), destinationCount);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await startDiscard(page);
  assert.equal(await page.locator(".paper-discard-scene").count(), 0);
  assert.equal(await page.evaluate(() => destinations.length), destinationCount + 1);
  await page.close();
  console.log("PASS paper mesh, stable editorial content, CSS reception, cancellation, resize, shaders OFF and reduced motion.");

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await mobile.route("**/paper-ball.*.glsl", (route) => route.abort());
  await setup(mobile);
  await mobile.evaluate(() => { const nav = document.createElement("nav"); nav.style.cssText = "position:fixed;bottom:0;left:0;right:0;height:80px"; document.body.append(nav); });
  await startDiscard(mobile);
  assert.ok(await mobile.evaluate(() => document.querySelector(".paper-trashcan").getBoundingClientRect().bottom + 10 < document.querySelector("nav").getBoundingClientRect().top));
  await mobile.waitForFunction(() => destinations.length === 1);
  assert.equal(await mobile.locator(".paper-discard-scene").count(), 0);
  assert.equal(await mobile.evaluate(() => gpuStats.created), 0);
  await mobile.close();

  const noGpu = await browser.newPage();
  await noGpu.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...options) {
      return /^webgl/.test(type) ? null : getContext.call(this, type, ...options);
    };
  });
  await setup(noGpu);
  await startDiscard(noGpu);
  await noGpu.waitForFunction(() => destinations.length === 1);
  assert.equal(await noGpu.evaluate(() => gpuStats.created), 0);
  assert.equal(await noGpu.locator(".paper-discard-scene").count(), 0);
  await noGpu.close();

  const pending = await browser.newPage();
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  await pending.route("**/paper-ball.*.glsl", async (route) => { await gate; await route.continue(); });
  await setup(pending);
  await startDiscard(pending);
  await pending.evaluate(() => document.dispatchEvent(new Event("site:before-navigation")));
  release();
  await pending.waitForTimeout(2000);
  assert.equal(await pending.evaluate(() => gpuStats.created), 0);
  assert.equal(await pending.evaluate(() => destinations.length), 0);
  await pending.close();
  assert.deepEqual(errors, []);
  console.log("PASS unavailable WebGL, mobile fixed navigation, missing/pending GLSL and no context created by a late shader response after cancellation.");
} finally { await harness.close(); }
