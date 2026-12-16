import { loadRuntimeDependency } from "@/system/runtime-dependencies.js";
let mermaidPromise;

function loadMermaid() {
  if (!mermaidPromise) {
    mermaidPromise = loadRuntimeDependency("mermaid")
      .then(({ default: mermaid }) => {
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          // dagre instead of mermaid 12's default ELK: same diagrams, 1.5 MB lighter.
          layout: "dagre",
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
        return mermaid;
      })
      .catch((error) => {
        mermaidPromise = undefined;
        throw error;
      });
  }
  return mermaidPromise;
}

function markDiagramError(diagram, figure, source, error) {
  console.error("Unable to render Mermaid diagram:", error);
  diagram.textContent = source;
  diagram.removeAttribute("aria-hidden");

  const loading = figure.querySelector("[data-mermaid-loading]");
  if (loading) loading.hidden = true;

  figure.dataset.renderState = "error";
  figure.removeAttribute("tabindex");
  figure.removeAttribute("aria-haspopup");
  figure.setAttribute("role", "group");

  const message = document.createElement("p");
  message.className = "mermaid-diagram-error";
  message.setAttribute("role", "alert");
  message.textContent = "Le schéma est momentanément indisponible. Réessaie ou consulte sa source.";

  const sourceDetails = document.createElement("details");
  sourceDetails.className = "mermaid-diagram-source";
  const summary = document.createElement("summary");
  summary.textContent = "Afficher la source du schéma";
  sourceDetails.append(summary, diagram);

  const retry = document.createElement("button");
  retry.className = "mermaid-diagram-retry";
  retry.type = "button";
  retry.textContent = "Réessayer";
  retry.addEventListener("click", () => {
    message.remove();
    sourceDetails.remove();
    retry.remove();
    if (loading) loading.hidden = false;
    figure.dataset.renderState = "pending";
    figure.append(diagram);
    renderDiagrams();
  });

  figure.append(message, sourceDetails, retry);
}

async function renderDiagrams() {
  const diagrams = document.querySelectorAll(
    '.mermaid-diagram[data-render-state="pending"] pre.mermaid, .mermaid-diagram:not([data-render-state]) pre.mermaid',
  );
  if (diagrams.length === 0) return;

  let mermaid;
  try {
    mermaid = await loadMermaid();
  } catch (error) {
    diagrams.forEach((diagram) => {
      const figure = diagram.closest(".mermaid-diagram");
      if (figure) markDiagramError(diagram, figure, diagram.textContent, error);
    });
    return;
  }

  for (const diagram of diagrams) {
    const figure = diagram.closest(".mermaid-diagram");
    if (!figure) continue;

    const source = diagram.textContent;
    figure.dataset.renderState = "rendering";
    try {
      await mermaid.run({ nodes: [diagram] });
      if (!diagram.querySelector("svg")) {
        throw new Error("Mermaid completed without producing an SVG.");
      }

      const loading = figure.querySelector("[data-mermaid-loading]");
      if (loading) loading.hidden = true;
      figure.dataset.renderState = "ready";
      diagram.removeAttribute("aria-hidden");
      figure.tabIndex = 0;
      figure.setAttribute("role", "button");
      figure.setAttribute("aria-haspopup", "dialog");
      figure.setAttribute("aria-label", "Agrandir et explorer ce schéma");
    } catch (error) {
      markDiagramError(diagram, figure, source, error);
    }
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", renderDiagrams, { once: true });
} else {
  renderDiagrams();
}

document.addEventListener("site:navigation", renderDiagrams);
