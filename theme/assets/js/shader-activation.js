(() => {
  const activationEvents = ["pointerdown", "keydown", "touchstart", "wheel"];
  let activated = false;

  function activateMyBrainShaders() {
    if (activated) return true;
    activated = true;
    document.documentElement.dataset.shadersActive = "true";
    window.dispatchEvent(new Event("mybrain:activate-shaders"));
    return true;
  }

  function activateOnFirstInteraction() {
    activationEvents.forEach((eventName) => {
      window.removeEventListener(eventName, activateOnFirstInteraction, true);
    });
    activateMyBrainShaders();
  }

  window.activateMyBrainShaders = activateMyBrainShaders;
  activationEvents.forEach((eventName) => {
    window.addEventListener(eventName, activateOnFirstInteraction, {
      capture: true,
      once: true,
      passive: true,
    });
  });
})();
