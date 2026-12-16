// 3D models (components/model-viewer): <model-viewer> is fetched only when a model comes near the viewport.
import { loadRuntimeDependency } from "@/system/runtime-dependencies.js";

const motion = matchMedia("(prefers-reduced-motion: reduce)");
let loading = null;

const watcher = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
  if (!entries.some((entry) => entry.isIntersecting)) return;
  watcher.disconnect();
  load();
}, { rootMargin: "300px" }) : null;

function load() {
  loading ??= loadRuntimeDependency("model-viewer").catch((error) => {
    loading = null;
    console.warn("Visualiseur 3D indisponible.", error);
  });
  return loading;
}

function scan() {
  const viewers = document.querySelectorAll("model-viewer");
  if (!viewers.length || customElements.get("model-viewer")) return;
  if (!watcher) return void load();
  viewers.forEach((viewer) => watcher.observe(viewer));
}

// Désassembler ⇄ Assembler: each step plays once; with reduced motion the final pose shows at once.
async function toggle(button) {
  const viewer = button.closest("[data-model-stage]")?.querySelector("model-viewer");
  if (!viewer) return;
  await load();
  await customElements.whenDefined("model-viewer");
  if (!viewer.loaded) await new Promise((resolve) => viewer.addEventListener("load", resolve, { once: true }));
  const apart = button.getAttribute("aria-pressed") !== "true";
  viewer.animationCrossfadeDuration = motion.matches ? 0 : 300;
  viewer.animationName = apart ? button.dataset.disassemble : button.dataset.assemble;
  await viewer.updateComplete;
  viewer.play({ repetitions: 1 });
  if (motion.matches) {
    viewer.pause();
    viewer.currentTime = viewer.duration;
  }
  button.setAttribute("aria-pressed", String(apart));
  button.textContent = apart ? "Assembler" : "Désassembler";
}

document.addEventListener("click", (event) => {
  const button = event.target.closest?.("[data-model-toggle]");
  if (button) return void toggle(button);
  // A tap on a pin opens its tag (hover and focus are handled in CSS); a tap elsewhere closes the others.
  const pin = event.target.closest?.(".model-hotspot");
  document.querySelectorAll(".model-hotspot.is-open").forEach((open) => open !== pin && open.classList.remove("is-open"));
  pin?.classList.toggle("is-open");
});

scan();
document.addEventListener("site:navigation", scan);
