// The guide's Markdown renderer: structure, guide-page links, and escaping.
// Run with: node --test test/*.test.js

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { markdownToHtml } from "../src/core/markdown.js";

test("headings, lists, tables, code and inline formatting", () => {
  const html = markdownToHtml("# Title\n\nSome **bold** and *it* and `@speed`.\n\n1. One\n   continues\n2. Two\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n```\nx < y\n```\n");
  assert.match(html, /<h2>Title<\/h2>/);
  assert.match(html, /<strong>bold<\/strong> and <em>it<\/em> and <code>@speed<\/code>/);
  assert.match(html, /<ol><li>One continues<\/li><li>Two<\/li><\/ol>/);
  assert.match(html, /<th>A<\/th><th>B<\/th>.*<td>1<\/td><td>2<\/td>/);
  assert.match(html, /<pre><code>x &lt; y<\/code><\/pre>/);
});

test("links: guide pages, external pages, and nothing else", () => {
  assert.match(markdownToHtml("[Start](Getting-started)"), /<a href="#" data-page="Getting-started">Start<\/a>/);
  assert.match(markdownToHtml("[Site](https://example.com)"), /href="https:\/\/example.com" target="_blank" rel="noopener"/);
  assert.doesNotMatch(markdownToHtml("[x](javascript:alert(1))"), /href="javascript/);
});

test("HTML in a page is shown as text", () => {
  const html = markdownToHtml('<img src=x onerror="alert(1)"> and **<b>**');
  assert.doesNotMatch(html, /<img|<b>/);
  assert.match(html, /&lt;img/);
});

test("every guide page renders, and its page links point at pages that exist", () => {
  const dir = new URL("../docs/guide/", import.meta.url);
  const pages = readdirSync(dir).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3));
  for (const p of pages) {
    const html = markdownToHtml(readFileSync(new URL(`${p}.md`, dir), "utf8"));
    for (const [, target] of html.matchAll(/data-page="([^"]+)"/g)) assert.ok(pages.includes(target), `${p} links to missing page ${target}`);
  }
});
