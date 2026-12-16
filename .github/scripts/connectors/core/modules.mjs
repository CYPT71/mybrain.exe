/** Déclare les connecteurs disponibles et leurs options de lancement.
 *  core ne connaît un connecteur que par son script : aucun import d'un autre dossier. */

/**
 * Connector registry entry consumed by settings export and synchronization.
 * @typedef {Object} ConnectorModule
 * @property {string} settingsOutput GitHub Actions output key, such as google_drive.
 * @property {string} syncScript Script path resolved relative to core/sync.mjs.
 * @property {ReadonlyArray<string>} arguments Child-process arguments; $connector expands to the registry key.
 */

/** Lancés dans cet ordre ; chacun ne dépose que ses propres fichiers dans le dossier de build.
 *  @type {Readonly<Object<string, Readonly<ConnectorModule>>>} */
export const connectorModules = Object.freeze({
  "google-drive": Object.freeze({
    settingsOutput: "google_drive",
    syncScript: "../google-drive/sync.mjs",
    arguments: Object.freeze([]),
  }),
  "google-docs": Object.freeze({
    settingsOutput: "google_docs",
    syncScript: "../google-docs/sync.mjs",
    arguments: Object.freeze([]),
  }),
});

/** Liste les connecteurs déclarés, y compris ceux désactivés dans la configuration. */
export function connectorNames() {
  return Object.keys(connectorModules);
}

/** Retrouve un connecteur déclaré ; une faute dans son nom provoque une erreur. */
export function connectorModule(name) {
  const module = connectorModules[name];
  if (!module) throw new Error(`Unknown connector module: ${name}.`);
  return module;
}

/** Prépare les arguments de lancement et remplace le marqueur $connector par son nom. */
export function connectorArguments(name) {
  return connectorModule(name).arguments.map((argument) => argument === "$connector" ? name : argument);
}
