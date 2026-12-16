// Passkey-style pairing: one device shows a QR code, the other scans it, then both notebooks
// stay in step over a direct WebRTC link. The public PeerJS relay only introduces the two
// browsers; notes never pass through it.
import Peer from "peerjs";
import qrcode from "qrcode-generator";

const PREFIX = "#notes-sync=";
const EXPIRY = 5 * 60 * 1000;
const hex = (bytes) => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
const stamp = (records) => records.map((r) => `${r.id}@${r.updatedAt}`).sort().join("|");

function qrSvg(text) {
  const code = qrcode(0, "M");
  code.addData(text);
  code.make();
  return code.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
}

// Both sides send their whole notebook, then every local change; newer edits win (mergeNotes).
// A stamp of what both hold stops the echo.
function live(connection, store, report) {
  let last = "";
  let timer;
  let received = 0;
  async function send() {
    const records = await store.readAllRecords();
    const now = stamp(records);
    if (now === last || !connection.open) return;
    last = now;
    connection.send({ type: "notes", records });
  }
  const stopListening = store.onNotesChange(() => { clearTimeout(timer); timer = setTimeout(send, 300); });
  connection.on("data", async (message) => {
    if (message?.type !== "notes" || !Array.isArray(message.records)) return;
    received += await store.mergeNotes(message.records);
    const mine = stamp(await store.readAllRecords());
    last = stamp(message.records);
    if (mine !== last) send(); // they lack some of ours
    report({ state: "linked", added: received });
  });
  connection.on("close", () => { clearTimeout(timer); stopListening(); report({ state: "closed" }); });
  report({ state: "linked", added: 0 });
  send();
}

export function hostPairing({ store, report, show }) {
  const id = `mybrain-${hex(12)}`;
  const secret = hex(16);
  const peer = new Peer(id);
  let paired = null;
  let expiry;
  let stopped = false;
  const stop = () => { if (stopped) return; stopped = true; clearTimeout(expiry); paired?.close(); peer.destroy(); };
  expiry = setTimeout(() => { if (!paired) { stop(); report({ state: "expired" }); } }, EXPIRY);
  peer.on("open", () => {
    show(qrSvg(`${location.origin}${location.pathname}${PREFIX}${id}~${secret}`));
    report({ state: "waiting" });
  });
  peer.on("connection", (connection) => {
    if (paired) return connection.close();
    connection.on("data", function hello(message) {
      connection.off("data", hello);
      if (paired || message?.type !== "hello" || message.secret !== secret) return connection.close();
      paired = connection;
      clearTimeout(expiry);
      peer.disconnect(); // off the relay: nobody else can reach this id now
      connection.send({ type: "welcome" });
      live(connection, store, report);
    });
  });
  peer.on("error", () => { if (!paired) { stop(); report({ state: "error" }); } });
  return { stop };
}

export function joinPairing({ store, report }) {
  const [id, secret] = location.hash.slice(PREFIX.length).split("~");
  history.replaceState(history.state, "", location.pathname + location.search); // the secret leaves the address bar
  if (!/^mybrain-[0-9a-f]{24}$/.test(id || "") || !/^[0-9a-f]{32}$/.test(secret || "")) {
    report({ state: "error" });
    return { stop() {} };
  }
  const peer = new Peer();
  let connection;
  let linked = false;
  let stopped = false;
  const stop = () => { if (stopped) return; stopped = true; connection?.close(); peer.destroy(); };
  report({ state: "connecting" });
  peer.on("open", () => {
    connection = peer.connect(id, { reliable: true });
    connection.on("open", () => connection.send({ type: "hello", secret }));
    // Refused (wrong or expired code): the other side hangs up before welcoming us.
    connection.on("close", () => { if (!linked) { stop(); report({ state: "error" }); } });
    connection.on("data", function welcome(message) {
      if (message?.type !== "welcome") return;
      connection.off("data", welcome);
      linked = true;
      peer.disconnect();
      live(connection, store, report);
    });
  });
  peer.on("error", () => { if (!linked) { stop(); report({ state: "error" }); } });
  return { stop };
}
