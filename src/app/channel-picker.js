// The channel field in the inspector: a text box (any @role, column id or
// timing.* still types straight in) with a Browse button that opens a
// searchable list grouped by device, showing each channel's value at the
// playhead and its range. Picking a channel that holds a role writes the
// role, so the template keeps working with other data.

import { channelGroups, cornerCoverage, cornerGroups, sourceLabel } from "../core/channel-list.js";
import { ROLES } from "../core/session.js";
import { VIRTUAL_CHANNELS } from "../core/frame.js";
import { formatNumber } from "../core/units.js";
import { h } from "./dom.js";
import { state } from "./state.js";

let openPopover = null;

/**
 * @param {string} value
 * @param {(v: string) => void} onChange
 * @param {{ corner?: boolean }} opts  corner: a per-corner pattern ("@wheel_speed_{c}")
 */
export function channelField(value, onChange, { corner = false } = {}) {
  const input = h("input", { type: "text", value: value ?? "", spellcheck: false, placeholder: corner ? "@wheel_speed_{c}" : "@speed, a column, or timing.*" });
  const status = h("small", { class: "hint chan-status" });
  const showStatus = () => { status.textContent = describe(input.value.trim(), corner); };
  input.addEventListener("input", showStatus);
  input.addEventListener("change", () => onChange(input.value.trim()));
  const browse = h("button", { type: "button", class: "chan-browse", title: "Browse the channels in this data" }, "Browse");
  browse.addEventListener("click", (e) => {
    e.preventDefault();
    if (openPopover && openPopover.anchor === wrap) return closePopover();
    openPicker(wrap, input.value.trim(), corner, (v) => { input.value = v; showStatus(); onChange(v); });
  });
  const wrap = h("div", { class: "chan-field" }, h("div", { class: "chan-row" }, input, browse), status);
  showStatus();
  return wrap;
}

/** One line under the field saying what the reference finds in the loaded data. */
function describe(ref, corner) {
  const s = state.session;
  if (!ref) return "Empty: off.";
  if (corner) {
    if (!s) return "";
    const { found, total } = cornerCoverage(s, ref);
    return found ? `${found} of ${total} found in this data.` : "None of these are in this data yet.";
  }
  if (VIRTUAL_CHANNELS[ref]) return "Lap timing.";
  if (!s) return "";
  const ch = s.channel(ref);
  if (!ch) return ref[0] === "@" ? `${ROLES[ref.slice(1)] ? "Not in this data" : "Unknown role"}: shows nothing.` : "No column with this id in this data.";
  return `${ref[0] === "@" ? `${ch.id} · ` : ""}${sourceLabel(ch.source)}${ch.unit ? ` · ${ch.unit}` : ""}`;
}

function closePopover() {
  if (!openPopover) return;
  openPopover.el.remove();
  document.removeEventListener("mousedown", openPopover.outside, true);
  window.removeEventListener("resize", openPopover.reposition);
  openPopover = null;
}

function openPicker(anchor, current, corner, pick) {
  closePopover();
  const groups = corner ? cornerGroups(state.session) : channelGroups(state.session);
  const search = h("input", { type: "search", placeholder: "Search channels", spellcheck: false, class: "chan-search" });
  const list = h("div", { class: "chan-list" });
  const rows = [];
  const sections = [];

  for (const g of groups) {
    const body = h("div", { class: "chan-group-body" });
    const count = h("span", { class: "chan-count" }, String(g.entries.length));
    const head = h("button", { type: "button", class: "chan-group-head", tabindex: -1 }, h("span", { class: "chan-caret" }), g.label, count);
    const sec = h("div", { class: `chan-group${g.closed ? " closed" : ""}` }, head, body);
    head.addEventListener("click", () => sec.classList.toggle("closed"));
    for (const e of g.entries) {
      const row = h("button", { type: "button", class: `chan-item${e.missing ? " missing" : ""}${e.value === current ? " current" : ""}`, tabindex: -1 },
        h("span", { class: "chan-main" },
          h("span", { class: "chan-title" }, e.title, e.role ? h("span", { class: "chan-badge" }, `@${e.role}`) : null),
          h("span", { class: "chan-sub" }, [e.sub, e.channel ? rangeText(e.channel) : null].filter(Boolean).join(" · "))),
        e.channel ? h("span", { class: "chan-value mono" }, valueText(e.channel)) : null);
      row.addEventListener("click", () => { closePopover(); pick(e.value); });
      row.dataset.hay = [e.title, e.value, e.sub, e.source, e.channel && e.channel.name].filter(Boolean).join(" ").toLowerCase();
      body.append(row);
      rows.push({ row, sec });
    }
    sections.push({ sec, g, count });
    list.append(sec);
  }

  let active = -1;
  const visible = () => rows.filter((r) => !r.row.hidden && !r.sec.hidden && !r.sec.classList.contains("closed"));
  const setActive = (i) => {
    const vis = visible();
    for (const r of rows) r.row.classList.remove("active");
    if (!vis.length) { active = -1; return; }
    active = Math.max(0, Math.min(vis.length - 1, i));
    vis[active].row.classList.add("active");
    vis[active].row.scrollIntoView({ block: "nearest" });
  };
  const filter = () => {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    for (const r of rows) r.row.hidden = words.length > 0 && !words.every((w) => r.row.dataset.hay.includes(w));
    for (const { sec, g, count } of sections) {
      const n = rows.filter((r) => r.sec === sec && !r.row.hidden).length;
      sec.hidden = n === 0;
      count.textContent = words.length ? `${n} of ${g.entries.length}` : String(g.entries.length);
      // Searching looks inside the closed groups too.
      sec.classList.toggle("closed", words.length ? false : !!g.closed);
    }
    setActive(0);
  };
  search.addEventListener("input", filter);
  search.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive(active + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive(active - 1); }
    else if (e.key === "Enter") { e.preventDefault(); const r = visible()[active]; if (r) r.row.click(); }
    else if (e.key === "Escape") { e.preventDefault(); closePopover(); }
  });

  const when = state.session ? `Values at the playhead, in the data's units.` : "Load data to see its channels.";
  const el = h("div", { class: "chan-pop", role: "dialog" }, search, list, h("div", { class: "chan-foot hint" }, when));
  document.body.append(el);
  place(el, anchor);
  const outside = (e) => { if (!el.contains(e.target) && !anchor.contains(e.target)) closePopover(); };
  document.addEventListener("mousedown", outside, true);
  const reposition = () => place(el, anchor);
  window.addEventListener("resize", reposition);
  openPopover = { el, anchor, outside, reposition };
  const cur = rows.find((r) => r.row.classList.contains("current"));
  if (cur) { cur.sec.classList.remove("closed"); cur.row.scrollIntoView({ block: "center" }); }
  search.focus();
}

/** Under the field, or above it when there's more room there; never off screen. */
function place(el, anchor) {
  const r = anchor.getBoundingClientRect();
  el.style.top = el.style.bottom = "";
  const width = Math.min(Math.max(r.width, 380), window.innerWidth - 16);
  el.style.width = `${width}px`;
  el.style.left = `${Math.max(8, Math.min(r.right - width, window.innerWidth - width - 8))}px`;
  const below = window.innerHeight - r.bottom - 12, above = r.top - 12;
  const room = Math.max(below, above);
  el.style.maxHeight = `${Math.min(560, room)}px`;
  if (below >= Math.min(360, above)) el.style.top = `${r.bottom + 4}px`;
  else el.style.bottom = `${window.innerHeight - r.top + 4}px`;
}

function num(v) {
  if (!Number.isFinite(v)) return "--";
  const a = Math.abs(v);
  return formatNumber(v, a >= 100 ? 0 : a >= 10 ? 1 : 2);
}

function valueText(ch) {
  const v = ch.role === "gear" ? ch.stepAt(state.time) : ch.at(state.time);
  return Number.isFinite(v) ? `${num(v)}${ch.unit ? ` ${ch.unit}` : ""}` : "--";
}

function rangeText(ch) {
  const st = ch.stats();
  if (st.constant) return `always ${num(st.min)}`;
  // Enough decimals that the two ends differ (latitude over one parking lot).
  const span = st.max - st.min;
  const a = Math.max(Math.abs(st.min), Math.abs(st.max));
  const d = Math.min(6, Math.max(a >= 100 ? 0 : a >= 10 ? 1 : 2, Math.ceil(-Math.log10(span)) + 1));
  return `${formatNumber(st.min, d)} to ${formatNumber(st.max, d)}`;
}
