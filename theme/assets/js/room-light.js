const room = new Proxy({}, {
  set(state, name, value) {
    state[name] = value;
    document.documentElement.style.setProperty(`--room-${name}`, value);
    window.dispatchEvent(new CustomEvent("roomlightchange", { detail: { ...state } }));
    return true;
  }
});

function updateRoomLight() {
  const now = new Date();
  const hour = now.getHours() + now.getMinutes() / 60;
  const day = Math.max(0, Math.min(1, (hour - 5.5) / 2.5)) * (1 - Math.max(0, Math.min(1, (hour - 17) / 3)));
  const angle = (hour - 6) / 14 * 1.8 - .9;
  room["light-x"] = `${50 + Math.sin(angle) * 36}%`;
  room["light-y"] = `${12 + (1 - Math.cos(angle)) * 20}%`;
  room.daylight = day.toFixed(2);
  room.warmth = day > .15 ? "rgba(255, 238, 195, .48)" : "rgba(255, 176, 94, .30)";
}

function breathe() {
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    room.breath = (0.5 + Math.sin(performance.now() / 2600) * 0.5).toFixed(3);
    requestAnimationFrame(breathe);
  }
}

updateRoomLight();
breathe();
window.setInterval(updateRoomLight, 60_000);
