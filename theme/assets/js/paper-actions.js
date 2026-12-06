const page = document.querySelector(".article-page");
const back = document.querySelector("[data-paper-back]");
const discard = document.querySelector("[data-paper-discard]");
back?.addEventListener("click", () => { page?.classList.add("is-folding"); window.setTimeout(() => { if (history.length > 1) history.back(); else location.href = "/r/"; }, 360); });
discard?.addEventListener("click", () => { page?.classList.add("is-discarded"); window.setTimeout(() => { location.href = discard.dataset.rootUrl; }, 560); });
