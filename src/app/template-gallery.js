// "New from template": a gallery of the bundled templates, each drawn as a
// small preview. Previews use your loaded data and video frame when there
// are some, so you see your own car in each look; otherwise a plain backdrop.

import { normalizeTemplate } from "../core/template.js";
import { resolveTheme } from "../core/theme.js";
import { makeFrame } from "../core/frame.js";
import { Renderer } from "../render/renderer.js";
import { $, h } from "./dom.js";
import { getVideoElement } from "./stage.js";
import { history, setStatus, setTemplate, state } from "./state.js";

const W = 384, H = 216;
const renderer = new Renderer();

function preview(entry) {
  const c = h("canvas", { width: W * 2, height: H * 2, class: "tpl-thumb" });
  const ctx = c.getContext("2d");
  const video = getVideoElement();
  if (video && video.readyState >= 2 && video.videoWidth) {
    ctx.drawImage(video, 0, 0, c.width, c.height);
  } else {
    // Roughly windshield over dashboard, so light and dark looks both read.
    const g = ctx.createLinearGradient(0, 0, 0, c.height);
    g.addColorStop(0, "#5d6b78");
    g.addColorStop(0.55, "#3a4048");
    g.addColorStop(1, "#16181c");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, c.width, c.height);
  }
  try {
    const template = normalizeTemplate(structuredClone(entry.data));
    const theme = resolveTheme(state.themes.get(template.theme) || {}, template.themeOverrides);
    const frame = makeFrame(state.session, state.timing, state.time, renderer.cache);
    renderer.render(ctx, { template, theme, frame, width: c.width, height: c.height, clear: false });
  } catch (e) {
    console.warn(`Preview of ${entry.id} failed:`, e);
  }
  return c;
}

export function openTemplateGallery() {
  const dlg = $("#template-dialog");
  const body = $("#template-body");
  body.replaceChildren(
    h("p", { class: "muted small" }, state.session
      ? "Previews show your loaded data at the current time. Pick one to start from; you can change anything afterwards."
      : "Pick one to start from; you can change anything afterwards. Load your data first to see it in the previews."),
    h("div", { class: "tpl-grid" }, state.templateList.map((t) => h("button", {
      class: "tpl-card",
      title: t.data.description || "",
      onclick: () => {
        if (history.index > 0 && !confirm(`Replace the current layout with "${t.name}"? (Save it first if you want to keep it.)`)) return;
        dlg.close();
        setTemplate(structuredClone(t.data));
        setStatus(`Started from the ${t.name} template.`);
      },
    }, preview(t), h("strong", {}, t.name), h("span", { class: "muted small tpl-desc" }, t.data.description || "")))),
  );
  dlg.showModal();
}
