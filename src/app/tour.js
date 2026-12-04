// The tour: a few steps that point out each part of the screen. It starts
// only from Help → "Take the tour", never by itself, not even on a first
// visit. Esc or "Close" ends it; the arrow keys step through.

import { h } from "./dom.js";

const STEPS = [
  { sel: "#panel-data .panel-head button", title: "1. Your data", text: "Start here: load your lap timer's export (RaceChrono CSV, VBO, or any CSV). Laps show in this panel." },
  { sel: "#btn-new", title: "2. Pick a template", text: "Choose a starting layout. Each one is previewed with your data; you can change everything afterwards." },
  { sel: "#panel-video", title: "3. Your video", text: "Load your clip to design over your own footage, and line the data up with it (automatically from GPS on DJI and GoPro cameras)." },
  { sel: "#stage-wrap", title: "4. The canvas", text: "Drag elements to move them and pull the handles to resize. Click one to edit it; click empty space to edit the template and theme." },
  { sel: "#inspector", title: "5. Settings", text: "Settings for what you selected: what it shows, and \"Show as\" to turn a number into a bar or a dial. With nothing selected: the template and its theme (colors, fonts, panels)." },
  { sel: "#panel-layers", title: "6. Layers", text: "Every element in the layout. \"+ Add element…\" adds gauges, timers, maps and text." },
  { sel: "#timeline", title: "7. Timeline", text: "Scrub through the session, or jump to a lap, to check the overlay at any moment." },
  { sel: "#btn-export", title: "8. Export", text: "Render the overlay and its matte for the clip, a lap or every lap, then lay it over your video in any editor." },
  { sel: "#btn-help", title: "That's it", text: "The guide is here whenever you need it, and so is this tour." },
];

let active = null;

export function startTour() {
  if (active) active.end();
  const spot = h("div", { class: "tour-spot" });
  const card = h("div", { class: "tour-card", role: "dialog", "aria-live": "polite" });
  document.body.append(spot, card);
  let i = 0;
  const steps = STEPS.filter((s) => document.querySelector(s.sel));

  const place = () => {
    const s = steps[i];
    const el = document.querySelector(s.sel);
    const r = el.getBoundingClientRect();
    const pad = 6;
    Object.assign(spot.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
    // The card goes beside the target, on the side with the most room.
    const cw = card.offsetWidth, ch = card.offsetHeight, vw = innerWidth, vh = innerHeight, gap = 14;
    const room = { right: vw - r.right, left: r.left, below: vh - r.bottom, above: r.top };
    let x, y;
    if (room.right >= cw + gap * 2) { x = r.right + gap; y = r.top; }
    else if (room.left >= cw + gap * 2) { x = r.left - cw - gap; y = r.top; }
    else if (room.below >= ch + gap * 2) { x = r.left; y = r.bottom + gap; }
    else { x = r.left + r.width / 2 - cw / 2; y = r.top + r.height / 2 - ch / 2; }
    card.style.left = `${Math.max(gap, Math.min(vw - cw - gap, x))}px`;
    card.style.top = `${Math.max(gap, Math.min(vh - ch - gap, y))}px`;
  };
  const render = () => {
    const s = steps[i];
    card.replaceChildren(
      h("strong", {}, s.title),
      h("p", {}, s.text),
      h("div", { class: "tour-actions" },
        h("span", { class: "muted small" }, `${i + 1} / ${steps.length}`),
        h("button", { class: "small", onclick: end }, "Close"),
        i > 0 ? h("button", { class: "small", onclick: () => go(-1) }, "Back") : null,
        i < steps.length - 1 ? h("button", { class: "small primary", onclick: () => go(1) }, "Next") : h("button", { class: "small primary", onclick: end }, "Done")));
    place();
  };
  const go = (d) => { i = Math.max(0, Math.min(steps.length - 1, i + d)); render(); };
  const onKey = (e) => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); end(); }
    else if (e.key === "ArrowRight") { e.preventDefault(); e.stopPropagation(); go(1); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); e.stopPropagation(); go(-1); }
  };
  function end() {
    spot.remove();
    card.remove();
    removeEventListener("keydown", onKey, true);
    removeEventListener("resize", place);
    active = null;
  }
  addEventListener("keydown", onKey, true);
  addEventListener("resize", place);
  active = { end };
  if (steps.length) render(); else end();
}
