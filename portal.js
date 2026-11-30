// @ts-check
/**
 * Shared types + helpers for the member portal (login, dashboard, admin editor).
 * @typedef {"growthRate"|"integrity"|"discipline"|"promotionPotential"} MetricKey
 * @typedef {Record<MetricKey, number>} Metrics
 * @typedef {{uid:string,email:string,displayName:string,role:"user"|"admin",
 *   metrics?:Partial<Metrics>,metricsNote?:string,metricsUpdatedAt?:any}} UserDoc
 */

/** @type {{key:MetricKey,label:string,icon:string,hint:string}[]} */
export const METRICS = [
  { key: "growthRate", label: "Growth rate", icon: "↗", hint: "Pace of measurable improvement" },
  { key: "integrity", label: "Integrity", icon: "◆", hint: "Honesty and consistency of conduct" },
  { key: "discipline", label: "Discipline", icon: "▣", hint: "Reliability and follow-through" },
  { key: "promotionPotential", label: "Promotion potential", icon: "▲", hint: "Readiness for the next level" }
];

/** Value that fills a bar to 100% on the dashboard */
export const SCALE_MAX = 250;
/** Highest value an admin may assign */
export const MAX_VALUE = 1000;
const THEME_KEY = "cmw-theme";

/** @param {unknown} n */
export const fmtVin = (n) => `vin${Math.round(Number(n) || 0)}`;
/** @param {unknown} n */
export const pct = (n) => Math.max(0, Math.min(100, ((Number(n) || 0) / SCALE_MAX) * 100));

/** @param {unknown} n */
export function rating(n) {
  const p = pct(n);
  if (p >= 80) return { label: "Outstanding", tone: "top" };
  if (p >= 55) return { label: "Strong", tone: "good" };
  if (p >= 30) return { label: "Developing", tone: "mid" };
  return { label: "Early stage", tone: "low" };
}

/** Clamp every metric to a whole number between 0 and MAX_VALUE.
 * @param {any} raw @returns {Metrics} */
export function normalize(raw) {
  const out = /** @type {Metrics} */ ({});
  for (const m of METRICS) {
    const v = Math.round(Number(raw?.[m.key]));
    out[m.key] = Number.isFinite(v) ? Math.max(0, Math.min(MAX_VALUE, v)) : 0;
  }
  return out;
}

/** Average fill % across all metrics @param {Partial<Metrics>|undefined} m */
export function overall(m) {
  const n = normalize(m);
  return METRICS.reduce((s, x) => s + pct(n[x.key]), 0) / METRICS.length;
}

/** @param {unknown} s */
export function escapeHtml(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** @param {any} ts */
export function formatDate(ts) {
  const d = ts?.toDate ? ts.toDate() : null;
  return d ? d.toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "—";
}

export function initTheme() {
  const stored = localStorage.getItem(THEME_KEY);
  const theme = stored === "light" || stored === "dark" ? stored
    : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  const apply = (/** @type {string} */ t) => {
    document.documentElement.setAttribute("data-theme", t);
    localStorage.setItem(THEME_KEY, t);
  };
  apply(theme);
  document.getElementById("themeToggle")?.addEventListener("click", () =>
    apply(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark"));
}

/** Per-user money figures shown in "My track record" (all start at 0).
 * @typedef {"completedPayments"|"completedProjects"|"enrollmentInvestment"|"profileSetup"|"projectPayCopywriting"|"projectPayTranslation"|"projectPayNext"|"returnToDate"} PriceKey
 * @typedef {Record<PriceKey, number>} Prices */
/** @type {{key:PriceKey,label:string,money:boolean}[]} */
export const PRICE_FIELDS = [
  { key: "completedPayments", label: "Completed project payments ($)", money: true },
  { key: "completedProjects", label: "Completed projects (count)", money: false },
  { key: "enrollmentInvestment", label: "Enrollment investment ($)", money: true },
  { key: "profileSetup", label: "Profile & portfolio setup ($)", money: true },
  { key: "projectPayCopywriting", label: "Project one — part of ($)", money: true },
  { key: "projectPayTranslation", label: "Project two — part of ($)", money: true },
  { key: "projectPayNext", label: "Next project — part of ($)", money: true },
  { key: "returnToDate", label: "Return to date ($)", money: true }
];
export const MAX_PRICE = 100000000;

/** Whole, non-negative numbers only. @param {any} raw @returns {Prices} */
export function normalizePrices(raw) {
  const out = /** @type {Prices} */ ({});
  for (const f of PRICE_FIELDS) {
    const v = Math.round(Number(raw?.[f.key]));
    out[f.key] = Number.isFinite(v) ? Math.max(0, Math.min(MAX_PRICE, v)) : 0;
  }
  return out;
}

/** @param {unknown} n */
export const fmtUsd = (n) => "$" + (Math.round(Number(n)) || 0).toLocaleString("en-US");
