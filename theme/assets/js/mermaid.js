import mermaid from "https://cdn.jsdelivr.net/npm/mermaid@12/dist/mermaid.esm.min.mjs";

mermaid.initialize({
  startOnLoad: false,
  securityLevel: "strict",
  theme: "neutral",
});

async function renderDiagrams() {
  const diagrams = document.querySelectorAll("pre.mermaid");
  if (diagrams.length === 0) return;

  try {
    await mermaid.run({ nodes: diagrams });
  } catch (error) {
    console.error("Unable to render Mermaid diagram:", error);
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", renderDiagrams, { once: true });
} else {
  renderDiagrams();
}
