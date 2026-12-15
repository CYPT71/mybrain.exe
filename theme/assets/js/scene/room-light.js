(() => {
const room = new Proxy({}, {
  set(state, name, value) {
    state[name] = value;
    document.documentElement.style.setProperty(`--room-${name}`, value);
    window.dispatchEvent(new CustomEvent("roomlightchange", { detail: { ...state } }));
    return true;
  }
});

let ambientX = 50;
let ambientY = 18;

function updateRoomLight() {
  const now = new Date();
  const hour = Number.isFinite(window.mybrainDebugHour)
    ? window.mybrainDebugHour
    : now.getHours() + now.getMinutes() / 60;
  const day = Math.max(0, Math.min(1, (hour - 5.5) / 2.5)) * (1 - Math.max(0, Math.min(1, (hour - 17) / 3)));
  const angle = (hour - 6) / 14 * 1.8 - .9;
  ambientX = 50 + Math.sin(angle) * 36;
  ambientY = 12 + (1 - Math.cos(angle)) * 20;
  room.daylight = day.toFixed(2);
  room.warmth = day > .15 ? "rgba(255, 238, 195, .48)" : "rgba(255, 176, 94, .30)";
  room["light-x"] = `${ambientX.toFixed(2)}%`;
  room["light-y"] = `${ambientY.toFixed(2)}%`;
}

updateRoomLight();
window.addEventListener("mybrain:room-hour", updateRoomLight);
window.setInterval(updateRoomLight, 60_000);
})();
