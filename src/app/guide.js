// Help: the built-in guide (docs/guide/*.md, the same pages as the GitHub
// wiki) in a dialog, with a button for the tour. Opens only when asked.

import { CONFIG } from "../config.js";
import { markdownToHtml } from "../core/markdown.js";
import { $, h } from "./dom.js";
import { startTour } from "./tour.js";

export const GUIDE_PAGES = [
  { id: "Home", title: "Overview" },
  { id: "Getting-started", title: "Getting started" },
  { id: "Editing-elements", title: "Editing elements" },
  { id: "Templates-and-themes", title: "Templates and themes" },
  { id: "Lap-timing", title: "Lap timing" },
  { id: "Video-and-sync", title: "Video and sync" },
  { id: "Exporting", title: "Exporting" },
];

const cache = new Map();

async function pageHtml(id) {
  if (!cache.has(id)) {
    const r = await fetch(`docs/guide/${id}.md`);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    cache.set(id, markdownToHtml(await r.text()));
  }
  return cache.get(id);
}

export function openGuide(page = "Home") {
  const dlg = $("#help-dialog");
  const nav = h("nav", { class: "guide-nav" });
  const content = h("article", { class: "guide-content" });
  const show = async (id) => {
    for (const b of nav.querySelectorAll("button")) b.classList.toggle("active", b.dataset.page === id);
    try {
      content.innerHTML = await pageHtml(id); // escaped by markdownToHtml
    } catch (e) {
      content.replaceChildren(h("p", {}, `Couldn't load this page (${e.message}).`));
    }
    content.scrollTop = 0;
  };
  nav.append(...GUIDE_PAGES.map((p) => h("button", { class: "guide-link", dataset: { page: p.id }, onclick: () => show(p.id) }, p.title)));
  if (CONFIG.sourceUrl) nav.append(h("a", { class: "guide-ext small", href: `${CONFIG.sourceUrl}/wiki`, target: "_blank", rel: "noopener" }, "Guide on GitHub ↗"));
  content.addEventListener("click", (e) => {
    const a = e.target.closest("a[data-page]");
    if (!a) return;
    e.preventDefault();
    show(a.dataset.page);
  });
  $("#help-tour").onclick = () => { dlg.close(); startTour(); };
  $("#help-body").replaceChildren(nav, content);
  dlg.showModal();
  show(page);
}
