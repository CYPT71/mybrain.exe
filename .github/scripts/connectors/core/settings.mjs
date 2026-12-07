import { configValue, connectorConfig } from "./config.mjs";
import { connectorModule, connectorNames } from "./modules.mjs";

for (const name of connectorNames()) {
  const config = await connectorConfig(name);
  console.log(`${connectorModule(name).settingsOutput}=${configValue(config, "enabled") === "true"}`);
}
