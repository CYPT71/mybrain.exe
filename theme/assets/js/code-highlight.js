import hljs from "https://cdn.jsdelivr.net/gh/highlightjs/cdn-release@11.11.1/build/es/highlight.min.js";

let codeDialog;
let lastTrigger;

function createCodeDialog() {
  if (codeDialog) return codeDialog;
  codeDialog = document.createElement("dialog");
  codeDialog.className = "code-reader-dialog";
  codeDialog.innerHTML = `<article class="code-reader-sheet"><header class="code-reader-header"><p class="code-reader-eyebrow">Extrait de carnet</p><span class="code-reader-language" data-code-reader-language></span><button type="button" class="code-reader-close" data-code-reader-close aria-label="Fermer le code" title="Fermer (Échap)"><span aria-hidden="true">×</span></button></header><div class="code-reader-content" data-code-reader-content></div><p class="code-reader-hint">Échap pour refermer</p></article>`;
  codeDialog.addEventListener("click", (event) => {
    if (event.target === codeDialog || event.target.closest("[data-code-reader-close]")) codeDialog.close();
  });
  codeDialog.addEventListener("close", () => {
    document.body.classList.remove("is-code-reader-open");
    lastTrigger?.focus();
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
  const clone = document.createElement("code");
  clone.className = [...block.classList].filter((name) => name !== "hljs").join(" ");
  clone.textContent = block.textContent;
  if (languageClass) hljs.highlightElement(clone);
  const pre = document.createElement("pre");
  pre.className = "code-highlight";
  pre.append(clone);
  content.replaceChildren(pre);
  language.textContent = languageClass ? languageClass.replace("language-", "") : "texte";
  lastTrigger = trigger;
  document.body.classList.add("is-code-reader-open");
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
    if ([...block.classList].some((name) => name.startsWith("language-")) && !block.dataset.highlighted) hljs.highlightElement(block);
    decorateCodeBlock(block);
  });
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", enhanceCodeBlocks, { once: true });
else enhanceCodeBlocks();
document.addEventListener("site:navigation", enhanceCodeBlocks);
