// @ts-check
// Public testimonials: written by the admin in admin.html, shown live. Hidden until at least one exists.
import { db, collection, query, orderBy, onSnapshot } from "./firebase.js";
import { escapeHtml } from "./portal.js";

const sec = document.getElementById("testimonials");
const grid = document.getElementById("testimonial-grid");
if (sec && grid) {
  onSnapshot(
    query(collection(db, "testimonials"), orderBy("createdAt", "desc")),
    (snap) => {
      const items = [];
      snap.forEach((d) => items.push(d.data()));
      sec.hidden = !items.length;
      grid.innerHTML = items.map((t) => `<figure class="tm-card">
        <blockquote>“${escapeHtml(t.text)}”</blockquote>
        <figcaption><span class="tm-avatar">${escapeHtml((t.name || "?")[0].toUpperCase())}</span>
        <span><strong>${escapeHtml(t.name)}</strong>${t.role ? `<small>${escapeHtml(t.role)}</small>` : ""}</span></figcaption></figure>`).join("");
    },
    () => { sec.hidden = true; }
  );
}
