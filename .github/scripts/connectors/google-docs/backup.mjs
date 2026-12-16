/** Sauvegarde du Markdown synchronisé (et de ses images) : un commit par changement sur une
 *  branche dédiée, jamais main. Réglages : bloc backup de config/connectors/google-docs.yml.
 *  Garde-fou : la publication s'arrête si la synchro retire trop de livres déjà sauvegardés
 *  (BACKUP_ALLOW_REMOVAL=true pour une suppression voulue). */
import { execFile } from "node:child_process";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { connectorConfig, configValue, yamlBlock } from "./config.mjs";

const run = promisify(execFile);
const buildContentDirectory = path.resolve(process.env.BUILD_CONTENT_DIRECTORY || ".cache/google-drive-build-content");
const cacheMetadataFile = path.resolve(".cache/google-docs/metadata.json");
const worktree = path.resolve(".cache/content-backup");
const strategies = new Set(["none", "git"]);
let orphanBranch = null;

const git = async (args, cwd = ".") => (await run("git", args, { cwd, maxBuffer: 64 * 1024 * 1024 })).stdout.trim();

/** Lit le bloc backup ; une stratégie inconnue vaut none (avec un avertissement). */
export function backupSettings(source) {
  const backup = yamlBlock(source, "backup");
  const strategy = configValue(backup, "markdown", "none");
  if (strategy === "release") console.warn("Sauvegarde : la stratégie release n'existe plus ici ; mettre release.markdown: true dans google-drive.yml.");
  else if (!strategies.has(strategy)) console.warn(`Sauvegarde : stratégie « ${strategy} » inconnue, aucune sauvegarde.`);
  const ratio = Number(configValue(backup, "max-removed", "0.3"));
  return {
    strategy: strategies.has(strategy) ? strategy : "none",
    branch: configValue(backup, "branch", "content-backup"),
    maxRemoved: Number.isFinite(ratio) && ratio >= 0 ? ratio : 0.3,
  };
}

/** Fichiers sauvegardés : tous les Markdown et le dossier images/, en chemins relatifs. */
async function backedUpFiles(root, relative = "") {
  const output = [];
  let entries;
  try {
    entries = await readdir(path.join(root, relative), { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") return output;
    throw error;
  }
  for (const entry of entries) {
    if (entry.name === ".git") continue;
    const file = path.posix.join(relative, entry.name);
    if (entry.isDirectory()) output.push(...await backedUpFiles(root, file));
    else if (file.endsWith(".md") || file.startsWith("images/")) output.push(file);
  }
  return output.sort();
}

/** Identifiant Drive → fichier et date de modification, pour retrouver chaque livre. */
async function manifest() {
  try {
    const records = JSON.parse(await readFile(cacheMetadataFile, "utf8"));
    return Object.fromEntries(Object.entries(records)
      .filter(([, record]) => record.kind === "Google Doc")
      .map(([id, record]) => [id, { file: record.relativePath, modifiedTime: record.modifiedTime }])
      .sort(([a], [b]) => a.localeCompare(b)));
  } catch (error) {
    if (error.code === "ENOENT") return {};
    throw error;
  }
}

/** Prépare le worktree de la branche ; la crée vide (orpheline) la première fois. */
async function openWorktree(branch) {
  await rm(worktree, { recursive: true, force: true });
  await git(["worktree", "prune"]);
  let exists = true;
  try {
    await git(["fetch", "--depth=1", "origin", `+refs/heads/${branch}:refs/remotes/origin/${branch}`]);
  } catch {
    exists = false;
  }
  if (exists) {
    await git(["worktree", "add", "--detach", worktree, `origin/${branch}`]);
  } else {
    console.log(`Sauvegarde : branche ${branch} absente, création.`);
    await git(["worktree", "add", "--detach", worktree, "HEAD"]);
    orphanBranch = `backup-${Date.now()}`;
    await git(["checkout", "--quiet", "--orphan", orphanBranch], worktree);
    await git(["rm", "-r", "--quiet", "--force", "--cached", "."], worktree);
    await git(["clean", "-fdxq"], worktree);
  }
  return exists;
}

async function closeWorktree() {
  await git(["worktree", "remove", "--force", worktree]).catch(() => rm(worktree, { recursive: true, force: true }));
  await git(["worktree", "prune"]).catch(() => {});
  // The first run's temporary local branch is not needed once pushed.
  if (orphanBranch) await git(["branch", "-D", orphanBranch]).catch(() => {});
}

async function main() {
  const settings = backupSettings(await connectorConfig("google-docs"));
  if (settings.strategy === "none") return console.log("Sauvegarde : désactivée (backup.markdown: none).");

  const after = await backedUpFiles(buildContentDirectory);
  if (!after.some((file) => file.endsWith(".md"))) throw new Error(`Sauvegarde : aucun Markdown dans ${buildContentDirectory} ; la synchronisation a-t-elle tourné ?`);

  await openWorktree(settings.branch);
  try {
    const before = await backedUpFiles(worktree);
    const books = (files) => files.filter((file) => file.endsWith(".md"));
    const removed = books(before).filter((file) => !after.includes(file));
    const ratio = books(before).length ? removed.length / books(before).length : 0;
    // A Drive mistake must not silently empty the library: stop before the site is rebuilt.
    if (ratio > settings.maxRemoved && process.env.BACKUP_ALLOW_REMOVAL !== "true") {
      throw new Error(
        `Sauvegarde : ${removed.length} livre(s) sur ${books(before).length} ont disparu de Drive (plus de ${Math.round(settings.maxRemoved * 100)} %) :\n` +
        removed.map((file) => `  - ${file}`).join("\n") +
        "\nPublication arrêtée, le site en ligne reste intact. Relancer le workflow à la main avec allow-removal pour confirmer.",
      );
    }

    // Mirror: the branch holds exactly the synced Markdown, images and manifest.
    for (const file of before) await rm(path.join(worktree, file), { force: true });
    for (const file of after) {
      await mkdir(path.dirname(path.join(worktree, file)), { recursive: true });
      await cp(path.join(buildContentDirectory, file), path.join(worktree, file));
    }
    await writeFile(path.join(worktree, "manifest.json"), `${JSON.stringify(await manifest(), null, 2)}\n`);

    await git(["add", "--all", "."], worktree);
    const status = await git(["diff", "--cached", "--name-status", "--no-renames"], worktree);
    if (!status) return console.log(`Sauvegarde : inchangée (${settings.branch}).`);
    const changes = status.split("\n").map((line) => line.split("\t")).filter(([, file]) => file.endsWith(".md"));
    const count = (letter) => changes.filter(([state]) => state === letter).length;
    const message = `Sauvegarde : ${count("A")} ajouté(s), ${count("M")} modifié(s), ${count("D")} retiré(s)`;
    await git([
      "-c", "user.name=github-actions[bot]",
      "-c", "user.email=41898282+github-actions[bot]@users.noreply.github.com",
      "commit", "--quiet", "--message", message,
      "--message", changes.map(([state, file]) => `${state} ${file}`).join("\n") || "Images ou manifeste mis à jour.",
    ], worktree);
    await git(["push", "--quiet", "origin", `HEAD:refs/heads/${settings.branch}`], worktree);
    console.log(`${message} → ${settings.branch}.`);
  } finally {
    await closeWorktree();
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    await main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
