import { cp, mkdir, mkdtemp, rm } from "node:fs/promises";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { configValue, connectorConfig } from "./connector-config.mjs";

const config = await connectorConfig("git");
if (configValue(config, "enabled") !== "true") process.exit(0);

const repository = configValue(config, "repository");
const branch = configValue(config, "branch", "main");
const source = configValue(config, "source", "content");
const destination = configValue(config, "destination", "content");
if (!repository.startsWith("git@") || !repository.includes(":")) {
  throw new Error("connectors.git.repository must be an SSH Git URL.");
}
if (!process.env.SSH_AUTH_SOCK) {
  throw new Error("No SSH agent is available for the Git connector.");
}

function safeRelative(value, label) {
  const normalized = value.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
  if (!normalized || normalized.split("/").includes("..")) throw new Error(`Invalid ${label}: ${value}`);
  return normalized;
}

function run(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit", ...options });
    child.once("error", reject);
    child.once("close", (code) => code === 0 ? resolve() : reject(new Error(`${command} exited with ${code}.`)));
  });
}

const temporary = await mkdtemp(path.join(os.tmpdir(), "benchpress-git-"));
try {
  const checkout = path.join(temporary, "checkout");
  await run("git", ["clone", "--depth", "1", "--branch", branch, repository, checkout]);
  const sourcePath = path.resolve(checkout, safeRelative(source, "git source"));
  if (!sourcePath.startsWith(`${checkout}${path.sep}`)) throw new Error("Git source escapes its checkout.");
  const targets = [path.resolve(safeRelative(destination, "git destination"))];
  const buildContent = path.resolve(".cache/google-drive-build-content");
  targets.push(path.join(buildContent, safeRelative(destination, "git destination")));
  for (const target of targets) {
    await mkdir(target, { recursive: true });
    await cp(sourcePath, target, { recursive: true, force: true });
  }
  console.log(`Imported ${source} from ${repository} into ${destination}.`);
} finally {
  await rm(temporary, { recursive: true, force: true });
}
