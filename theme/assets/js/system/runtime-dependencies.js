// npm dependencies are compiled into same-origin static modules by build:assets.
const modules = new Map();
const loaders = {
  three: () => import("three"),
  mermaid: () => import("mermaid"),
  highlight: () => import("highlight.js/lib/core"),
  "model-viewer": () => import("@google/model-viewer"),
};

export function loadRuntimeDependency(name) {
  if (!Object.hasOwn(loaders, name)) return Promise.reject(new Error("Dépendance inconnue."));
  if (!modules.has(name)) {
    let timer;
    const request = Promise.race([
      loaders[name](),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(`Chargement de ${name} interrompu après 8 secondes.`)), 8000);
      }),
    ]).catch(error => {
      modules.delete(name);
      throw error;
    }).finally(() => clearTimeout(timer));
    modules.set(name, request);
  }
  return modules.get(name);
}
