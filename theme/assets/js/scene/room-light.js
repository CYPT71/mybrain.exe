(() => {
// One light for the whole room: the desk shader, the 3D book and the CSS all read this state.
// CSS gets --room-* variables; shaders read window.mybrainRoomLight; both hear "roomlightchange".
const room = new Proxy({}, {
  set(state, name, value) {
    state[name] = value;
    document.documentElement.style.setProperty(`--room-${name}`, value);
    window.dispatchEvent(new CustomEvent("roomlightchange", { detail: { ...state } }));
    return true;
  }
});

const mix = (a, b, t) => a.map((value, index) => value + (b[index] - value) * t);

function updateRoomLight() {
  const now = new Date();
  const hour = Number.isFinite(window.mybrainDebugHour)
    ? window.mybrainDebugHour
    : now.getHours() + now.getMinutes() / 60;
  const day = Math.max(0, Math.min(1, (hour - 5.5) / 2.5)) * (1 - Math.max(0, Math.min(1, (hour - 17) / 3)));
  const sun = (hour - 6) / 14 * 1.8 - .9;
  const night = 1 - day;
  const ambientX = 50 + Math.sin(sun) * 36;
  const ambientY = 12 + (1 - Math.cos(sun)) * 20;
  window.mybrainRoomLight = Object.freeze({
    hour,
    daylight: day,
    sun,
    lamp: night,
    // Window light from the upper left by day (following the sun), the desk lamp low on the right at night.
    direction: mix([Math.sin(sun) * .6 - .2, .7, 1], [.55, .25, 1], night),
    color: mix([1, .95, .86], [1, .74, .48], night),
  });
  room.lamp = night.toFixed(2);
  room.warmth = day > .15 ? "rgba(255, 238, 195, .48)" : "rgba(255, 176, 94, .30)";
  room["light-x"] = `${ambientX.toFixed(2)}%`;
  room["light-y"] = `${ambientY.toFixed(2)}%`;
  // Last, so listeners of the event see every value above.
  room.daylight = day.toFixed(2);
}

updateRoomLight();
window.addEventListener("mybrain:room-hour", updateRoomLight);
window.setInterval(updateRoomLight, 60_000);
})();
