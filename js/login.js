// @ts-check
import { auth, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult } from "./firebase.js";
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
    let cred;
    try {
      cred = await signInWithPopup(auth, provider);
    } catch (pe) {
      // Pop-up blocked (or unavailable in this browser)? Fall back to a full-page Google redirect.
      const code = /** @type {any} */ (pe)?.code;
      if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") {
        showToast("Opening Google sign-in…", "success");
        await signInWithRedirect(auth, provider);
        return; // the page navigates to Google and comes back signed in
      }
      throw pe;
    }
    showToast("Welcome! Opening your dashboard…", "success");
    await routeAfterAuth(cred.user);
  } catch (e) {
    fail(e);
  } finally {
    busy = false;
    btn.disabled = false;
  }
});

// Returning from a Google redirect (used when pop-ups are blocked)
getRedirectResult(auth).then(async (cred) => {
  if (cred && cred.user) { showToast("Welcome! Opening your dashboard…", "success"); await routeAfterAuth(cred.user); }
}).catch(fail);

// Already signed in? Skip straight to the right dashboard.
onAuthStateChanged(auth, (user) => { if (user && !busy) routeAfterAuth(user); });

