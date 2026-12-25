// Has the browser set the words (it shapes Sinhala properly) and saves them for strokes.py.
// Needs the dev server for the site's own font: node design/lettering/shape.mjs
import { chromium } from "playwright-core";
const b = await chromium.launch({ channel: "msedge" });
const p = await b.newPage({ viewport: { width: 3000, height: 700 } });
await p.goto("http://localhost:3000/faq", { waitUntil: "domcontentloaded", timeout: 50000 });
await p.waitForTimeout(2500);
await p.evaluate(async () => {
  const family = getComputedStyle(document.body).getPropertyValue("--font-noto-sinhala");
  document.body.style.display = "none"; const box = document.createElement("div"); document.documentElement.append(box);
  box.textContent = "ඔබගේ ගමනේ සගයා";
  box.style.cssText = `position:fixed;inset:0;background:#fff;color:#000;font:400 280px/1.6 ${family};white-space:nowrap;padding:60px;word-spacing:-20px`;
  await document.fonts.load(`400 280px ${family}`, "ඔබගේ"); await document.fonts.ready;
});
await p.waitForTimeout(800);
await p.screenshot({ path: "design/lettering/words.png" });
await b.close();
