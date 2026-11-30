// @ts-check
import { auth, onAuthStateChanged, signOut, db, doc, onSnapshot, setDoc, updateDoc, serverTimestamp, ensureUserDoc, isAdmin } from "./firebase.js";
import { normalizePrices, fmtUsd, METRICS, fmtVin, pct, rating, normalize, overall, escapeHtml, initTheme, formatDate } from "./portal.js";
import { showToast } from "./ui.js";

const $ = (/** @type {string} */ id) => /** @type {any} */ (document.getElementById(id));
const CIRC = 2 * Math.PI * 52;
/** @type {null|(() => void)} */
let unsub = null;

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

function countUp(/** @type {HTMLElement} */ el, /** @type {number} */ to, /** @type {(n:number)=>string} */ fmt) {
  const start = performance.now();
  const step = (/** @type {number} */ now) => {
    const t = Math.min(1, (now - start) / 700);
    el.textContent = fmt(to * (1 - Math.pow(1 - t, 3)));
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** @param {import("./portal.js").UserDoc} data */
function render(data) {
  const m = normalize(data.metrics);
  const published = !!data.metricsUpdatedAt || METRICS.some((x) => m[x.key] > 0);
  const total = overall(m);

  $("greet").textContent = greeting();
  $("uname").textContent = data.displayName || data.email?.split("@")[0] || "Member";
  $("umeta").textContent = data.email || "";
  $("mc-name").textContent = data.displayName || data.email || "Member";
  $("mc-id").textContent = "CM • " + String(data.uid || "").slice(0, 4).toUpperCase() + " • " + String(data.uid || "").slice(4, 8).toUpperCase() + " • MEMBER";
  $("mc-since").textContent = "Member since " + (data.createdAt?.toDate ? data.createdAt.toDate().getFullYear() : new Date().getFullYear());
  $("empty").hidden = published;

  const arc = $("ring-arc");
  arc.style.strokeDashoffset = String(CIRC);
  requestAnimationFrame(() => (arc.style.strokeDashoffset = String(CIRC * (1 - total / 100))));
  countUp($("ring-num"), total, (n) => `${Math.round(n)}%`);
  $("ring-label").textContent = published ? rating((total / 100) * 250).label : "Awaiting review";

  $("metrics").innerHTML = METRICS.map((x) => {
    const r = rating(m[x.key]);
    return `<article class="pt-card pt-metric">
      <div class="pt-metric-top"><span class="pt-icon" aria-hidden="true">${x.icon}</span>
        <span class="pt-badge tone-${r.tone}">${r.label}</span></div>
      <h3>${x.label}</h3>
      <p class="pt-value" data-to="${m[x.key]}">${fmtVin(0)}</p>
      <div class="pt-bar" role="progressbar" aria-label="${x.label}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct(m[x.key]))}">
        <span style="width:0" data-w="${pct(m[x.key])}"></span></div>
      <p class="pt-hint">${x.hint}</p></article>`;
  }).join("");
  requestAnimationFrame(() => {
    document.querySelectorAll(".pt-bar span").forEach((s) => (/** @type {HTMLElement} */ (s).style.width = /** @type {HTMLElement} */ (s).dataset.w + "%"));
    document.querySelectorAll(".pt-value").forEach((v) =>
      countUp(/** @type {HTMLElement} */ (v), Number(/** @type {HTMLElement} */ (v).dataset.to), (n) => fmtVin(n)));
  });

  const pr = normalizePrices(data.prices);
  const set = (/** @type {string} */ id, /** @type {string} */ v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  set("stat-payments", fmtUsd(pr.completedPayments));
  set("stat-projects", String(pr.completedProjects));
  set("stat-enrollment", fmtUsd(pr.enrollmentInvestment));
  set("stat-profile", fmtUsd(pr.profileSetup));
  set("inv-enrollment", fmtUsd(pr.enrollmentInvestment));
  set("inv-profile", fmtUsd(pr.profileSetup));
  set("inv-combined", fmtUsd(pr.enrollmentInvestment + pr.profileSetup));
  set("inv-return", fmtUsd(pr.returnToDate) + (pr.returnToDate ? "+" : ""));
  set("pay-copy", "Part of " + fmtUsd(pr.projectPayCopywriting));
  set("pay-trans", "Part of " + fmtUsd(pr.projectPayTranslation));
  set("pay-next", "Part of " + fmtUsd(pr.projectPayNext));
  // Status badges follow the numbers: $0 = Pending
  [[pr.projectPayCopywriting, "Completed", "badge-done"], [pr.projectPayTranslation, "Completed", "badge-done"], [pr.projectPayNext, "In Progress", "badge-live"]]
    .forEach(([amt, label, cls], i) => {
      const card = document.querySelectorAll("#track .tr-proj")[i];
      if (!card) return;
      const on = Number(amt) > 0;
      const badge = card.querySelector(".tr-badge"), st = card.querySelector(".tr-status");
      badge.className = "tr-badge " + (on ? cls : "");
      badge.textContent = on ? String(label) : "Pending";
      st.classList.toggle("is-done", on && cls === "badge-done");
      st.textContent = on ? String(label) : "Pending";
    });

  const note = (data.metricsNote || "").trim();
  $("notecard").hidden = !note;
  $("note").textContent = note;
  $("updated").textContent = data.metricsUpdatedAt ? `Last updated ${formatDate(data.metricsUpdatedAt)}` : "";
}

/** Membership state: does the profile exist? what happened to the request? */
let hasProfile = false;
let profileError = "";
/** @type {null|{status:string}} */
let request = null;
/** @type {null|(() => void)} */
let unsubReq = null;

function renderMember(/** @type {import("firebase/auth").User} */ user) {
  const app = $("app");
  app.classList.toggle("no-profile", !hasProfile);
  $("member").hidden = hasProfile;
  if (hasProfile) return;
  const st = request?.status;
  const btn = $("btn-approve");
  $("member-email").textContent = user.email || "";
  $("member-debug").textContent = profileError;
  if (st === "pending") {
    $("member-title").textContent = "Request sent";
    $("member-text").textContent = "Your admin has been notified. This page opens automatically as soon as you are approved.";
    btn.hidden = true;
  } else if (st === "declined") {
    $("member-title").textContent = "Request not approved";
    $("member-text").textContent = "Your admin did not approve this request. You can send it again.";
    btn.hidden = false;
    btn.textContent = "Request again";
  } else {
    $("member-title").textContent = "Activate your membership";
    $("member-text").textContent = "Your profile is not active yet. Tap the button below and your admin will approve it, then your personal dashboard opens here automatically.";
    btn.hidden = false;
    btn.textContent = "Approve my membership";
  }
}

function start(/** @type {import("firebase/auth").User} */ user) {
  unsub?.();
  unreq();
  unsubReq = onSnapshot(doc(db, "membershipRequests", user.uid), (snap) => {
    request = snap.exists() ? /** @type {any} */ (snap.data()) : null;
    renderMember(user);
  }, () => {});
  unsub = onSnapshot(
    doc(db, "users", user.uid),
    (snap) => {
      $("skeleton").hidden = true;
      $("app").hidden = false;
      hasProfile = snap.exists();
      renderMember(user);
      if (hasProfile) render(/** @type {any} */ (snap.data()));
    },
    () => {
      $("skeleton").hidden = true;
      showToast("Could not load your dashboard. Check your connection.", "error");
    }
  );
  $("btn-approve").onclick = async () => {
    const btn = $("btn-approve");
    btn.disabled = true;
    try {
      const ref = doc(db, "membershipRequests", user.uid);
      if (request) await updateDoc(ref, { status: "pending", requestedAt: serverTimestamp() });
      else await setDoc(ref, { uid: user.uid, email: user.email || "", displayName: user.displayName || "", status: "pending", requestedAt: serverTimestamp() });
      showToast("Request sent to your admin", "success");
    } catch (e) {
      console.error(e);
      profileError = "Request failed: " + (/** @type {any} */ (e)?.code || /** @type {any} */ (e)?.message || "unknown error");
      $("member-debug").textContent = profileError;
      showToast("Could not send the request. Please try again.", "error");
    } finally {
      btn.disabled = false;
    }
  };
}

function unreq() { unsubReq?.(); unsubReq = null; }

$("signOutBtn").addEventListener("click", async () => {
  unsub?.();
  unreq();
  await signOut(auth);
  location.replace("login.html");
});

onAuthStateChanged(auth, async (user) => {
  if (!user) return location.replace("login.html");
  try { await ensureUserDoc(user); profileError = ""; } catch (e) { console.warn(e); profileError = "Profile setup: " + (/** @type {any} */ (e)?.code || /** @type {any} */ (e)?.message || "unknown error"); }
  if (await isAdmin(user)) $("adminLink").classList.remove("is-hidden");
  start(user);
});
