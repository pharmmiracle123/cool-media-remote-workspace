// @ts-check
// Public pages: swap "Log in / Join" for "Dashboard / Sign out" once signed in.
import { auth, onAuthStateChanged, signOut, isAdmin } from "./firebase.js";

onAuthStateChanged(auth, async (user) => {
  if (!user) return;
  const box = document.querySelector(".nav-links");
  const login = /** @type {HTMLAnchorElement|null} */ (box?.querySelector('a[href="login.html"]'));
  const join = /** @type {HTMLAnchorElement|null} */ (box?.querySelector('a[href="signup.html"]'));
  const admin = await isAdmin(user);
  if (login) { login.textContent = admin ? "Admin" : "Dashboard"; login.href = admin ? "admin.html" : "dashboard.html"; }
  if (join) {
    join.textContent = "Sign out";
    join.href = "#";
    join.addEventListener("click", async (e) => { e.preventDefault(); await signOut(auth); location.reload(); }, { once: true });
  }
});
