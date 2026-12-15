import { createAnimatedProp } from "@/scene/animated-prop-webgl.js";
import { createCoverTexture } from "@/books/book-appearance.js";
const root = document.querySelector("[data-lost-book]");
if (root) {
  const messages = [
    "Trouvé : une chaussette. Toujours pas la page.",
    "Un dragon a emprunté ce tome. Sans sa carte.",
    "Rayon 4, étagère 0, livre 4 : le vide intersidéral.",
    "Le classement alphabétique a pris un jour de congé.",
  ];
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const prop = createAnimatedProp(root, {
    color: "#a44178",
    cover: createCoverTexture("404\nLE TOME FANTÔME", "Éditions du lien perdu", "#a44178"),
    pageContent: {
      left: "Avis de recherche\n\nUne page a été aperçue derrière cette bibliothèque.\n\nSignes particuliers : beaucoup d'idées, aucun sens de l'orientation.",
      right: "404\n\nCette histoire attend encore sa première ligne.\n\nEn attendant, les autres livres sont bien à leur place.",
    },
  });
  let frame;
  let started = performance.now();
  let index = 0;
  let disposed = false;
  function render(now) {
    if (disposed) return;
    const area = root.getBoundingClientRect();
    const progress = motion.matches ? 1 : .75 + .25 * (.5 - .5 * Math.cos((now - started) / 700));
    prop.render(progress, { left: area.left + area.width * .51, top: area.top + area.height * .12, width: area.width * .34, height: area.height * .76 });
    if (!motion.matches && !document.hidden) frame = requestAnimationFrame(render);
  }
  const redraw = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(render); };
  prop.ready.then((ready) => { if (ready) redraw(); });
  document.querySelector("[data-lost-search]").addEventListener("click", () => {
    const message = messages[index++ % messages.length];
    document.querySelector("[data-lost-status]").textContent = message;
    prop.setPageContent({ right: `404\n\n${message}\n\nPromis, la bibliothèque contient de vraies pages.` });
    started = performance.now();
    redraw();
  });
  motion.addEventListener("change", redraw);
  document.addEventListener("visibilitychange", redraw);
  window.addEventListener("resize", redraw);
  window.addEventListener("pagehide", (event) => {
    cancelAnimationFrame(frame);
    if (!event.persisted) { disposed = true; prop.destroy(); }
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted && !disposed) { started = performance.now(); redraw(); }
  });
}
