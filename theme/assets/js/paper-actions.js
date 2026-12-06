import paperMotion from "./paper-crumple-motion.js";
import { createPaperRenderer } from "./paper-webgl.js";

const discardDuration = 1100;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const pointerTiltEnabled = window.matchMedia("(hover: hover) and (pointer: fine)");
const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
let audioContext;
let soundEnabled = false;
let pendingPointer;
let pointerFrame = 0;
let tiltedPage;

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

function resetPageTilt(page) {
  if (!page) return;
  page.style.setProperty("--paper-rest-tilt-x", "0deg");
  page.style.setProperty("--paper-rest-tilt-y", "0deg");
}

document.addEventListener("pointermove", (event) => {
  if (
    reducedMotion.matches ||
    !pointerTiltEnabled.matches ||
    event.pointerType !== "mouse" ||
    !(event.target instanceof Element)
  ) {
    resetPageTilt(tiltedPage);
    tiltedPage = undefined;
    return;
  }

  const page = event.target.closest(".article-page");
  if (!page || page.classList.contains("is-discarded") || page.classList.contains("is-folding")) {
    resetPageTilt(tiltedPage);
    tiltedPage = undefined;
    return;
  }

  const bounds = page.getBoundingClientRect();
  const x = (event.clientX - bounds.left) / Math.max(bounds.width, 1) - 0.5;
  const y = (event.clientY - bounds.top) / Math.max(bounds.height, 1) - 0.5;
  pendingPointer = { page, x, y };
  if (pointerFrame) return;
  pointerFrame = requestAnimationFrame(() => {
    pointerFrame = 0;
    const pointer = pendingPointer;
    if (!pointer?.page.isConnected) return;
    if (tiltedPage !== pointer.page) resetPageTilt(tiltedPage);
    tiltedPage = pointer.page;
    pointer.page.style.setProperty("--paper-rest-tilt-x", `${-pointer.y * 2.2}deg`);
    pointer.page.style.setProperty("--paper-rest-tilt-y", `${pointer.x * 2.8}deg`);
  });
}, { passive: true });

document.addEventListener("pointerout", (event) => {
  if (!(event.target instanceof Element) || !(tiltedPage instanceof Element)) return;
  const page = event.target.closest(".article-page");
  const pointerRemainsInPage = event.relatedTarget instanceof Node && page?.contains(event.relatedTarget);
  if (page === tiltedPage && !pointerRemainsInPage) {
    resetPageTilt(tiltedPage);
    tiltedPage = undefined;
  }
});

document.addEventListener("site:navigation", syncSoundControls);
syncSoundControls();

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
    window.setTimeout(() => history.length > 1 ? history.back() : window.siteNavigate?.("/r/"), reducedMotion.matches ? 0 : 460);
    return;
  }

  if (page.classList.contains("is-discarded")) return;
  playPaperSound();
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
  const bounds = page.getBoundingClientRect();
  const ballRatio = Math.min(3.2, Math.max(0.6, bounds.height / Math.max(1, bounds.width)));
  page.classList.add("is-discarded");

  if (reducedMotion.matches) {
    page.style.setProperty("--paper-opacity", "0");
    window.setTimeout(() => window.siteNavigate?.(control.dataset.rootUrl), 80);
    return;
  }

  if (typeof page.animate === "function") {
    try {
      page.animate(buildKeyframes(ballRatio), {
        duration: discardDuration,
        easing: "linear",
        fill: "forwards",
      });
    } catch (error) {
      console.error("Unable to animate the paper with Web Animations.", error);
      runTransformFallback(page, ballRatio);
    }
  } else {
    runTransformFallback(page, ballRatio);
  }

  animateCreases(page, pointer);
  window.setTimeout(() => window.siteNavigate?.(control.dataset.rootUrl), discardDuration + 40);
});
