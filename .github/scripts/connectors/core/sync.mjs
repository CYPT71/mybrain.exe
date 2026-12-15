/** Lance les connecteurs activés, un par un, depuis la racine du projet. */
import { spawn } from "node:child_process";
import { configValue, connectorConfig } from "./config.mjs";
import { connectorArguments, connectorModule, connectorNames } from "./modules.mjs";

/** Lance le connecteur avec Node et attend sa fin. Le premier échec arrête la synchronisation. */
function run(name) {
  const module = connectorModule(name);
  const script = new URL(module.syncScript, import.meta.url).pathname;
  const args = connectorArguments(name);
  console.log(`[${name}] script: ${module.syncScript}${args.length ? ` args: ${args.join(" ")}` : ""}`);
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, ...args], { stdio: "inherit" });
    child.once("error", (err) => {
      console.error(`[${name}] erreur de lancement : ${err.message}`);
      reject(err);
    });
    child.once("close", (code) => {
      const elapsed = ((Date.now() - start) / 1000).toFixed(1);
      if (code === 0) {
        console.log(`[${name}] terminé en ${elapsed}s`);
        resolve();
      } else {
        console.error(`[${name}] échec (code ${code}) après ${elapsed}s`);
        reject(new Error(`${module.syncScript} exited with ${code}.`));
      }
    });
  });
}

console.log("Découverte des connecteurs...");
const enabled = [];
for (const name of connectorNames()) {
  const config = await connectorConfig(name);
  const isEnabled = configValue(config, "enabled") === "true";
  console.log(`[${name}] ${isEnabled ? "activé" : "désactivé"}`);
  if (isEnabled) enabled.push(name);
}

if (enabled.length === 0) {
  console.log("Aucun connecteur activé.");
} else {
  console.log(`\nSynchronisation de ${enabled.length} connecteur(s) : ${enabled.join(", ")}`);
  for (const name of enabled) {
    console.log(`\n[${name}] démarrage...`);
    await run(name);
  }
  console.log("\nSynchronisation terminée.");
}
