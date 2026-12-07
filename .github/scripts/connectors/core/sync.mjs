/**
 * Domain: connector core.
 * Runs every enabled connector from the central module registry.
 */
import { spawn } from "node:child_process";
import { configValue, connectorConfig } from "./config.mjs";
import { connectorArguments, connectorModule, connectorNames } from "./modules.mjs";

function run(name) {
  const module = connectorModule(name);
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [new URL(module.syncScript, import.meta.url).pathname, ...connectorArguments(name)], { stdio: "inherit" });
    child.once("error", reject);
    child.once("close", (code) => code === 0 ? resolve() : reject(new Error(`${module.syncScript} exited with ${code}.`)));
  });
}

const enabled = [];
for (const name of connectorNames()) {
  const config = await connectorConfig(name);
  if (configValue(config, "enabled") === "true") {
    enabled.push(name);
  }
}

for (const name of enabled) {
  console.log(`Synchronizing ${name}.`);
  await run(name);
}
