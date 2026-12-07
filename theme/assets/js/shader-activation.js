(() => {
  const eventName = "mybrain:shaders-change";
  let enabled = true;

  function setShadersEnabled(value) {
    if (enabled === value) return enabled;
    enabled = value;
    document.documentElement.dataset.shadersActive = String(enabled);
    window.dispatchEvent(new CustomEvent(eventName, { detail: { active: enabled } }));
    updateDebugControl();
    return enabled;
  }

  function updateDebugControl() {
    const control = document.querySelector("[data-shader-debug]");
    if (!control) return;
    control.setAttribute("aria-pressed", String(enabled));
    control.setAttribute("aria-label", enabled ? "Désactiver les shaders" : "Activer les shaders");
    control.textContent = enabled ? "Shaders : ON" : "Shaders : OFF";
  }

  document.documentElement.dataset.shadersActive = "true";
  window.activateMyBrainShaders = (value) => (
    setShadersEnabled(typeof value === "boolean" ? value : !enabled)
  );
  document.addEventListener("click", (event) => {
    if (event.target instanceof Element && event.target.closest("[data-shader-debug]")) {
      window.activateMyBrainShaders();
    }
  });
  document.addEventListener("DOMContentLoaded", updateDebugControl);
})();
