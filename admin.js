/**
 * Admin dashboard – edit stats, view users
 */

import {
  auth,
  onAuthStateChanged,
  signOut,
  addDoc,
  deleteDoc,
  isAdmin,
  collection,
  getDocs,
  query,
  orderBy,
  doc,
  updateDoc,
  onSnapshot,
  setDoc,
  getDoc,
  db,
  serverTimestamp
} from "./firebase.js";
import { METRICS, MAX_VALUE, fmtVin, pct, normalize, PRICE_FIELDS, MAX_PRICE, normalizePrices, fmtUsd } from "./portal.js";
import { showToast } from "./ui.js";

function showGate(state) {
  document.getElementById("admin-loading")?.classList.toggle("is-hidden", state !== "loading");
  document.getElementById("admin-denied")?.classList.toggle("is-hidden", state !== "denied");
  document.getElementById("admin-app")?.classList.toggle("is-hidden", state !== "ready");
}

function renderUsers() {
  renderPrices();
  const tbody = document.getElementById("users-tbody");
  const countEl = document.getElementById("users-count");
  if (!tbody) return;
  const term = (document.getElementById("user-search")?.value || "").trim().toLowerCase();
  const list = usersCache.filter(
    (u) => !term || (u.email || "").toLowerCase().includes(term) || (u.displayName || "").toLowerCase().includes(term)
  );
  if (countEl) countEl.textContent = `(${list.length}${term ? " of " + usersCache.length : ""})`;
  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="6" class="muted">${usersCache.length ? "No users match your search." : "No registered users yet."}</td></tr>`;
    return;
  }
  tbody.innerHTML = list
    .map((u) => {
      const name = u.displayName || "—";
      const email = u.email || "—";
      const role = u.role || "user";
      const m = normalize(u.metrics);
      return `<tr data-uid="${u.id}">
        <td><div class="user-cell"><span class="user-avatar-sm">${escapeHtml((name[0] !== "—" ? name[0] : email[0]) || "U").toUpperCase()}</span>
          <div><strong>${escapeHtml(email)}</strong><span class="muted small">${escapeHtml(name)} · <span class="role-badge role-${role}">${role}</span></span></div></div></td>
        ${METRICS.map(
          (x) => `<td><label class="vin-cell"><span>vin</span><input class="vin-input" type="number" inputmode="numeric" min="0" max="${MAX_VALUE}" step="1"
            data-key="${x.key}" data-orig="${m[x.key]}" value="${m[x.key]}" aria-label="${x.label} for ${escapeHtml(email)}" /></label></td>`
        ).join("")}
        <td class="actions-cell">
          <button type="button" class="btn btn-sm btn-primary btn-save-row" disabled>Save</button>
          <button type="button" class="btn btn-sm btn-outline btn-edit-metrics">Note</button>
          ${role !== "admin" ? `<button type="button" class="btn btn-sm btn-outline btn-make-admin">Make admin</button>` : ""}
        </td></tr>`;
    })
    .join("");
}

function bindUsersTable() {
  const tbody = document.getElementById("users-tbody");
  if (!tbody || tbody.dataset.bound) return;
  tbody.dataset.bound = "1";

  tbody.addEventListener("input", (e) => {
    const input = /** @type {HTMLInputElement} */ (e.target);
    if (!input.classList.contains("vin-input")) return;
    const row = input.closest("tr");
    const dirty = [...row.querySelectorAll(".vin-input")].some((i) => String(Math.round(Number(i.value) || 0)) !== i.dataset.orig);
    row.classList.toggle("is-dirty", dirty);
    row.querySelector(".btn-save-row").disabled = !dirty;
  });

  tbody.addEventListener("click", async (e) => {
    const btn = /** @type {HTMLElement} */ (e.target).closest("button");
    if (!btn) return;
    const row = btn.closest("tr");
    const uid = row?.dataset.uid;
    const u = usersCache.find((x) => x.id === uid);
    if (!u) return;

    if (btn.classList.contains("btn-edit-metrics")) return openMetricsEditor(uid);

    if (btn.classList.contains("btn-make-admin")) {
      if (!confirm(`Grant admin role to ${u.email}?`)) return;
      try {
        await updateDoc(doc(db, "users", uid), { role: "admin" });
        u.role = "admin";
        showToast("Admin role granted", "success");
        renderUsers();
      } catch (err) {
        showToast(err.message || "Failed to update role", "error");
      }
      return;
    }

    if (btn.classList.contains("btn-save-row")) {
      btn.disabled = true;
      try {
        const metrics = normalize(Object.fromEntries([...row.querySelectorAll(".vin-input")].map((i) => [i.dataset.key, i.value])));
        await updateDoc(doc(db, "users", uid), {
          metrics, metricsUpdatedAt: serverTimestamp(), metricsUpdatedBy: auth.currentUser.uid
        });
        u.metrics = metrics;
        showToast(`Saved for ${u.email}`, "success");
        renderUsers();
      } catch (err) {
        console.error(err);
        showToast(err.message || "Could not save", "error");
        btn.disabled = false;
      }
    }
  });

  document.getElementById("user-search")?.addEventListener("input", renderUsers);
  document.getElementById("btn-refresh")?.addEventListener("click", () => loadUsers());
}

async function loadUsers() {
  const tbody = document.getElementById("users-tbody");
  if (!tbody) return;
  tbody.innerHTML = `<tr><td colspan="6" class="muted">Loading users…</td></tr>`;
  try {
    const snap = await getDocs(query(collection(db, "users"), orderBy("createdAt", "desc")));
    usersCache = [];
    snap.forEach((d) => usersCache.push({ id: d.id, ...d.data() }));
    bindUsersTable();
    renderUsers();
  } catch (e) {
    console.error(e);
    tbody.innerHTML = `<tr><td colspan="6" class="error-text">Could not load users. Check Firestore rules and indexes.</td></tr>`;
  }
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const openPrices = new Set();
/** @type {any[]} */
let requestsCache = [];
/** @type {any[]} */
let usersCache = [];

function main() {
  showGate("loading");
  const deny = (m) => { showGate("denied"); document.getElementById("denied-message").textContent = m; };
  onAuthStateChanged(auth, async (user) => {
    if (!user) return deny("Sign in with your admin Google account.");
    if (!(await isAdmin(user))) return deny("This Google account does not have admin access.");
    showGate("ready");
    loadUsers();
    loadRequests();
    loadTestimonials();
  });
  document.getElementById("btn-admin-signin")?.addEventListener("click", () => (location.href = "login.html"));
  document.getElementById("btn-admin-signout")?.addEventListener("click", async () => { await signOut(auth); location.href = "login.html"; });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", main);
} else {
  main();
}


/** Modal where an admin edits one user's metrics (growth rate, integrity, ...) */
function openMetricsEditor(uid) {
  const u = usersCache.find((x) => x.id === uid);
  if (!u) return;
  const m = normalize(u.metrics);
  const ov = document.createElement("div");
  ov.className = "pm-overlay";
  ov.innerHTML = `<form class="pm-panel" role="dialog" aria-modal="true">
    <h2>Edit metrics</h2><p>${escapeHtml(u.displayName || "Member")} · ${escapeHtml(u.email || "")}</p>
    ${METRICS.map((x) => `<div class="pm-row"><label for="pm-${x.key}"><span>${x.label}</span><span data-out="${x.key}">${fmtVin(m[x.key])}</span></label>
      <input id="pm-${x.key}" type="number" inputmode="numeric" min="0" max="${MAX_VALUE}" step="1" value="${m[x.key]}" required />
      <div class="pt-bar sm"><span data-bar="${x.key}" style="width:${pct(m[x.key])}%"></span></div></div>`).join("")}
    <div class="pm-row"><label for="pm-note"><span>Feedback shown to the user</span><span id="pm-count">0/280</span></label>
      <textarea id="pm-note" rows="3" maxlength="280" placeholder="Optional note…">${escapeHtml(u.metricsNote || "")}</textarea></div>
    <div class="pm-actions"><button type="button" class="btn btn-outline btn-sm" data-cancel>Cancel</button>
      <button type="submit" class="btn btn-primary btn-sm">Save metrics</button></div></form>`;
  document.body.appendChild(ov);
  const form = ov.querySelector("form");
  const close = () => ov.remove();
  const count = () => (ov.querySelector("#pm-count").textContent = `${ov.querySelector("#pm-note").value.length}/280`);
  count();
  ov.addEventListener("click", (e) => { if (e.target === ov) close(); });
  ov.querySelector("[data-cancel]").addEventListener("click", close);
  form.addEventListener("input", () => {
    const v = normalize(Object.fromEntries(METRICS.map((x) => [x.key, ov.querySelector(`#pm-${x.key}`).value])));
    METRICS.forEach((x) => {
      ov.querySelector(`[data-out="${x.key}"]`).textContent = fmtVin(v[x.key]);
      ov.querySelector(`[data-bar="${x.key}"]`).style.width = pct(v[x.key]) + "%";
    });
    count();
  });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = form.querySelector('[type="submit"]');
    btn.disabled = true;
    try {
      const metrics = normalize(Object.fromEntries(METRICS.map((x) => [x.key, ov.querySelector(`#pm-${x.key}`).value])));
      const metricsNote = ov.querySelector("#pm-note").value.trim();
      await updateDoc(doc(db, "users", uid), {
        metrics, metricsNote, metricsUpdatedAt: serverTimestamp(), metricsUpdatedBy: auth.currentUser.uid
      });
      Object.assign(u, { metrics, metricsNote });
      renderUsers();
      showToast("Metrics saved — the user's dashboard updates live", "success");
      close();
    } catch (err) {
      console.error(err);
      showToast(err.message || "Could not save metrics", "error");
      btn.disabled = false;
    }
  });
}


/** One collapsible section per user for editing personal prices */
function renderPrices() {
  const box = document.getElementById("prices-list");
  const countEl = document.getElementById("prices-count");
  if (!box) return;
  const term = (document.getElementById("user-search")?.value || "").trim().toLowerCase();
  const list = usersCache.filter(
    (u) => !term || (u.email || "").toLowerCase().includes(term) || (u.displayName || "").toLowerCase().includes(term)
  );
  if (countEl) countEl.textContent = `(${list.length})`;
  if (!list.length) {
    box.innerHTML = `<p class="muted">${usersCache.length ? "No users match your search." : "No registered users yet. Sections appear as people sign up."}</p>`;
    return;
  }
  box.innerHTML = list.map((u) => {
    const pr = normalizePrices(u.prices);
    const email = u.email || "—";
    const name = u.displayName || "—";
    return `<details class="pr-card" data-uid="${u.id}" ${openPrices.has(u.id) ? "open" : ""}>
      <summary><span class="user-avatar-sm">${escapeHtml((name[0] !== "—" ? name[0] : email[0]) || "U").toUpperCase()}</span>
        <span class="pr-who"><strong>${escapeHtml(name)}</strong><span class="muted small">${escapeHtml(email)}</span></span>
        <span class="pr-total">${fmtUsd(pr.completedPayments)}</span></summary>
      <div class="pr-body">${PRICE_FIELDS.map((f) => `<div><label>${f.label}</label>
        <input class="pr-input" type="number" inputmode="numeric" min="0" max="${MAX_PRICE}" step="1" data-key="${f.key}" data-orig="${pr[f.key]}" value="${pr[f.key]}" /></div>`).join("")}
        <div class="pr-actions"><button type="button" class="btn btn-sm btn-primary pr-save" disabled>Save prices</button>
          <button type="button" class="btn btn-sm btn-outline pr-zero">Reset to $0</button></div></div></details>`;
  }).join("");
  if (box.dataset.bound) return;
  box.dataset.bound = "1";
  box.addEventListener("toggle", (e) => {
    const d = /** @type {HTMLDetailsElement} */ (e.target);
    if (d.dataset?.uid) d.open ? openPrices.add(d.dataset.uid) : openPrices.delete(d.dataset.uid);
  }, true);
  box.addEventListener("input", (e) => {
    if (!/** @type {HTMLElement} */ (e.target).classList.contains("pr-input")) return;
    const card = /** @type {HTMLElement} */ (e.target).closest(".pr-card");
    const dirty = [...card.querySelectorAll(".pr-input")].some((i) => String(Math.round(Number(i.value) || 0)) !== i.dataset.orig);
    card.querySelector(".pr-save").disabled = !dirty;
  });
  box.addEventListener("click", async (e) => {
    const btn = /** @type {HTMLElement} */ (e.target).closest("button");
    if (!btn) return;
    const card = btn.closest(".pr-card");
    const u = usersCache.find((x) => x.id === card?.dataset.uid);
    if (!u) return;
    const inputs = [...card.querySelectorAll(".pr-input")];
    if (btn.classList.contains("pr-zero")) {
      if (!confirm(`Reset all prices to $0 for ${u.email}?`)) return;
      inputs.forEach((i) => { i.value = 0; });
    } else if (!btn.classList.contains("pr-save")) return;
    btn.disabled = true;
    try {
      const prices = normalizePrices(Object.fromEntries(inputs.map((i) => [i.dataset.key, i.value])));
      await updateDoc(doc(db, "users", u.id), { prices, pricesUpdatedAt: serverTimestamp(), pricesUpdatedBy: auth.currentUser.uid });
      u.prices = prices;
      showToast(`Prices saved for ${u.email}`, "success");
      renderPrices();
    } catch (err) {
      console.error(err);
      showToast(err.message || "Could not save prices", "error");
      btn.disabled = false;
    }
  });
}


/* ---------- Membership requests ---------- */
/** @type {null|(() => void)} */
let reqUnsub = null;
function loadRequests() {
  const box = document.getElementById("requests-list");
  if (!box) return;
  reqUnsub?.();
  reqUnsub = onSnapshot(
    query(collection(db, "membershipRequests"), orderBy("requestedAt", "desc")),
    (snap) => {
      requestsCache = [];
      snap.forEach((d) => requestsCache.push({ id: d.id, ...d.data() }));
      bindRequests();
      renderRequests();
    },
    (e) => {
      console.error(e);
      box.innerHTML = `<p class="error-text">Could not load requests (${escapeHtml(e.code || e.message)}). Publish the latest firestore.rules.</p>`;
    }
  );
}

function renderRequests() {
  const box = document.getElementById("requests-list");
  const countEl = document.getElementById("requests-count");
  const list = requestsCache.filter((r) => r.status !== "approved");
  const pending = list.filter((r) => r.status === "pending").length;
  if (countEl) countEl.textContent = pending ? `(${pending} pending)` : "";
  if (!list.length) {
    box.innerHTML = `<p class="muted">No pending requests. A person appears here the moment they tap “Approve my membership” on their dashboard.</p>`;
    return;
  }
  box.innerHTML = list.map((r) => {
    const name = r.displayName || "—";
    const email = r.email || "—";
    const declined = r.status === "declined";
    return `<div class="req-row" data-uid="${r.id}">
      <span class="user-avatar-sm">${escapeHtml((name[0] !== "—" ? name[0] : email[0]) || "U").toUpperCase()}</span>
      <span class="pr-who"><strong>${escapeHtml(email)}</strong>
        <span class="muted small">${escapeHtml(name)} · ${declined ? "Declined" : "Requested"} ${r.requestedAt?.toDate ? r.requestedAt.toDate().toLocaleDateString() : ""}</span></span>
      <button type="button" class="btn btn-sm btn-primary req-approve">Approve</button>
      ${declined ? "" : `<button type="button" class="btn btn-sm btn-outline req-decline">Decline</button>`}
    </div>`;
  }).join("");
}

function bindRequests() {
  const box = document.getElementById("requests-list");
  if (!box || box.dataset.bound) return;
  box.dataset.bound = "1";
  box.addEventListener("click", async (e) => {
    const btn = /** @type {HTMLElement} */ (e.target).closest("button");
    const row = btn?.closest(".req-row");
    const r = requestsCache.find((x) => x.id === row?.dataset.uid);
    if (!btn || !r) return;
    btn.disabled = true;
    try {
      const decision = btn.classList.contains("req-approve") ? "approved" : "declined";
      if (decision === "approved") {
        const ref = doc(db, "users", r.id);
        if (!(await getDoc(ref)).exists()) {
          await setDoc(ref, {
            uid: r.id,
            email: r.email || "",
            displayName: r.displayName || "",
            photoURL: "",
            role: "user",
            metrics: { growthRate: 0, integrity: 0, discipline: 0, promotionPotential: 0 },
            prices: { completedPayments: 0, completedProjects: 0, enrollmentInvestment: 0, profileSetup: 0, projectPayCopywriting: 0, projectPayTranslation: 0, projectPayNext: 0, returnToDate: 0 },
            createdAt: serverTimestamp(),
            lastLogin: serverTimestamp()
          });
        }
      }
      await updateDoc(doc(db, "membershipRequests", r.id), { status: decision, decidedAt: serverTimestamp(), decidedBy: auth.currentUser.uid });
      r.status = decision;
      showToast(decision === "approved" ? `${r.email} approved and added` : `${r.email} declined`, "success");
      renderRequests();
      if (decision === "approved") loadUsers();
    } catch (err) {
      console.error(err);
      showToast(err.message || "Could not update request", "error");
      btn.disabled = false;
    }
  });
}


/* ---------- Testimonials manager ---------- */
let tmCache = [];
let tmEditing = null;
let tmBound = false;

function loadTestimonials() {
  onSnapshot(query(collection(db, "testimonials"), orderBy("createdAt", "desc")), (snap) => {
    tmCache = [];
    snap.forEach((d) => tmCache.push({ id: d.id, ...d.data() }));
    renderTestimonials();
  }, (e) => console.error(e));
  if (tmBound) return;
  tmBound = true;
  const form = document.getElementById("tm-form");
  const reset = () => { tmEditing = null; form.reset(); document.getElementById("tm-submit").textContent = "Add testimonial"; document.getElementById("tm-cancel").hidden = true; };
  document.getElementById("tm-cancel").addEventListener("click", reset);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("tm-name").value.trim();
    const role = document.getElementById("tm-role").value.trim();
    const text = document.getElementById("tm-text").value.trim();
    if (!name || !text) return showToast("Name and testimonial text are required", "error");
    try {
      if (tmEditing) await updateDoc(doc(db, "testimonials", tmEditing), { name, role, text, updatedAt: serverTimestamp() });
      else await addDoc(collection(db, "testimonials"), { name, role, text, createdAt: serverTimestamp() });
      showToast("Testimonial saved", "success");
      reset();
    } catch (err) {
      console.error(err);
      showToast(err.message || "Could not save testimonial", "error");
    }
  });
  document.getElementById("tm-list").addEventListener("click", async (e) => {
    const btn = e.target.closest("button");
    const t = tmCache.find((x) => x.id === btn?.dataset.id);
    if (!btn || !t) return;
    if (btn.dataset.act === "edit") {
      tmEditing = t.id;
      document.getElementById("tm-name").value = t.name || "";
      document.getElementById("tm-role").value = t.role || "";
      document.getElementById("tm-text").value = t.text || "";
      document.getElementById("tm-submit").textContent = "Update testimonial";
      document.getElementById("tm-cancel").hidden = false;
      form.scrollIntoView({ behavior: "smooth", block: "center" });
    } else if (btn.dataset.act === "del" && confirm(`Delete the testimonial from ${t.name}?`)) {
      try { await deleteDoc(doc(db, "testimonials", t.id)); showToast("Deleted", "success"); } catch (err) { showToast(err.message || "Could not delete", "error"); }
    }
  });
}

function renderTestimonials() {
  const box = document.getElementById("tm-list");
  const c = document.getElementById("tm-count");
  if (c) c.textContent = tmCache.length ? `(${tmCache.length})` : "";
  box.innerHTML = tmCache.length ? tmCache.map((t) => `<div class="req-row"><span class="pr-who"><strong>${escapeHtml(t.name)}${t.role ? " · " + escapeHtml(t.role) : ""}</strong><span class="muted small">${escapeHtml(t.text)}</span></span>
    <button type="button" class="btn btn-sm btn-outline" data-act="edit" data-id="${t.id}">Edit</button>
    <button type="button" class="btn btn-sm btn-outline" data-act="del" data-id="${t.id}">Delete</button></div>`).join("")
    : `<p class="muted">No testimonials yet. Add real feedback from members and it appears on the home page.</p>`;
}
