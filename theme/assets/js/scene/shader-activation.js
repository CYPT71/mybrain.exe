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

  function updateHourControl(hour) {
    const slider = document.querySelector("[data-room-hour]");
    const output = document.querySelector("[data-room-hour-output]");
    if (!slider || !output) return;
    if (Number.isFinite(hour)) {
      slider.value = String(hour);
      output.value = `${String(Math.floor(hour)).padStart(2, "0")}:${String(Math.round((hour % 1) * 60)).padStart(2, "0")}`;
    } else {
      output.value = "Heure locale";
    }
  }

  function setDebugHour(value) {
    const hour = Number(value);
    if (!Number.isFinite(hour)) return;
    window.mybrainDebugHour = hour;
    window.dispatchEvent(new CustomEvent("mybrain:room-hour", { detail: { hour } }));
    updateHourControl(hour);
  }

  document.documentElement.dataset.shadersActive = "true";
  window.activateMyBrainShaders = (value) => (
    setShadersEnabled(typeof value === "boolean" ? value : !enabled)
  );
  document.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    if (event.target.closest("[data-shader-debug]")) {
      window.activateMyBrainShaders();
    } else if (event.target.closest("[data-room-clock]")) {
      delete window.mybrainDebugHour;
      window.dispatchEvent(new CustomEvent("mybrain:room-hour", { detail: { hour: undefined } }));
      updateHourControl();
    }
  });
  document.addEventListener("input", (event) => {
    if (event.target instanceof HTMLInputElement && event.target.matches("[data-room-hour]")) setDebugHour(event.target.value);
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", updateDebugControl, { once: true });
  else updateDebugControl();
})();
