import { createPaperDiscardScene } from "./paper-discard.js";

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
let audioContext;
let soundEnabled = false;
let activePaperAction;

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

function discardPaper(page, rootUrl) {
  if (activePaperAction) return;
  playPaperSound();
  const bounds = page.getBoundingClientRect();
  if (reducedMotion.matches || document.hidden) {
    activePaperAction = { cancel() {} };
    navigateAfterDiscard(page, rootUrl);
    return;
  }
  page.classList.add("is-paper-discarding");
  const scene = createPaperDiscardScene(bounds, () => navigateAfterDiscard(page, rootUrl));
  activePaperAction = {
    cancel() {
      scene.cancel();
      page.classList.remove("is-paper-discarding");
    },
  };
}

document.addEventListener("site:navigation", () => {
  activePaperAction?.cancel();
  activePaperAction = undefined;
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
      activePaperAction?.cancel();
      activePaperAction = undefined;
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
    if (activePaperAction) return;
    const timer = window.setTimeout(() => returnAfterFold(page), reducedMotion.matches ? 0 : 200);
    page.classList.add("is-paper-discarding");
    activePaperAction = {
      cancel() {
        window.clearTimeout(timer);
        page.classList.remove("is-paper-discarding");
      },
    };
    return;
  }

  if (!reducedMotion.matches && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate([12, 16, 24]);
    } catch (error) {
      console.error("Unable to use vibration feedback.", error);
    }
  }

  discardPaper(page, control.dataset.rootUrl);
});
