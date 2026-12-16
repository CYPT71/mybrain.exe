// Notes live in this browser's IndexedDB.
const DB_NAME = "mybrain-notes";
const LEGACY_KEY = "mybrain:notes:v1";
const channel = "BroadcastChannel" in window ? new BroadcastChannel("mybrain-notes") : null;
const listeners = new Set();
let opening;

const request = (req) => new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
const done = (tx) => new Promise((resolve, reject) => { tx.oncomplete = resolve; tx.onerror = tx.onabort = () => reject(tx.error); });
const valid = (n) => n && typeof n.id === "string" && typeof n.url === "string" && (typeof n.text === "string" || n.deletedAt);

function database() {
  opening ??= request(Object.assign(indexedDB.open(DB_NAME, 1), {
    onupgradeneeded: ({ target }) => {
      target.result.createObjectStore("notes", { keyPath: "id" });
    },
  })).then(migrate);
  return opening;
}

// Notes written before IndexedDB sat in localStorage: move them once, then drop the old key.
async function migrate(db) {
  let legacy = [];
  try { legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) || "[]"); } catch {}
  if (Array.isArray(legacy) && legacy.length) {
    const tx = db.transaction("notes", "readwrite");
    legacy.filter(valid).forEach((note) => tx.objectStore("notes").put(note));
    await done(tx);
  }
  localStorage.removeItem(LEGACY_KEY);
  return db;
}

async function all() {
  const db = await database();
  return request(db.transaction("notes").objectStore("notes").getAll());
}

function changed() {
  listeners.forEach((fn) => fn());
  channel?.postMessage("changed");
}

// randomUUID needs a secure context, and the phone reaches the dev server over plain http.
const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export const readNotes = async () => (await all()).filter((n) => !n.deletedAt);
// Deleted notes stay as tombstones so a sync between devices cannot bring them back.
export const readAllRecords = all;

async function put(note) {
  const db = await database();
  const tx = db.transaction("notes", "readwrite");
  tx.objectStore("notes").put(note);
  await done(tx);
  navigator.storage?.persist?.();
  changed();
  return note;
}

export async function saveNote(note) {
  const now = new Date().toISOString();
  const known = note.id && (await all()).find((n) => n.id === note.id);
  return put(known ? { ...known, ...note, updatedAt: now } : { ...note, id: newId(), createdAt: now, updatedAt: now });
}

export async function deleteNote(id) {
  const known = (await all()).find((n) => n.id === id);
  if (known) await put({ id, url: known.url, title: known.title, deletedAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
}

// The newer copy of each note wins, so merging the same notes twice changes nothing.
export async function mergeNotes(list) {
  if (!Array.isArray(list)) throw new TypeError("not a notes export");
  const known = new Map((await all()).map((n) => [n.id, n]));
  const db = await database();
  const tx = db.transaction("notes", "readwrite");
  let added = 0;
  for (const note of list.filter(valid)) {
    const current = known.get(note.id);
    if (current && String(note.updatedAt) <= String(current.updatedAt)) continue;
    if (!current && !note.deletedAt) added++;
    tx.objectStore("notes").put(note);
  }
  await done(tx);
  changed();
  return added;
}


export const onNotesChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
channel?.addEventListener("message", () => listeners.forEach((fn) => fn()));
