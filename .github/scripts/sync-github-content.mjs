import { cp, mkdir, mkdtemp, rm } from "node:fs/promises";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { configValue, connectorConfig } from "./connector-config.mjs";

const config = await connectorConfig("github");
if (configValue(config, "enabled") !== "true") process.exit(0);

const repository = configValue(config, "repository");
const branch = configValue(config, "branch", "main");
const source = configValue(config, "source", "content");
const destination = configValue(config, "destination", "content");
const token = process.env.GITHUB_CONNECTOR_TOKEN?.trim();
if (!/^[\w.-]+\/[\w.-]+$/.test(repository)) {
  throw new Error("connectors.github.repository must use the owner/repository form.");
}
if (!token) throw new Error("Missing GITHUB_CONNECTOR_TOKEN.");

function safeRelative(value, label) {
  const normalized = value.replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
  if (!normalized || normalized.split("/").includes("..")) throw new Error(`Invalid ${label}: ${value}`);
  return normalized;
}

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: "inherit", env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } });
    child.once("error", reject);
    child.once("close", (code) => code === 0 ? resolve() : reject(new Error(`${command} exited with ${code}.`)));
  });
}

const temporary = await mkdtemp(path.join(os.tmpdir(), "benchpress-github-"));
try {
  const checkout = path.join(temporary, "checkout");
  const url = `https://x-access-token:${encodeURIComponent(token)}@github.com/${repository}.git`;
  await run("git", ["clone", "--depth", "1", "--branch", branch, url, checkout]);
  const sourcePath = path.resolve(checkout, safeRelative(source, "GitHub source"));
  if (!sourcePath.startsWith(`${checkout}${path.sep}`)) throw new Error("GitHub source escapes its checkout.");
  const targets = [path.resolve(safeRelative(destination, "GitHub destination"))];
  targets.push(path.join(path.resolve(".cache/google-drive-build-content"), safeRelative(destination, "GitHub destination")));
  for (const target of targets) {
    await mkdir(target, { recursive: true });
    await cp(sourcePath, target, { recursive: true, force: true });
  }
  console.log(`Imported ${source} from GitHub ${repository} into ${destination}.`);
} finally {
  await rm(temporary, { recursive: true, force: true });
}
