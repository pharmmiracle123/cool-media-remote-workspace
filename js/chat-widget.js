// Customer side: floating "Customer Care" button and chat panel.
import { auth, db, doc, updateDoc, onSnapshot, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithRedirect, isAdmin, ensureUserDoc } from "./firebase.js";
import { firebaseConfig } from "./firebase-config.js";
import { el, send, watch, composer } from "./chat-core.js";
import { showToast, friendlyAuthError } from "./ui.js";

const fab = el("button", "cc-fab", "💬 Customer Care"), panel = el("section", "cc-panel"), head = el("header", "cc-head"), body = el("div", "cc-body"), badge = el("b", "cc-badge");
const close = el("button", "cc-ic", "✕");
fab.type = close.type = "button"; close.setAttribute("aria-label", "Close chat");
panel.hidden = badge.hidden = true; panel.setAttribute("aria-label", "Customer Care chat");
head.append(el("strong", "", "Customer Care"), close); fab.append(badge); panel.append(head, body);
document.body.append(fab, panel);

let user = null, admin = false, exists = null, unread = 0, offChat, offMsgs, bar;

function markRead() {
  if (!panel.hidden && unread && !document.hidden) updateDoc(doc(db, "chats", user.uid), { unreadUser: 0 }).catch(() => {});
}
function stopMessages() { offMsgs?.(); offMsgs = null; bar?.cancel(); }

async function signIn() {
  const provider = new GoogleAuthProvider();
  try { await ensureUserDoc((await signInWithPopup(auth, provider)).user); }
  catch (e) {
    if (e.code === "auth/popup-blocked" && firebaseConfig.authDomain === location.hostname) return signInWithRedirect(auth, provider);
    showToast(friendlyAuthError(e), "error");
  }
}

function render() {
  stopMessages(); body.replaceChildren();
  if (panel.hidden) return;
  if (!user || admin) {
    const box = el("div", "cc-gate");
    const action = el(admin ? "a" : "button", "btn btn-primary", admin ? "Open admin inbox" : "Continue with Google");
    if (admin) action.href = "admin.html#support"; else { action.type = "button"; action.onclick = signIn; }
    box.append(el("p", "", admin ? "You’re signed in as admin. Reply to customers from your inbox." : "Sign in to chat with Customer Care and see our replies."), action);
    return body.append(box);
  }
  const list = el("div", "cc-list");
  bar = composer((data) => {
    if (exists === null) throw new Error("Still connecting. Try again in a moment.");
    return send({ ...data, chatId: user.uid, from: "user", user, exists });
  });
  body.append(el("p", "cc-hint", "Send a message, photo, file or voice note. We reply here."), list, bar);
  offMsgs = watch(user.uid, list, "user");
  markRead();
}

const toggle = (open) => { panel.hidden = !open; render(); };
fab.onclick = () => toggle(panel.hidden);
close.onclick = () => toggle(false);
window.openCareChat = () => toggle(true);
document.addEventListener("visibilitychange", () => user && markRead());

onAuthStateChanged(auth, async (u) => {
  offChat?.(); user = u; exists = null; unread = 0; badge.hidden = true;
  admin = u ? await isAdmin(u) : false;
  if (u && !admin) offChat = onSnapshot(doc(db, "chats", u.uid), (s) => {
    exists = s.exists(); unread = s.data()?.unreadUser || 0;
    badge.textContent = unread; badge.hidden = !unread || !panel.hidden;
    markRead();
  }, () => {});
  render();
});
