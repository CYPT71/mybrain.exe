import hljs from "https://cdn.jsdelivr.net/gh/highlightjs/cdn-release@11.11.1/build/es/highlight.min.js";

function highlightCodeBlocks() {
  document.querySelectorAll('pre > code[class*="language-"]').forEach((block) => {
    if (block.dataset.highlighted) return;

    hljs.highlightElement(block);
    block.parentElement.classList.add("code-highlight");
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", highlightCodeBlocks, { once: true });
} else {
  highlightCodeBlocks();
}

document.addEventListener("site:navigation", highlightCodeBlocks);
