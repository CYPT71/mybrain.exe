import { webglBudget } from "./webgl-budget.js";

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const mix = (start, end, amount) => start + (end - start) * amount;
const intersects = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

function placeBasket(basket, width, height) {
  const obstacles = [...document.querySelectorAll(".site-header, .site-nav, .reader-toolbar, .reader-close-book, [data-paper-navigation]")]
    .map(element => element.getBoundingClientRect())
    .filter(bounds => bounds.width > 0 && bounds.height > 0);
  const size = { width: basket.offsetWidth, height: basket.offsetHeight };
  for (const left of [width - size.width - 18, 18]) {
    let top = height - size.height - 22;
    for (let attempt = 0; attempt <= obstacles.length; attempt++) {
      const bounds = { left, top, right: left + size.width, bottom: top + size.height };
      const obstacle = obstacles.find(rect => intersects(bounds, rect));
      if (!obstacle && top >= 18) {
        basket.style.left = `${left}px`;
        basket.style.top = `${top}px`;
        basket.style.right = "auto";
        basket.style.bottom = "auto";
        return true;
      }
      if (!obstacle) break;
      top = obstacle.top - size.height - 16;
    }
  }
  return false;
}

export function createPaperDiscardScene(pageBounds, onComplete) {
  const duration = webglBudget.paperFlightDuration;
  const scene = document.createElement("div");
  scene.className = "paper-discard-scene is-active";
  scene.setAttribute("aria-hidden", "true");
  scene.innerHTML = `<div class="paper-ball-shadow"></div>
    <div class="paper-ball-flight"><span class="paper-ball"><span class="paper-ball-core"></span></span></div>
    <div class="paper-trashcan"><span class="paper-trashcan-body"></span><span class="paper-trashcan-opening"></span><span class="paper-trashcan-rim"></span></div>`;
  const ball = scene.querySelector(".paper-ball-flight");
  const shape = scene.querySelector(".paper-ball");
  const shadow = scene.querySelector(".paper-ball-shadow");
  const basket = scene.querySelector(".paper-trashcan");
  for (let index = 1; index <= 5; index++) {
    const sheet = document.createElement("span");
    sheet.className = "paper-ball-sheet";
    sheet.dataset.sheet = String(index);
    shape.append(sheet);
  }
  // The desk gives body a perspective, which would otherwise make fixed
  // coordinates relative to the article height instead of the viewport.
  document.documentElement.append(scene);
  const width = document.documentElement.clientWidth;
  const height = document.documentElement.clientHeight;
  const placed = placeBasket(basket, width, height);
  const mouth = scene.querySelector(".paper-trashcan-opening").getBoundingClientRect();
  const end = { x: mouth.left + mouth.width / 2, y: mouth.top + mouth.height / 2 };
  const start = {
    x: clamp(pageBounds.left + pageBounds.width * .52, 48, Math.max(48, width - 48)),
    y: clamp(pageBounds.top + Math.min(pageBounds.height * .45, height * .48), 110, Math.max(110, height - 160)),
  };
  const arc = Math.max(0, Math.min(110, Math.abs(end.x - start.x) * .16, start.y - 100));
  const floor = basket.getBoundingClientRect().bottom + 4;
  const started = performance.now();
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let frame;
  let renderer;
  let finished = false;
  const resources = new AbortController();

  const release = (complete) => {
    if (finished) return;
    finished = true;
    resources.abort();
    cancelAnimationFrame(frame);
    window.removeEventListener("resize", finish);
    document.removeEventListener("visibilitychange", onVisibility);
    reducedMotion.removeEventListener("change", onMotion);
    scene.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
    renderer?.destroy();
    scene.remove();
    if (complete) onComplete();
  };
  const finish = () => release(true);
  const onVisibility = () => { if (document.hidden) finish(); };
  const onMotion = () => { if (reducedMotion.matches) finish(); };

  const paint = (progress) => {
    let x;
    let y;
    if (progress <= .78) {
      const flight = progress / .78;
      x = mix(start.x, end.x, flight);
      y = mix(start.y, end.y - 22, flight) - Math.sin(Math.PI * flight) * arc;
    } else {
      const landing = (progress - .78) / .22;
      x = end.x + Math.sin(landing * Math.PI) * 3;
      // A small impact at the rim, then a short rebound before falling inside.
      y = end.y - 22 - Math.sin(Math.min(1, landing * 2) * Math.PI) * 12 + Math.max(0, landing - .45) * 112;
    }
    const scale = mix(.9, .66, progress) * (1 - Math.max(0, progress - .94) * 7);
    ball.style.left = `${x}px`;
    ball.style.top = `${y}px`;
    ball.style.transform = `translate(-50%, -50%) rotate(${progress * 480 - 18}deg) scale(${scale})`;
    ball.style.opacity = String(clamp((1 - progress) / .07, 0, 1));
    const lift = clamp((floor - y) / Math.max(1, height), 0, 1);
    shadow.style.left = `${x}px`;
    shadow.style.top = `${floor}px`;
    shadow.style.transform = `translate(-50%, -50%) scale(${.6 + lift * .7}, ${.5 + lift * .2})`;
    shadow.style.opacity = String((.3 - lift * .17) * clamp((1 - progress) / .12, 0, 1));
    if (progress >= .78) basket.classList.add("is-receiving");
  };
  const animate = (now) => {
    if (finished) return;
    if (!scene.isConnected) return release(false);
    const progress = clamp((now - started) / duration, 0, 1);
    paint(progress);
    if (progress >= 1) finish();
    else frame = requestAnimationFrame(animate);
  };
  paint(0);
  window.addEventListener("resize", finish, { once: true });
  document.addEventListener("visibilitychange", onVisibility);
  reducedMotion.addEventListener("change", onMotion);
  frame = requestAnimationFrame(animate);
  if (!placed) {
    // On a very crowded viewport, navigation wins over the decorative scene.
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(finish);
  } else {
    import("./webgl-materials.js").then(async ({ createCrumpledBallRenderer }) => {
      if (finished) return;
      const next = await createCrumpledBallRenderer(shape, duration, resources.signal);
      if (finished) next?.destroy();
      else renderer = next;
    }).catch(() => { /* The layered CSS ball is the permanent fallback. */ });
  }
  return { cancel: () => release(false), finish };
}
