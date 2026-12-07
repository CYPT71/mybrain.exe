/**
 * Domain: connector core.
 * Registry of connector modules; add or remove entries here to change both
 * workflow settings export and synchronization orchestration.
 */
import { googleDriveModules } from "../google-drive/modules.mjs";
export const connectorModules = Object.freeze({
  "google-drive": Object.freeze({
    settingsOutput: "google_drive",
    syncScript: "../google-drive/sync.mjs",
    arguments: Object.freeze([]),
    modules: googleDriveModules,
  }),
  git: Object.freeze({
    settingsOutput: "git",
    syncScript: "../repository/sync.mjs",
    arguments: Object.freeze(["$connector"]),
  }),
  github: Object.freeze({
    settingsOutput: "github",
    syncScript: "../repository/sync.mjs",
    arguments: Object.freeze(["$connector"]),
  }),
});

export function connectorNames() {
  return Object.keys(connectorModules);
}

export function connectorModule(name) {
  const module = connectorModules[name];
  if (!module) throw new Error(`Unknown connector module: ${name}.`);
  return module;
}

export function connectorArguments(name) {
  return connectorModule(name).arguments.map((argument) => argument === "$connector" ? name : argument);
}
export function connectorSubmodule(connectorName, moduleName) {
  const module = connectorModule(connectorName).modules?.[moduleName];
  if (!module) throw new Error(`Unknown ${connectorName} module: ${moduleName}.`);
  return module;
}
