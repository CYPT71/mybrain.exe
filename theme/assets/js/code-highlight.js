import hljs from "https://cdn.jsdelivr.net/gh/highlightjs/cdn-release@11.11.1/build/es/highlight.min.js";

let codeDialog;
let lastTrigger;
let closeTimer;

function closeCodeDialog() {
  if (!codeDialog?.open || codeDialog.classList.contains("is-closing")) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    codeDialog.close();
    return;
  }
  codeDialog.classList.add("is-closing");
  closeTimer = window.setTimeout(() => codeDialog.close(), 260);
}

function createCodeDialog() {
  if (codeDialog) return codeDialog;
  codeDialog = document.createElement("dialog");
  codeDialog.className = "code-reader-dialog";
  codeDialog.innerHTML = `<article class="code-reader-sheet"><header class="code-reader-header"><p class="code-reader-eyebrow">Extrait de carnet</p><span class="code-reader-language" data-code-reader-language></span><button type="button" class="code-reader-close" data-code-reader-close aria-label="Fermer le code" title="Fermer (Échap)"><span aria-hidden="true">×</span><span>Fermer</span></button></header><div class="code-reader-content" data-code-reader-content></div><p class="code-reader-hint">Échap pour refermer</p></article>`;
  codeDialog.addEventListener("click", (event) => {
    if (event.target === codeDialog || event.target.closest("[data-code-reader-close]")) closeCodeDialog();
  });
  codeDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeCodeDialog();
  });
  codeDialog.addEventListener("close", () => {
    window.clearTimeout(closeTimer);
    codeDialog.classList.remove("is-closing");
    document.body.classList.remove("is-code-reader-open");
    if (lastTrigger?.isConnected) lastTrigger.focus();
  });
  document.body.append(codeDialog);
  return codeDialog;
}

function openCode(block, trigger) {
  const dialog = createCodeDialog();
  const content = dialog.querySelector("[data-code-reader-content]");
  const language = dialog.querySelector("[data-code-reader-language]");
  const languageClass = [...block.classList].find((name) => name.startsWith("language-"));
  // Pagination can move the original node; always build a clean, highlighted
  // copy for the enlarged view so its syntax colours remain intact.
  const clone = block.cloneNode(true);
  clone.removeAttribute("id");
  clone.querySelectorAll("[id]").forEach((element) => element.removeAttribute("id"));
  if (languageClass && !clone.querySelector(".hljs-keyword, .hljs-string, .hljs-comment")) {
    clone.textContent = block.textContent;
    hljs.highlightElement(clone);
  }
  const pre = document.createElement("pre");
  pre.className = "code-highlight";
  pre.append(clone);
  content.replaceChildren(pre);
  language.textContent = languageClass ? languageClass.replace("language-", "") : "texte";
  lastTrigger = trigger;
  document.body.classList.add("is-code-reader-open");
  window.clearTimeout(closeTimer);
  dialog.classList.remove("is-closing");
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
}

function decorateCodeBlock(block) {
  const pre = block.parentElement;
  if (!(pre instanceof HTMLPreElement) || pre.dataset.codeReader) return;
  pre.dataset.codeReader = "true";
  pre.classList.add("code-highlight", "code-highlight--interactive");
  pre.tabIndex = 0;
  pre.setAttribute("aria-label", "Agrandir ce bloc de code");
  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "code-expand-button";
  trigger.textContent = "Agrandir";
  trigger.setAttribute("aria-label", "Agrandir ce bloc de code");
  trigger.addEventListener("click", (event) => {
    event.stopPropagation();
    openCode(block, trigger);
  });
  pre.append(trigger);
  pre.addEventListener("click", () => {
    if (!window.getSelection()?.toString()) openCode(block, pre);
  });
  pre.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openCode(block, pre);
    }
  });
}

function enhanceCodeBlocks() {
  document.querySelectorAll("pre > code").forEach((block) => {
    if (block.matches(".language-mermaid") || block.closest(".mermaid-diagram")) return;
    if ([...block.classList].some((name) => name.startsWith("language-")) && !block.dataset.highlighted) hljs.highlightElement(block);
    decorateCodeBlock(block);
  });
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", enhanceCodeBlocks, { once: true });
else enhanceCodeBlocks();
document.addEventListener("site:navigation", () => {
  // A soft navigation may replace the original trigger. Close immediately so
  // the modal never outlives the article it belongs to.
  if (codeDialog?.open) {
    window.clearTimeout(closeTimer);
    codeDialog.classList.remove("is-closing");
    codeDialog.close();
  }
  enhanceCodeBlocks();
});
