// Admin side: customer inbox inside admin.html.
import { auth, db, doc, updateDoc, collection, query, orderBy, onSnapshot, onAuthStateChanged, isAdmin } from "./firebase.js";
import { el, send, watch, composer } from "./chat-core.js";
import { showToast } from "./ui.js";

const box = document.getElementById("support"), threads = box.querySelector(".cc-threads"), convo = box.querySelector(".cc-convo"), count = document.getElementById("chat-count");
const title = document.title;
let chats = [], active = null, offList, offMsgs, bar;

function markRead() {
  const c = chats.find((x) => x.id === active);
  if (c?.unreadAdmin && !document.hidden) updateDoc(doc(db, "chats", active), { unreadAdmin: 0 }).catch(() => {});
}

function renderThreads() {
  threads.replaceChildren(...chats.map((c) => {
    const b = el("button", "cc-thread" + (c.id === active ? " on" : ""));
    b.type = "button"; b.onclick = () => open(c);
    b.append(el("strong", "", c.name || c.email), el("small", "", c.email), el("span", "", (c.lastFrom === "admin" ? "You: " : "") + c.lastText));
    if (c.unreadAdmin) b.append(el("b", "cc-badge", c.unreadAdmin));
    return b;
  }));
  if (!chats.length) threads.append(el("p", "muted", "No messages yet. Customer chats appear here."));
  const n = chats.reduce((s, c) => s + (c.unreadAdmin || 0), 0);
  count.textContent = n ? `(${n} unread)` : "";
  document.title = n ? `(${n}) ${title}` : title;
}

function open(c) {
  offMsgs?.(); bar?.cancel(); active = c.id;
  const list = el("div", "cc-list");
  bar = composer((data) => send({ ...data, chatId: c.id, from: "admin", user: auth.currentUser, exists: true }));
  convo.replaceChildren(el("p", "cc-hint", `Replying to ${c.name || c.email}`), list, bar);
  offMsgs = watch(c.id, list, "admin", true);
  renderThreads(); markRead();
}

document.addEventListener("visibilitychange", markRead);
onAuthStateChanged(auth, async (user) => {
  offList?.(); offMsgs?.(); bar?.cancel(); active = null; chats = []; convo.replaceChildren();
  if (!user || !(await isAdmin(user))) return;
  offList = onSnapshot(query(collection(db, "chats"), orderBy("lastAt", "desc")), (s) => {
    chats = s.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderThreads(); markRead();
  }, () => showToast("Inbox could not load. Publish the new Firestore rules.", "error"));
});
