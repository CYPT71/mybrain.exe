// Versioned, same-origin modules. Timeout leaves editorial content usable.
const modules = new Map();
const paths = { three: '../../vendor/three-0.181.0/index.js', mermaid: '../../vendor/mermaid-12.4.1/index.js', highlight: '../../vendor/highlight-11.11.1/index.js' };
export function loadRuntimeDependency(name) {
  if (!paths[name]) return Promise.reject(new Error('Dépendance inconnue.'));
  if (!modules.has(name)) {
    let timer;
    const request = Promise.race([
      import(new URL(paths[name], import.meta.url).href),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`Chargement de ${name} interrompu après 8 secondes.`)), 8000); }),
    ]).catch(error => { modules.delete(name); throw error; }).finally(() => clearTimeout(timer));
    modules.set(name, request);
  }
  return modules.get(name);
}
