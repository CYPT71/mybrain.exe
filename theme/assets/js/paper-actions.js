import paperMotion from "./paper-crumple-motion.js";
import { createPaperRenderer } from "./paper-webgl.js";
import { createCrumpledBallRenderer, createDiscardSceneRenderer } from "./webgl-materials.js";

const discardDuration = 1100;
const paperBallDuration = 1740;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
let audioContext;
let soundEnabled = false;
let activeDiscardScene;

function poseAt(progress) {
  const scaledProgress = progress * (paperMotion.length - 1);
  const firstFrame = Math.floor(scaledProgress);
  const secondFrame = Math.min(firstFrame + 1, paperMotion.length - 1);
  const mix = scaledProgress - firstFrame;

  return Object.fromEntries(
    Object.keys(paperMotion[firstFrame]).map((key) => [
      key,
      paperMotion[firstFrame][key] + (paperMotion[secondFrame][key] - paperMotion[firstFrame][key]) * mix,
    ]),
  );
}

function applyPose(page, pose, ballRatio) {
  page.style.setProperty("--paper-lift-z", `${pose.lift * 28}px`);
  page.style.setProperty("--paper-crumple", pose.crumple);
  page.style.setProperty("--paper-tilt-x", `${pose.tiltX}deg`);
  page.style.setProperty("--paper-fold-y", `${pose.foldY}deg`);
  page.style.setProperty("--paper-spin", `${pose.spin}deg`);
  page.style.setProperty("--paper-scale", pose.scale);
  page.style.setProperty("--paper-scale-x", pose.scale * (1 + (ballRatio - 1) * pose.crumple));
  page.style.setProperty("--paper-drift-x", `${pose.driftX}vw`);
  page.style.setProperty("--paper-drift-y", `${pose.driftY}vh`);
  page.style.setProperty("--paper-opacity", pose.opacity);
  page.style.setProperty("--paper-round", `${pose.round}%`);
  page.style.setProperty("--paper-fold", pose.fold);
}

function buildKeyframes(ballRatio) {
  return paperMotion.map((pose, index) => ({
    offset: index / (paperMotion.length - 1),
    transform: `perspective(1400px) translate3d(${pose.driftX}vw, ${pose.driftY}vh, ${pose.lift * 28}px) rotateX(${pose.tiltX}deg) rotateY(${pose.foldY}deg) rotateZ(${pose.spin}deg) scale(${pose.scale * (1 + (ballRatio - 1) * pose.crumple)}, ${pose.scale})`,
    opacity: pose.opacity,
    borderRadius: `${pose.round}%`,
    clipPath: `inset(0 round ${pose.round}%)`,
  }));
}

function runTransformFallback(page, ballRatio) {
  const startedAt = performance.now();
  const animate = (now) => {
    if (!page.isConnected) return;
    const progress = Math.min(1, (now - startedAt) / discardDuration);
    applyPose(page, poseAt(progress), ballRatio);
    if (progress < 1) requestAnimationFrame(animate);
  };
  requestAnimationFrame(animate);
}

function animateCreases(page, pointer) {
  const startedAt = performance.now();
  createPaperRenderer(page)
    .then((renderer) => {
      const renderFrame = (now) => {
        if (!page.isConnected || document.hidden) {
          renderer?.destroy();
          return;
        }

        const progress = Math.min(1, (now - startedAt) / discardDuration);
        const pose = poseAt(progress);
        page.style.setProperty("--paper-crumple", pose.crumple);
        page.style.setProperty("--paper-fold", pose.fold);
        renderer?.render(progress, pointer, (now - startedAt) / 1000);
        if (progress < 1) requestAnimationFrame(renderFrame);
        else renderer?.destroy();
      };
      requestAnimationFrame(renderFrame);
    })
    .catch((error) => console.error("Unable to initialize the paper shader.", error));
}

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

function pointerInPage(page, clientX, clientY) {
  const bounds = page.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(1, (clientX - bounds.left) / Math.max(bounds.width, 1))),
    y: 1 - Math.max(0, Math.min(1, (clientY - bounds.top) / Math.max(bounds.height, 1))),
  };
}

function createDiscardScene(pageBounds, onComplete) {
  const scene = document.createElement("div");
  scene.className = "paper-discard-scene is-active";
  scene.setAttribute("aria-hidden", "true");

  const trashcan = document.createElement("div");
  trashcan.className = "paper-trashcan";
  const basket = document.createElement("span");
  basket.className = "paper-trashcan-body";
  const opening = document.createElement("span");
  opening.className = "paper-trashcan-opening";
  const rim = document.createElement("span");
  rim.className = "paper-trashcan-rim";
  trashcan.append(basket, opening, rim);

  const ball = document.createElement("div");
  ball.className = "paper-ball-flight";
  const ballShape = document.createElement("span");
  ballShape.className = "paper-ball";
  for (let index = 0; index < 5; index += 1) {
    const sheet = document.createElement("span");
    sheet.className = "paper-ball-sheet";
    sheet.dataset.sheet = String(index + 1);
    ballShape.append(sheet);
  }
  const core = document.createElement("span");
  core.className = "paper-ball-core";
  ballShape.append(core);
  const ballRenderer = createCrumpledBallRenderer(ballShape, paperBallDuration);
  ball.append(ballShape);
  scene.append(trashcan, ball);
  document.body.append(scene);

  const openingBounds = opening.getBoundingClientRect();
  const viewportWidth = document.documentElement.clientWidth;
  const viewportHeight = document.documentElement.clientHeight;
  const startX = Math.max(48, Math.min(viewportWidth - 48, pageBounds.left + pageBounds.width * 0.52));
  const floorY = viewportHeight - 42;
  const startY = Math.max(64, Math.min(floorY - 30, pageBounds.top + Math.min(pageBounds.height * 0.55, viewportHeight * 0.48)));
  const endX = openingBounds.left + openingBounds.width / 2;
  const endY = openingBounds.top + openingBounds.height / 2;
  const approachX = Math.max(startX + 24, endX - 44);
  const middleX = startX + (approachX - startX) * 0.56;
  const dropY = floorY - 24;
  const bounceY = dropY - Math.min(54, Math.max(20, (dropY - startY) * 0.18));
  const rollRotation = Math.max(360, Math.round((endX - startX) * 2));
  const at = (x, y, scale, rotation, opacity = 1) => ({
    left: `${x}px`,
    top: `${y}px`,
    transform: `translate(-50%, -50%) scale(${scale}) rotate(${rotation}deg)`,
    opacity,
  });

  const keyframes = [
    { ...at(startX, startY, 1.05, -18), offset: 0 },
    { ...at(startX + 10, startY - 8, 0.94, 72), offset: 0.18 },
    { ...at(startX + 24, dropY - 30, 0.72, 196), offset: 0.34 },
    { ...at(startX + 34, dropY, 0.82, 280), offset: 0.43 },
    { ...at(startX + 40, bounceY, 0.76, 350), offset: 0.5 },
    { ...at(middleX, dropY, 0.82, 420 + rollRotation * 0.48), offset: 0.68 },
    { ...at(approachX, dropY, 0.82, 420 + rollRotation * 0.82), offset: 0.84 },
    { ...at(endX, endY - 18, 0.72, 420 + rollRotation), offset: 0.93 },
    { ...at(endX + 4, endY + 24, 0.14, 420 + rollRotation + 100, 0), offset: 1 },
  ];
  const flightTrack = [
    [startX, startY], [startX + 10, startY - 8], [startX + 24, dropY - 30], [startX + 34, dropY],
    [startX + 40, bounceY], [middleX, dropY], [approachX, dropY], [endX, endY - 18], [endX + 4, endY + 24],
  ].map(([x, y]) => ({ x, y }));
  const sceneRenderer = createDiscardSceneRenderer(scene, flightTrack, { x: endX, y: endY }, paperBallDuration);
  let sceneFinished = false;
  let fallbackFrame;
  let fallbackTimer;
  let ballAnimation;
  const releaseScene = (completed = false) => {
    if (sceneFinished) return;
    sceneFinished = true;
    window.cancelAnimationFrame(fallbackFrame);
    window.clearTimeout(fallbackTimer);
    ballAnimation?.cancel();
    ballRenderer?.destroy();
    sceneRenderer?.destroy();
    scene.remove();
    if (completed) onComplete?.();
  };

  ball.style.left = `${startX}px`;
  ball.style.top = `${startY}px`;
  let ballAnimated = false;
  if (typeof ball.animate === "function") {
    try {
      ballAnimation = ball.animate(keyframes, {
        duration: paperBallDuration,
        easing: "linear",
        fill: "forwards",
      });
      ballAnimation.onfinish = () => releaseScene(true);
      ballAnimated = true;
    } catch (error) {
      console.error("Unable to animate the crumpled paper ball.", error);
    }
  }

  if (!ballAnimated) {
    ball.style.transition = `left ${paperBallDuration}ms cubic-bezier(.3,.7,.2,1), top ${paperBallDuration}ms ease-in, transform ${paperBallDuration}ms ease-in, opacity 180ms ease`;
    fallbackFrame = requestAnimationFrame(() => {
      if (sceneFinished) return;
      ball.style.left = `${endX}px`;
      ball.style.top = `${endY + 24}px`;
      ball.style.transform = "translate(-50%, -50%) scale(.14) rotate(1080deg)";
      ball.style.opacity = "0";
      fallbackTimer = window.setTimeout(() => releaseScene(true), paperBallDuration + 80);
    });
  }

  if (typeof trashcan.animate === "function") {
    try {
      trashcan.animate([
        { offset: 0, opacity: 0, transform: "translateY(16px) scale(.94)" },
        { offset: 0.12, opacity: 1, transform: "translateY(0) scale(1)" },
        { offset: 0.83, opacity: 1, transform: "translateY(0) scale(1)" },
        { offset: 0.86, opacity: 1, transform: "translateX(-4px) rotate(-2deg)" },
        { offset: 0.9, opacity: 1, transform: "translateX(3px) rotate(1.5deg)" },
        { offset: 0.94, opacity: 1, transform: "translate(0) rotate(0)" },
        { offset: 1, opacity: 1, transform: "translate(0) rotate(0)" },
      ], { duration: paperBallDuration, easing: "linear", fill: "forwards" });
    } catch (error) {
      console.error("Unable to animate the paper wastebasket.", error);
    }
  }

  return { destroy: () => releaseScene(false) };
}

function returnAfterFold(page) {
  const journalRoot = page.dataset.journalRoot;
  const journalPath = journalRoot && new URL(journalRoot, location.href).pathname;

  if (journalPath && location.pathname.startsWith(journalPath)) {
    if (window.siteNavigate) window.siteNavigate(journalRoot);
    else window.location.assign(journalRoot);
    return;
  }

  if (history.length > 1) history.back();
  else if (window.siteNavigate) window.siteNavigate(journalRoot || "/r/");
  else window.location.assign(journalRoot || "/r/");
}

function navigateAfterDiscard(page, rootUrl) {
  const destination = rootUrl || page.dataset.journalRoot || "/r/";
  if (window.siteNavigate) window.siteNavigate(destination);
  else window.location.assign(destination);
}

function discardPaper(page, rootUrl, pointer = { x: .5, y: .5 }) {
  if (page.classList.contains("is-discarded")) return;
  playPaperSound();
  const bounds = page.getBoundingClientRect();
  const ballRatio = Math.min(3.2, Math.max(.6, bounds.height / Math.max(1, bounds.width)));
  page.classList.add("is-discarded");

  if (reducedMotion.matches) {
    page.style.setProperty("--paper-opacity", "0");
    requestAnimationFrame(() => navigateAfterDiscard(page, rootUrl));
    return;
  }

  activeDiscardScene?.destroy();
  activeDiscardScene = createDiscardScene(bounds, () => {
    activeDiscardScene = undefined;
    navigateAfterDiscard(page, rootUrl);
  });
  if (typeof page.animate === "function") {
    try {
      page.animate(buildKeyframes(ballRatio), { duration: discardDuration, easing: "linear", fill: "forwards" });
    } catch (error) {
      console.error("Unable to animate the paper with Web Animations.", error);
      runTransformFallback(page, ballRatio);
    }
  } else runTransformFallback(page, ballRatio);

  animateCreases(page, pointer);
}

document.addEventListener("site:navigation", () => {
  activeDiscardScene?.destroy();
  activeDiscardScene = undefined;
  syncSoundControls();
});
syncSoundControls();
window.addEventListener("mybrain:discard-reader", (event) => {
  const { page, href } = event.detail || {};
  if (page instanceof HTMLElement) {
    event.preventDefault();
    try {
      discardPaper(page, href);
    } catch (error) {
      activeDiscardScene?.destroy();
      activeDiscardScene = undefined;
      console.warn("The paper scene is unavailable; returning to the journal.", error);
      navigateAfterDiscard(page, href);
    }
  }
});

document.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const control = event.target.closest("[data-paper-sound], [data-paper-back], [data-paper-discard]");
  if (!control) return;
  const page = control.closest(".article-page");
  if (!page) return;
  event.preventDefault();

  if (control.matches("[data-paper-sound]")) {
    void toggleSound(control);
    return;
  }

  if (control.matches("[data-paper-back]")) {
    if (page.classList.contains("is-folding")) return;
    page.classList.add("is-folding");
    window.setTimeout(() => returnAfterFold(page), reducedMotion.matches ? 0 : 460);
    return;
  }

  if (!reducedMotion.matches && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate([12, 16, 24]);
    } catch (error) {
      console.error("Unable to use vibration feedback.", error);
    }
  }

  const pointer = event.clientX || event.clientY
    ? pointerInPage(page, event.clientX, event.clientY)
    : { x: 0.5, y: 0.5 };
  discardPaper(page, control.dataset.rootUrl, pointer);
});
