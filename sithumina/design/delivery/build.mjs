/**
 * Draws fast-delivery.png and island-wide.png here from the fleet pictures; the site uses
 * them as public/home-*.webp.
 *   python design/delivery/cut-staff.py && node design/delivery/build.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const uri = (f) => `data:image/${f.endsWith("png") ? "png" : "webp"};base64,${readFileSync(f).toString("base64")}`;
const lorry = uri("public/vehicles/leyland-power-door-v2.webp");
const freezer = uri("public/vehicles/heavy-20ft-box-v2.webp");
const staff = uri("design/delivery/staff.png");

/* ------------------------------------------------------------ Fast delivery */
const streak = (x, y, w, h, c, o = 1) =>
  `<path d="M${x} ${y + h / 2} L${x + w} ${y} L${x + w} ${y + h}Z" fill="url(#${c})" opacity="${o}"/>`;
const ticks = Array.from({ length: 12 }, (_, i) => `<rect x="-3" y="-73" width="6" height="${i % 3 ? 9 : 16}" rx="3" fill="#1D1B16" transform="rotate(${i * 30})"/>`).join("");
const spin = Array.from({ length: 15 }, (_, i) => `<g transform="rotate(${(i - 7) * 3})" opacity="${1 / (i + 1)}"><image href="${lorry}" width="900" height="621" transform="scale(${49 / 29.5} 1) translate(-439 -520.5)"/></g>`).join("");
const bar = (x, y, w, h, id, o) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="url(#${id})" opacity="${o}"/>`;
const fast = `<svg xmlns="http://www.w3.org/2000/svg" width="1040" height="700" viewBox="0 0 1040 700">
<defs>
 <linearGradient id="y"><stop offset="0" stop-color="#FFC20E"/><stop offset="1" stop-color="#FFC20E" stop-opacity="0"/></linearGradient>
 <linearGradient id="k"><stop offset="0" stop-color="#1D1B16"/><stop offset="1" stop-color="#1D1B16" stop-opacity="0"/></linearGradient>
 <linearGradient id="face" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#ECE8DA"/></linearGradient>
 <linearGradient id="rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFD84D"/><stop offset=".5" stop-color="#FFC20E"/><stop offset="1" stop-color="#D99A00"/></linearGradient>
 <clipPath id="w"><circle r="48"/></clipPath>
 <filter id="s" x="-40%" y="-40%" width="180%" height="190%"><feDropShadow dx="0" dy="10" stdDeviation="9" flood-color="#26231B" flood-opacity=".28"/></filter>
</defs>
${bar(690, 196, 340, 16, "y", 1)}${bar(740, 254, 290, 9, "k", 0.85)}${bar(700, 306, 340, 22, "y", 1)}${bar(740, 372, 300, 9, "k", 0.85)}${bar(700, 424, 330, 16, "y", 1)}${bar(690, 488, 290, 9, "k", 0.75)}${bar(640, 546, 390, 16, "y", 1)}
<g transform="translate(0 112) scale(.88)">
 <image href="${lorry}" width="900" height="621"/>
 <g transform="translate(439 520.5) scale(${29.5 / 49} 1)"><g clip-path="url(#w)">${spin}</g></g>
</g>
<g transform="translate(108 136) rotate(-12) scale(.92)" filter="url(#s)">
 <rect x="-13" y="-117" width="26" height="24" rx="6" fill="#1D1B16"/><rect x="-22" y="-124" width="44" height="14" rx="7" fill="#1D1B16"/>
 <rect x="-8" y="-112" width="16" height="22" rx="5" fill="#1D1B16" transform="rotate(42)"/>
 <circle r="98" fill="url(#rim)"/><circle r="81" fill="url(#face)"/>
 <path d="M0 0V-62A62 62 0 0 1 59 19Z" fill="#FFC20E" opacity=".55"/>${ticks}
 <path d="M0 12V-56" stroke="#C51616" stroke-width="7" stroke-linecap="round"/><path d="M-10 -3 36 11" stroke="#1D1B16" stroke-width="7" stroke-linecap="round"/><circle r="10" fill="#1D1B16"/>
</g></svg>`;

/* -------------------------------------------------------------- Island-wide */
// The coast as longitude, latitude, clockwise from Point Pedro
const COAST = [[80.23,9.83],[80.35,9.75],[80.5,9.6],[80.62,9.47],[80.78,9.3],[80.84,9.24],[80.93,9.1],[80.97,8.99],[81.05,8.86],[81.1,8.78],[81.19,8.67],[81.23,8.57],[81.16,8.52],[81.2,8.45],[81.3,8.5],[81.36,8.46],[81.4,8.36],[81.43,8.24],[81.47,8.1],[81.55,7.93],[81.62,7.8],[81.7,7.71],[81.77,7.59],[81.83,7.42],[81.87,7.28],[81.88,7.1],[81.86,6.95],[81.83,6.83],[81.77,6.67],[81.7,6.51],[81.62,6.42],[81.5,6.32],[81.36,6.22],[81.24,6.16],[81.12,6.11],[81,6.08],[80.87,6.04],[80.78,6.01],[80.68,5.95],[80.59,5.92],[80.5,5.95],[80.4,5.96],[80.25,6.01],[80.2,6.04],[80.11,6.13],[80.05,6.25],[79.99,6.42],[79.96,6.55],[79.91,6.68],[79.87,6.8],[79.85,6.93],[79.86,7.05],[79.83,7.2],[79.81,7.36],[79.79,7.55],[79.8,7.72],[79.78,7.88],[79.72,8.04],[79.7,8.18],[79.76,8.25],[79.79,8.1],[79.84,8.06],[79.87,8.2],[79.93,8.4],[79.93,8.56],[79.91,8.72],[79.94,8.86],[79.96,8.97],[80.03,9.09],[80.09,9.2],[80.1,9.35],[80.11,9.47],[80.2,9.5],[80.36,9.45],[80.44,9.5],[80.31,9.58],[80.15,9.62],[80,9.65],[79.92,9.72],[79.96,9.79],[80.08,9.83]];
const MANNAR = [[79.72,9.1],[79.8,9.1],[79.9,9.02],[79.89,8.97],[79.8,9.04]];
const K = 176;
const pt = ([lon, lat]) => [20 + (lon - 79.68) * K * 0.99, 58 + (9.84 - lat) * K];
const smooth = (list) => {
  const p = list.map(pt), n = p.length, mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2].map((v) => v.toFixed(1)).join(" ");
  return `M${mid(p[n - 1], p[0])}` + p.map((q, i) => `Q${q.map((v) => v.toFixed(1)).join(" ")} ${mid(q, p[(i + 1) % n])}`).join("") + "Z";
};
const land = smooth(COAST) + smooth(MANNAR);
const C = { colombo: [79.95, 6.93], jaffna: [80.08, 9.72], trinco: [81.1, 8.55], anu: [80.4, 8.33], kandy: [80.63, 7.29], batti: [81.6, 7.7], galle: [80.27, 6.1], hamb: [81.05, 6.2] };
const route = (a, b, bend) => {
  const [x1, y1] = pt(C[a]), [x2, y2] = pt(C[b]);
  const cx = (x1 + x2) / 2 - (y2 - y1) * bend, cy = (y1 + y2) / 2 + (x2 - x1) * bend;
  return `<path d="M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}" fill="none" stroke="#1D1B16" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="1 11"/>`;
};
const pin = (k, s = 1) => {
  const [x, y] = pt(C[k]);
  return `<g transform="translate(${x} ${y}) scale(${s})"><ellipse rx="13" ry="5" fill="#26231B" opacity=".3"/><path d="M0 0C-8-16-21-25-21-41a21 21 0 1 1 42 0C21-25 8-16 0 0Z" fill="url(#pin)"/><circle cy="-41" r="9" fill="#fff"/></g>`;
};
const depth = Array.from({ length: 16 }, (_, i) => `<path d="${land}" transform="translate(0 ${16 - i})" fill="${i ? "#D99A00" : "#B87F00"}"/>`).join("");
const isl = `<svg xmlns="http://www.w3.org/2000/svg" width="730" height="800" viewBox="0 0 730 800">
<defs>
 <linearGradient id="top" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stop-color="#FFDB5C"/><stop offset="1" stop-color="#FFC20E"/></linearGradient>
 <linearGradient id="pin" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#EE3A32"/><stop offset="1" stop-color="#B51313"/></linearGradient>
 <linearGradient id="pole"><stop offset="0" stop-color="#57534A"/><stop offset=".4" stop-color="#8C877B"/><stop offset="1" stop-color="#2B2820"/></linearGradient>
 <filter id="s" x="-20%" y="-20%" width="140%" height="150%"><feDropShadow dx="0" dy="16" stdDeviation="14" flood-color="#26231B" flood-opacity=".3"/></filter>
 <filter id="b" x="-50%" y="-200%" width="200%" height="500%"><feGaussianBlur stdDeviation="9"/></filter>
</defs>
<g filter="url(#s)">${depth}</g><path d="${land}" fill="url(#top)" stroke="#FFE99A" stroke-width="2"/>
${route("colombo", "anu", -0.1)}${route("anu", "jaffna", 0.12)}${route("anu", "trinco", -0.15)}${route("colombo", "kandy", -0.15)}${route("kandy", "batti", -0.15)}${route("colombo", "galle", 0.1)}${route("galle", "hamb", 0.18)}
${pin("jaffna")}${pin("trinco")}${pin("anu", 0.8)}${pin("kandy", 0.8)}${pin("batti")}${pin("colombo", 1.15)}${pin("galle")}${pin("hamb", 0.8)}
<image href="${lorry}" x="6" y="318" width="190" height="131"/>
<image href="${freezer}" x="206" y="508" width="196" height="135"/>
<g transform="translate(372 214)">
 <ellipse cx="180" cy="531" rx="100" ry="13" fill="#26231B" opacity=".3" filter="url(#b)"/>
 <rect x="305.500" y="-70" width="9" height="596" rx="4" fill="url(#pole)"/>
 <ellipse cx="310" cy="527" rx="27" ry="7" fill="#1D1B16"/>
 <g transform="translate(310 -52) scale(2.1)"><path d="M0 0C-8-16-21-25-21-41a21 21 0 1 1 42 0C21-25 8-16 0 0Z" fill="url(#pin)"/><circle cy="-41" r="9.500" fill="#fff"/></g>
 <image href="${staff}" width="338" height="561"/>
</g></svg>`;

const b = await chromium.launch({ channel: "msedge" });
for (const [name, svg, w, h] of [["fast-delivery", fast, 1040, 700], ["island-wide", isl, 730, 800]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.setContent(`<style>*{margin:0}svg{display:block}</style>${svg}`);
  await p.waitForTimeout(500);
  writeFileSync(`design/delivery/${name}.png`, await p.screenshot({ omitBackground: true }));
}
await b.close();
