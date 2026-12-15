export function fullscreenElement() {
  return document.fullscreenElement || document.webkitFullscreenElement;
}

// WebKit may return void and signal completion only through fullscreenchange.
// A bounded wait also keeps close usable when the browser refuses to leave.
export function exitReaderFullscreen(signal, timeout = 900) {
  if (!fullscreenElement()) return Promise.resolve();
  return new Promise((resolve) => {
    let timer;
    function finish() {
      clearTimeout(timer);
      document.removeEventListener("fullscreenchange", changed);
      document.removeEventListener("webkitfullscreenchange", changed);
      signal?.removeEventListener("abort", finish);
      resolve();
    }
    function changed() { if (!fullscreenElement()) finish(); }
    document.addEventListener("fullscreenchange", changed);
    document.addEventListener("webkitfullscreenchange", changed);
    signal?.addEventListener("abort", finish, { once: true });
    timer = setTimeout(finish, timeout);
    try {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (!exit || signal?.aborted) return finish();
      Promise.resolve(exit.call(document)).then(changed, finish);
    } catch { finish(); }
  });
}
