// Shared by the customer widget and the admin inbox.
// Attachments are stored as byte chunks inside Firestore (no Storage plan needed).
import { db, doc, collection, setDoc, deleteDoc, query, orderBy, onSnapshot, serverTimestamp } from "./firebase.js";
import { writeBatch, increment, Bytes, getDoc, limitToLast } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { showToast } from "./ui.js";

const CHUNK = 750 * 1024, MAX = 8 * 1024 * 1024, IMG = /^image\/(jpeg|png|gif|webp)$/;
export const el = (tag, cls = "", text = "") => { const n = document.createElement(tag); n.className = cls; n.textContent = text; return n; };
const button = (cls, text, label, fn) => { const b = el("button", cls, text); b.type = "button"; b.title = label; b.setAttribute("aria-label", label); b.onclick = fn; return b; };

async function shrink(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
  try {
    const bmp = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = el("canvas"); c.width = bmp.width * k; c.height = bmp.height * k;
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.82));
    return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch { return file; }
}

export async function send({ chatId, from, user, exists, text, file, duration, progress }) {
  const chat = doc(db, "chats", chatId), msg = doc(collection(db, "chats", chatId, "messages"));
  const m = { from, senderId: user.uid, createdAt: serverTimestamp() };
  let preview = text;
  if (file) {
    if (!duration) file = await shrink(file);
    if (!file.size || file.size > MAX) throw new Error("Files must be 8 MB or smaller.");
    const mime = (file.type || "application/octet-stream").slice(0, 100);
    const type = duration ? "audio" : IMG.test(mime) ? "image" : "file";
    const chunks = Math.ceil(file.size / CHUNK);
    for (let i = 0; i < chunks; i++) {
      progress(`Sending ${Math.round((i / chunks) * 100)}%`);
      const bytes = new Uint8Array(await file.slice(i * CHUNK, (i + 1) * CHUNK).arrayBuffer());
      await setDoc(doc(msg, "parts", String(i)), { data: Bytes.fromUint8Array(bytes) });
    }
    Object.assign(m, { type, text: "", fileName: (file.name || "file").slice(-150), mime, size: file.size, chunks, duration: duration || 0 });
    preview = type === "audio" ? "🎤 Voice note" : type === "image" ? "📷 Photo" : "📎 " + m.fileName;
  } else Object.assign(m, { type: "text", text });

  const meta = { lastText: preview.slice(0, 120), lastAt: serverTimestamp(), lastFrom: from };
  if (from === "admin") Object.assign(meta, { unreadUser: increment(1), unreadAdmin: 0 });
  else {
    Object.assign(meta, { uid: chatId, email: user.email, name: (user.displayName || "").slice(0, 100), photoURL: (user.photoURL || "").slice(0, 1000), unreadAdmin: increment(1) });
    if (!exists) Object.assign(meta, { unreadUser: 0, createdAt: serverTimestamp() });
  }
  const batch = writeBatch(db);
  batch.set(msg, m); batch.set(chat, meta, { merge: true });
  await batch.commit();
}

async function load(ref, m) {
  const parts = [];
  for (let i = 0; i < m.chunks; i++) parts.push((await getDoc(doc(ref, "parts", String(i)))).data().data.toUint8Array());
  // Only images and audio keep their type; anything else is download-only.
  const safe = (m.type === "image" && IMG.test(m.mime)) || (m.type === "audio" && m.mime.startsWith("audio/"));
  return URL.createObjectURL(new Blob(parts, { type: safe ? m.mime : "application/octet-stream" }));
}

function bubble(ref, m, mine, canDelete) {
  const b = el("div", "cc-msg" + (mine ? " mine" : ""));
  if (m.type === "text") b.append(el("div", "cc-text", m.text));
  else {
    const label = m.type === "audio" ? `▶ Voice note (${m.duration}s)` : m.type === "image" ? "Loading photo…" : `⬇ ${m.fileName} (${Math.ceil(m.size / 1024)} KB)`;
    const open = button("cc-file", label, "Open attachment", async () => {
      open.disabled = true;
      try {
        const url = await load(ref, m);
        if (m.type === "file") { const a = el("a"); a.href = url; a.download = m.fileName; a.click(); open.disabled = false; return; }
        const media = el(m.type === "image" ? "img" : "audio", "cc-media");
        media.src = url;
        if (m.type === "audio") { media.controls = true; media.autoplay = true; }
        else { media.alt = m.fileName; media.onclick = () => { const a = el("a"); a.href = url; a.download = m.fileName; a.click(); }; }
        open.replaceWith(media);
      } catch { open.disabled = false; open.textContent = "Couldn't load. Tap to retry."; }
    });
    b.append(open);
    if (m.type === "image") open.click();
  }
  const when = m.createdAt?.toDate?.() || new Date();
  const foot = el("small", "", when.toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }));
  if (canDelete) foot.append(button("cc-del", "Delete", "Delete message", async () => {
    if (!confirm("Delete this message for everyone?")) return;
    try { for (let i = 0; i < (m.chunks || 0); i++) await deleteDoc(doc(ref, "parts", String(i))); await deleteDoc(ref); }
    catch { showToast("Could not delete the message.", "error"); }
  }));
  b.append(foot);
  return b;
}

/** Live message list; returns an unsubscribe function. */
export function watch(chatId, box, side, canDelete = false) {
  const nodes = new Map(); box.replaceChildren();
  const q = query(collection(db, "chats", chatId, "messages"), orderBy("createdAt"), limitToLast(60));
  return onSnapshot(q, (snap) => {
    snap.docChanges().forEach((c) => {
      if (c.type === "removed") { nodes.get(c.doc.id)?.remove(); nodes.delete(c.doc.id); }
      else if (c.type === "added") {
        const m = c.doc.data({ serverTimestamps: "estimate" }), n = bubble(c.doc.ref, m, m.from === side, canDelete);
        nodes.set(c.doc.id, n); box.insertBefore(n, box.children[c.newIndex] || null); box.scrollTop = box.scrollHeight;
      }
    });
  }, () => showToast("Chat could not load. Check that the new Firestore rules are published.", "error"));
}

/** Text, photo, file and voice-note bar. onSend({text|file, duration, progress}) */
export function composer(onSend) {
  const root = el("div", "cc-compose"), status = el("div", "cc-status"), input = el("textarea"), picker = el("input");
  input.rows = 1; input.maxLength = 2000; input.placeholder = "Type a message"; picker.type = "file"; picker.hidden = true;
  let rec = null, timer = 0, busy = false;
  const run = async (data) => {
    if (busy) return false;
    busy = true; root.classList.add("busy");
    try { await onSend({ ...data, progress: (t) => (status.textContent = t) }); return true; }
    catch (e) { showToast(e.code ? "Not sent. Check your connection and try again." : e.message, "error"); return false; }
    finally { busy = false; root.classList.remove("busy"); status.textContent = ""; }
  };
  const pick = (accept) => () => { picker.accept = accept; picker.click(); };
  picker.onchange = () => { const file = picker.files[0]; picker.value = ""; if (file) run({ file }); };
  const sendText = async () => { const text = input.value.trim(); if (!text || busy) return; input.value = ""; if (!(await run({ text }))) input.value = text; };
  input.onkeydown = (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendText(); } };

  const stop = (keep) => { if (!rec) return; rec.keep = keep; rec.stop(); };
  const record = async () => {
    if (rec || busy) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm"].find((t) => MediaRecorder.isTypeSupported(t));
      const r = new MediaRecorder(stream, { ...(type && { mimeType: type }), audioBitsPerSecond: 32000 }), data = [], start = Date.now();
      r.ondataavailable = (e) => data.push(e.data);
      r.onstop = () => {
        clearInterval(timer); rec = null; root.classList.remove("recording"); status.textContent = "";
        stream.getTracks().forEach((t) => t.stop());
        if (!r.keep) return;
        const mime = r.mimeType.split(";")[0] || "audio/webm";
        run({ file: new File(data, "voice." + (mime.includes("mp4") ? "m4a" : "webm"), { type: mime }), duration: Math.max(1, Math.round((Date.now() - start) / 1000)) });
      };
      rec = r; r.start(); root.classList.add("recording");
      timer = setInterval(() => { const s = Math.round((Date.now() - start) / 1000); status.textContent = `● Recording ${s}s`; if (s >= 180) stop(true); }, 500);
    } catch { showToast("Allow microphone access to record a voice note.", "error"); }
  };
  const row = el("div", "cc-row"), recRow = el("div", "cc-rec");
  row.append(button("cc-ic", "📷", "Send a photo", pick("image/*")), button("cc-ic", "📎", "Send a file", pick("")), input,
    button("cc-ic", "🎤", "Record a voice note", record), button("cc-ic cc-go", "➤", "Send message", sendText), picker);
  recRow.append(button("btn btn-ghost btn-sm", "Cancel", "Cancel recording", () => stop(false)), button("btn btn-primary btn-sm", "Send voice note", "Send voice note", () => stop(true)));
  root.append(status, row, recRow);
  root.cancel = () => stop(false);
  return root;
}
