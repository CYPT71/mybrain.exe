const mermaidUrl = "https://cdn.jsdelivr.net/npm/mermaid@12.4.1/dist/mermaid.esm.min.mjs";
const jobs = new WeakMap();
let library;
let diagramNumber = 0;

function loadMermaid() {
  library ??= import(mermaidUrl).then(({ default: mermaid }) => {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      theme: "base",
      themeVariables: {
        background: "#fffefa", primaryColor: "#f5f7e9", primaryTextColor: "#1d2922",
        primaryBorderColor: "#879660", lineColor: "#72804e", fontFamily: "Georgia, serif",
      },
    });
    return mermaid;
  }).catch((error) => {
    library = undefined;
    throw error;
  });
  return library;
}

function prepareDiagrams(root) {
  root.querySelectorAll("pre > code.language-mermaid").forEach((code) => {
    const pre = code.parentElement;
    pre.textContent = code.textContent;
    pre.classList.add("mermaid");
    // Code enhancement may have run before the diagram renderer arrived.
    pre.classList.remove("code-highlight", "code-highlight--interactive");
    pre.removeAttribute("data-code-reader");
    pre.removeAttribute("tabindex");
    pre.removeAttribute("aria-label");
  });
  root.querySelectorAll("pre.mermaid").forEach((pre) => {
    if (pre.closest(".mermaid-diagram")) return;
    const figure = document.createElement("figure");
    figure.className = "mermaid-diagram";
    figure.dataset.renderState = "pending";
    const loading = document.createElement("p");
    loading.className = "mermaid-diagram-loading";
    loading.dataset.mermaidLoading = "";
    loading.setAttribute("role", "status");
    loading.textContent = "Préparation du schéma…";
    pre.before(figure);
    figure.append(loading, pre);
  });
}

function showSource(figure, pre, source) {
  pre.textContent = source;
  pre.removeAttribute("aria-hidden");
  figure.dataset.renderState = "error";
  figure.removeAttribute("tabindex");
  figure.removeAttribute("aria-haspopup");
  figure.removeAttribute("aria-label");
  figure.setAttribute("role", "group");
  const message = document.createElement("p");
  message.className = "mermaid-diagram-error";
  message.setAttribute("role", "status");
  message.textContent = "Le schéma est indisponible. Sa source reste consultable.";
  const details = document.createElement("details");
  details.className = "mermaid-diagram-source";
  const summary = document.createElement("summary");
  summary.textContent = "Afficher la source du schéma";
  details.append(summary, pre);
  const retry = document.createElement("button");
  retry.type = "button";
  retry.className = "mermaid-diagram-retry";
  retry.textContent = "Réessayer";
  retry.addEventListener("click", () => {
    message.remove();
    details.remove();
    retry.remove();
    figure.append(pre);
    figure.dataset.renderState = "pending";
    void renderMermaidDiagrams(figure.parentElement);
  }, { once: true });
  figure.append(message, details, retry);
}

async function renderDiagram(figure, pre) {
  const source = pre.textContent;
  figure.dataset.renderState = "rendering";
  figure.setAttribute("aria-busy", "true");
  const loading = figure.querySelector("[data-mermaid-loading]");
  if (loading) loading.hidden = false;
  try {
    const mermaid = await loadMermaid();
    if (!figure.isConnected) return;
    if (!await mermaid.parse(source, { suppressErrors: true })) throw new Error("Invalid Mermaid source.");
    const { svg } = await mermaid.render(`mybrain-diagram-${++diagramNumber}`, source);
    if (!figure.isConnected) return;
    // Only the SVG produced by Mermaid in strict mode is inserted as markup.
    pre.innerHTML = svg;
    if (!pre.querySelector("svg")) throw new Error("Mermaid produced no SVG.");
    figure.dataset.renderState = "ready";
    pre.removeAttribute("aria-hidden");
    figure.tabIndex = 0;
    figure.setAttribute("role", "button");
    figure.setAttribute("aria-haspopup", "dialog");
    figure.setAttribute("aria-label", "Agrandir et explorer ce schéma");
  } catch {
    if (figure.isConnected) showSource(figure, pre, source);
  } finally {
    jobs.delete(figure);
    figure.removeAttribute("aria-busy");
    const loading = figure.querySelector("[data-mermaid-loading]");
    if (loading) loading.hidden = true;
    if (figure.isConnected) figure.dispatchEvent(new CustomEvent("mybrain:diagram-rendered", { bubbles: true }));
  }
}

export function renderMermaidDiagrams(root = document) {
  if (!root) return Promise.resolve();
  // Wrapping is synchronous so pagination records the figure as its source unit.
  prepareDiagrams(root);
  return Promise.all([...root.querySelectorAll(".mermaid-diagram")].map((figure) => {
    if (jobs.has(figure)) return jobs.get(figure);
    if (["ready", "error"].includes(figure.dataset.renderState)) return undefined;
    const pre = figure.querySelector("pre.mermaid");
    if (!pre) return undefined;
    const job = renderDiagram(figure, pre);
    jobs.set(figure, job);
    return job;
  }));
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => void renderMermaidDiagrams(), { once: true });
} else void renderMermaidDiagrams();
document.addEventListener("site:navigation", () => void renderMermaidDiagrams());
