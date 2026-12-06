(() => {
  const eventName = "mybrain:shaders-change";
  let enabled = true;

  function setShadersEnabled(value) {
    if (enabled === value) return enabled;
    enabled = value;
    document.documentElement.dataset.shadersActive = String(enabled);
    window.dispatchEvent(new CustomEvent(eventName, { detail: { active: enabled } }));
    return enabled;
  }

  document.documentElement.dataset.shadersActive = "true";
  window.activateMyBrainShaders = (value) => (
    setShadersEnabled(typeof value === "boolean" ? value : !enabled)
  );
})();
