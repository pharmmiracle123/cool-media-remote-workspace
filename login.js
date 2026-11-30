// @ts-check
import { auth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup } from "./firebase.js";
import { firebaseConfig } from "./firebase-config.js";
import { routeAfterAuth, showToast, friendlyAuthError } from "./ui.js";

const btn = /** @type {HTMLButtonElement} */ (document.getElementById("g-btn"));
const err = /** @type {HTMLElement} */ (document.getElementById("lg-error"));
let busy = false;

function fail(/** @type {unknown} */ e) {
  err.textContent = friendlyAuthError(e);
  err.hidden = false;
}

if (String(firebaseConfig.apiKey).startsWith("PASTE")) {
  fail({ message: "Setup needed: paste your Firebase config into js/firebase-config.js." });
}

btn.addEventListener("click", async () => {
  if (busy) return;
  busy = true;
  btn.disabled = true;
  err.hidden = true;
  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    const cred = await signInWithPopup(auth, provider);
    showToast("Welcome! Opening your dashboard…", "success");
    await routeAfterAuth(cred.user);
  } catch (e) {
    fail(e);
  } finally {
    busy = false;
    btn.disabled = false;
  }
});

// Already signed in? Skip straight to the right dashboard.
onAuthStateChanged(auth, (user) => { if (user && !busy) routeAfterAuth(user); });
