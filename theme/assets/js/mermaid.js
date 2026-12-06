import mermaid from "https://cdn.jsdelivr.net/npm/mermaid@12/dist/mermaid.esm.min.mjs";

mermaid.initialize({
  startOnLoad: false,
  securityLevel: "strict",
  theme: "base",
  themeVariables: {
    background: "#fffefa",
    primaryColor: "#f5f7e9",
    primaryTextColor: "#1d2922",
    primaryBorderColor: "#879660",
    secondaryColor: "#fffefa",
    secondaryTextColor: "#1d2922",
    secondaryBorderColor: "#c5cfaa",
    tertiaryColor: "#f5efe0",
    tertiaryTextColor: "#1d2922",
    tertiaryBorderColor: "#d9c9a6",
    lineColor: "#72804e",
    fontFamily: '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif',
  },
});

async function renderDiagrams() {
  const diagrams = document.querySelectorAll(".mermaid-diagram:not([data-render-state]) pre.mermaid");
  if (diagrams.length === 0) return;

  for (const diagram of diagrams) {
    const figure = diagram.closest(".mermaid-diagram");
    const source = diagram.textContent;
    figure?.setAttribute("data-render-state", "rendering");

    try {
      await mermaid.run({ nodes: [diagram] });
      if (!diagram.querySelector("svg")) {
        throw new Error("Mermaid completed without producing an SVG.");
      }

      figure?.setAttribute("data-render-state", "ready");
    } catch (error) {
      console.error("Unable to render Mermaid diagram:", error);
      diagram.textContent = source;
      figure?.setAttribute("data-render-state", "error");
      figure?.removeAttribute("tabindex");
      figure?.removeAttribute("aria-haspopup");
      figure?.setAttribute("role", "group");

      const message = document.createElement("p");
      message.className = "mermaid-diagram-error";
      message.setAttribute("role", "alert");
      message.textContent = "Ce schéma n’a pas pu être affiché. Son contenu reste disponible ci-dessous.";
      figure?.append(message);
    }
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", renderDiagrams, { once: true });
} else {
  renderDiagrams();
}

document.addEventListener("site:navigation", renderDiagrams);
