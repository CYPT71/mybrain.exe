import { createGlbPageContent } from "@/editorial/glb-page-content.js";
import { animationTiming, smoothstep } from "@/shared/animation-timing.js";
import { createAnimatedProp, prepareAnimatedProp } from "@/scene/animated-prop-webgl.js";
import { warmWhere } from "@/shared/when-idle.js";
warmWhere("[data-paper-discard]", () => prepareAnimatedProp("paper").catch(() => {}));

const paperBallDuration = animationTiming.discard;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
let audioContext;
let soundEnabled = false;
let activeTransition;
function updateSoundControl(button) {
  button.hidden = !AudioContextConstructor;
  button.setAttribute("aria-pressed", String(soundEnabled));
  button.setAttribute(
    "aria-label",
    soundEnabled ? "Désactiver le son du froissement" : "Activer le son du froissement",
  );
}

function syncSoundControls() {
  document.querySelectorAll("[data-paper-sound]").forEach(updateSoundControl);
}

async function toggleSound(button) {
  if (soundEnabled) {
    soundEnabled = false;
    syncSoundControls();
    return;
  }

  if (!AudioContextConstructor) return;
  try {
    audioContext ??= new AudioContextConstructor();
    await audioContext.resume();
    soundEnabled = true;
    syncSoundControls();
  } catch (error) {
    console.error("Unable to enable the paper sound.", error);
    button.setAttribute("aria-pressed", "false");
  }
}

function playPaperSound() {
  if (!soundEnabled || audioContext?.state !== "running") return;

  try {
    const duration = 0.62;
    const sampleCount = Math.floor(audioContext.sampleRate * duration);
    const buffer = audioContext.createBuffer(1, sampleCount, audioContext.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let index = 0; index < sampleCount; index += 1) {
      const progress = index / sampleCount;
      const envelope = (1 - progress) * (0.28 + 0.72 * Math.sin(progress * Math.PI * 17) ** 2);
      samples[index] = (Math.random() * 2 - 1) * envelope;
    }

    const source = audioContext.createBufferSource();
    const filter = audioContext.createBiquadFilter();
    const gain = audioContext.createGain();
    const now = audioContext.currentTime;
    source.buffer = buffer;
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(4200, now);
    filter.frequency.exponentialRampToValueAtTime(900, now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.035, now + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(filter).connect(gain).connect(audioContext.destination);
    source.start(now);
    source.stop(now + duration);
  } catch (error) {
    console.error("Unable to play the paper sound.", error);
  }
}

function createTransition(page, finishAction) {
  activeTransition?.cancel();
  let frame;
  let settled = false;
  const cleanups = [];
  function settle(commit) {
    if (settled) return;
    settled = true;
    cancelAnimationFrame(frame);
    if (activeTransition === transition) activeTransition = undefined;
    const cleanup = () => {
      cleanups.reverse().forEach(callback => {
        try { callback(); } catch (error) { console.warn("Paper cleanup failed.", error); }
      });
      page.classList.remove("is-discarded", "is-folding");
      page.style.removeProperty("--paper-opacity");
    };
    // The disappearing article must stay hidden until the destination replaces
    // it. Restoring it before fetch/view-transition completion flashes white.
    if (commit && page.isConnected) {
      try {
        const navigation = finishAction();
        if (navigation?.then) { Promise.resolve(navigation).then(cleanup, cleanup); return; }
      } catch (error) { cleanup(); throw error; }
    }
    cleanup();
  }
  const transition = {
    get active() { return !settled; },
    cancel: () => settle(false),
    finish: () => settle(true),
    cleanup: (callback) => cleanups.push(callback),
    run(duration, render) {
      const started = performance.now();
      const tick = (now) => {
        if (settled) return;
        if (!page.isConnected) return settle(false);
        const progress = Math.min(1, (now - started) / duration);
        try { render(progress); } catch { return settle(true); }
        if (progress === 1) settle(true);
        else frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    },
  };
  activeTransition = transition;
  return transition;
}
function journalDestination(page, rootUrl) {
  return rootUrl || page.dataset.journalRoot || document.querySelector(".reader-return")?.href || "/";
}
function navigateAfterDiscard(page, rootUrl) {
  const destination = journalDestination(page, rootUrl);
  if (window.siteNavigate) return window.siteNavigate(destination, { viewTransition: false });
  else location.assign(destination);
}
function returnAfterFold(page) {
  if (history.length > 1) history.back();
  else navigateAfterDiscard(page);
}
function placeTrash(scene, trashcan) {
  const width = Math.min(124, innerWidth - 32);
  trashcan.style.width = `${width}px`;
  const height = trashcan.getBoundingClientRect().height;
  const blockers = [...document.querySelectorAll("nav, .site-header, [data-reader-toolbar], [data-fixed-navigation]")]
    .filter((element) => /^(fixed|sticky)$/.test(getComputedStyle(element).position))
    .map((element) => element.getBoundingClientRect())
    .filter((rect) => rect.width && rect.height && rect.bottom > 0 && rect.top < innerHeight);
  const candidates = [
    { left: innerWidth - width - 20, top: innerHeight - height - 24 },
    { left: 20, top: innerHeight - height - 24 },
    { left: innerWidth - width - 20, top: innerHeight - height - 120 },
    { left: 20, top: innerHeight - height - 120 },
  ];
  const placement = candidates.find(({ left, top }) => top >= 16 && !blockers.some((rect) => left < rect.right + 12 && left + width > rect.left - 12 && top < rect.bottom + 12 && top + height > rect.top - 12));
  if (!placement) { scene.remove(); return false; }
  Object.assign(trashcan.style, { left: `${placement.left}px`, top: `${placement.top}px`, right: "auto", bottom: "auto" });
  return true;
}
function createDiscardScene(pageBounds, transition, page) {
  const scene = document.createElement("div");
  scene.className = "paper-discard-scene is-active";
  scene.setAttribute("aria-hidden", "true");
  const trashcan = document.createElement("div");
  trashcan.className = "paper-trashcan";
  trashcan.style.animation = "none";
  const opening = document.createElement("span");
  opening.className = "paper-trashcan-opening";
  const body = document.createElement("span");
  body.className = "paper-trashcan-body";
  const rim = document.createElement("span");
  rim.className = "paper-trashcan-rim";
  trashcan.append(body, opening, rim);
  const ball = document.createElement("div");
  ball.className = "paper-ball-flight";
  const shape = document.createElement("span");
  shape.className = "paper-ball";
  for (let index = 0; index < 5; index += 1) {
    const sheet = document.createElement("span");
    sheet.className = "paper-ball-sheet";
    sheet.dataset.sheet = String(index + 1);
    shape.append(sheet);
  }
  const core = document.createElement("span");
  core.className = "paper-ball-core";
  shape.append(core);
  ball.append(shape);
  const shadow = document.createElement("span");
  shadow.className = "paper-ball-shadow";
  const fold = document.createElement("span");
  fold.className = "paper-discard-fold";
  fold.style.width = `${pageBounds.width}px`;
  fold.style.height = `${pageBounds.height}px`;
  ball.style.opacity = shadow.style.opacity = fold.style.opacity = "0";
  scene.append(fold, trashcan, shadow, ball);
  (document.fullscreenElement || document.webkitFullscreenElement || document.body).append(scene);
  transition.cleanup(() => scene.remove());
  if (!placeTrash(scene, trashcan)) return null;
  const printedPage = createGlbPageContent(page.querySelector(".reader-pages") || page);
  fold.append(printedPage);
  const prop = createAnimatedProp(scene, { model: "paper", pageContent: { right: printedPage } });
  transition.cleanup(() => prop.destroy());
  // Measure after placement so the entrance transform doesn't affect the rect.
  const end = opening.getBoundingClientRect();
  const endX = end.left + end.width / 2;
  const endY = end.top + end.height / 2;
  const startX = Math.max(52, Math.min(innerWidth - 52, pageBounds.left + pageBounds.width * .52));
  const startY = Math.max(64, Math.min(innerHeight - 100, pageBounds.top + Math.min(pageBounds.height * .45, innerHeight * .4)));
  const lift = Math.min(180, Math.abs(endX - startX) * .2 + 80);
  const render = (progress, emergence = 1, closing = 1) => {
    const easedClosing = smoothstep(closing);
    fold.style.left = `${pageBounds.left + pageBounds.width / 2 + (startX - pageBounds.left - pageBounds.width / 2) * easedClosing}px`;
    fold.style.top = `${pageBounds.top + pageBounds.height / 2 + (startY - pageBounds.top - pageBounds.height / 2) * easedClosing}px`;
    fold.style.opacity = String(Math.sin(Math.PI * closing));
    fold.style.transform = `translate(-50%, -50%) scale(${1 - easedClosing * .92}, ${1 - easedClosing * .88}) rotate(${-12 * easedClosing}deg)`;
    let x, y, scale = .82 * (.18 + .82 * emergence), opacity = emergence;
    if (progress < .84) {
      const t = progress / .84;
      x = startX + (endX - 8 - startX) * t;
      y = startY + (endY - 10 - startY) * t - Math.sin(Math.PI * t) * lift;
    } else if (progress < .92) {
      const t = (progress - .84) / .08;
      x = endX - 8 + t * 10;
      y = endY - 10 - Math.sin(Math.PI * t) * 12;
    } else {
      const t = (progress - .92) / .08;
      x = endX + 2;
      y = endY - 10 + t * 40;
      scale *= 1 - t * .85;
      opacity *= 1 - t;
    }
    ball.style.left = `${x}px`;
    ball.style.top = `${y}px`;
    ball.style.zIndex = progress > .92 ? "1" : "4";
    ball.style.transform = `translate(-50%, -50%) scale(${scale}) rotate(${progress * 480}deg)`;
    ball.style.opacity = String(opacity);
    shadow.style.left = `${x}px`;
    shadow.style.top = `${endY + 36}px`;
    shadow.style.opacity = String(opacity * .2);
    shadow.style.transform = `translate(-50%, -50%) scale(${.6 + progress * .4}, .3)`;
    trashcan.style.transform = "none";

    const foldProgress = smoothstep(closing);
    const flightProgress = smoothstep(progress);
    const modelWidth = pageBounds.width + (333 - pageBounds.width) * foldProgress;
    const modelHeight = pageBounds.height + (333 - pageBounds.height) * foldProgress;
    const centerX = pageBounds.left + pageBounds.width / 2;
    const centerY = pageBounds.top + pageBounds.height / 2;
    prop.render(closing < 1 ? closing * .3 : .3 + progress * .7, {
      left: centerX, top: centerY - modelHeight / 2, width: modelWidth, height: modelHeight,
    }, [
      foldProgress * (startX - centerX) + flightProgress * (endX - startX - modelWidth),
      foldProgress * (startY - centerY) + flightProgress * (endY - startY),
    ]);

    const glb = scene.querySelector(".animated-prop-webgl");
    if (glb) {
      glb.style.zIndex = progress > .92 ? "1" : "4";
      glb.style.opacity = String(progress > .92 ? (1 - progress) / .08 : 1);
    }
  };
  render.ready=prop.ready;
  return render;
}
function discardPaper(page, rootUrl) {
  if (activeTransition || !page.isConnected) return;
  playPaperSound();
  const bounds = (page.querySelector(".reader-pages") || page).getBoundingClientRect();
  const transition = createTransition(page, () => navigateAfterDiscard(page, rootUrl));
  if (reducedMotion.matches || document.hidden) { transition.finish(); return; }
  let renderScene;
  try { renderScene = createDiscardScene(bounds, transition, page); } catch { transition.finish(); return; }
  if (!renderScene) { transition.finish(); return; }
  const start = () => {
    if (!transition.active || !page.isConnected) return;
    page.classList.add("is-discarded");
    transition.run(paperBallDuration, (progress) => {
      const closing = Math.min(1, progress / .24);
      const fade = Math.min(1, closing / .65);
      const emergence = Math.max(0, Math.min(1, (closing - .45) / .55));
      page.style.setProperty("--paper-opacity", String(1 - smoothstep(fade)));
      renderScene(Math.max(0, (progress - .24) / .76), emergence, closing);
    });
  };
  // Retain the fully printed DOM until the GLB and its texture are ready.
  // An explicit shader-free mode keeps the printed CSS fallback synchronous.
  if (document.documentElement.dataset.shadersActive === "false") {
    start();
  } else {
    renderScene.ready.then(available => {
      if (available) start();
      else if (transition.active) transition.finish();
    });
  }

}

document.addEventListener("site:before-navigation", () => activeTransition?.cancel());
document.addEventListener("site:navigation", () => { activeTransition?.cancel(); syncSoundControls(); });
window.addEventListener("resize", () => activeTransition?.finish(), { passive: true });
document.addEventListener("visibilitychange", () => { if (document.hidden) activeTransition?.finish(); });
reducedMotion.addEventListener("change", () => { if (reducedMotion.matches) activeTransition?.finish(); });
window.addEventListener("mybrain:discard-reader", (event) => {
  const { page, href } = event.detail || {};
  if (!(page instanceof HTMLElement)) return;
  event.preventDefault();
  discardPaper(page, href);
});
document.addEventListener("click", (event) => {
  const control = event.target instanceof Element && event.target.closest("[data-paper-sound], [data-paper-back], [data-paper-discard]");
  const page = control?.closest(".article-page");
  if (!page || event.defaultPrevented) return;
  event.preventDefault();
  if (control.matches("[data-paper-sound]")) { void toggleSound(control); return; }
  if (control.matches("[data-paper-back]")) {
    if (activeTransition) return;
    const transition = createTransition(page, () => returnAfterFold(page));
    if (reducedMotion.matches) { transition.finish(); return; }
    page.classList.add("is-folding");
    transition.run(460, () => {});
    return;
  }
  discardPaper(page, control.dataset.rootUrl);
});
syncSoundControls();

window.addEventListener("pagehide", () => activeTransition?.cancel());
