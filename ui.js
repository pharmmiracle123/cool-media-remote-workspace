// @ts-check
import { ensureUserDoc, isAdmin } from "./firebase.js";

/** @param {string} msg @param {"info"|"success"|"error"} [type] */
export function showToast(msg, type = "info") {
  let el = document.getElementById("app-toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "app-toast";
    el.className = "app-toast";
    document.body.appendChild(el);
  }
  el.textContent = msg;
  el.dataset.type = type;
  el.classList.add("is-visible");
  clearTimeout(/** @type {any} */ (el)._t);
  /** @type {any} */ (el)._t = setTimeout(() => el.classList.remove("is-visible"), 3400);
}

/** @param {any} err */
export function friendlyAuthError(err) {
  const map = {
    "auth/popup-closed-by-user": "Sign-in was cancelled. Please try again.",
    "auth/popup-blocked": "Your browser blocked the Google pop-up. Allow pop-ups for this site and try again.",
    "auth/cancelled-popup-request": "Another sign-in window is already open.",
    "auth/network-request-failed": "Network problem. Check your connection and try again.",
    "auth/unauthorized-domain": "This domain is not authorized in Firebase (Authentication → Settings → Authorized domains).",
    "auth/operation-not-allowed": "Google sign-in is not enabled in Firebase yet (Authentication → Sign-in method)."
  };
  return /** @type {any} */ (map)[err?.code] || err?.message || "Something went wrong. Please try again.";
}

/** Admins go to admin.html, everyone else to their own dashboard. */
export async function routeAfterAuth(user) {
  if (!user) return;
  try { await ensureUserDoc(user); } catch (e) { console.warn("Profile not created yet", e); }
  const target = (await isAdmin(user)) ? "admin.html" : "dashboard.html";
  if (location.pathname.split("/").pop() !== target) location.href = target;
}
