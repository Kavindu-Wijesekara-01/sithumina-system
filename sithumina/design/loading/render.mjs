/**
 * Draws the four "What we carry" pictures: cargo ray-traced in the photo's own perspective,
 * with four lorries of the fleet seen from behind. Cabs and
 * chassis are the photographs themselves (lorry.py); bodies, ramps and cargo are drawn in scene.glsl.
 *   python design/loading/lorry.py && node design/loading/render.mjs [samples] [scene numbers]
 *   python design/loading/export.py
 */
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
const samples = Number(process.argv[2] || 220);
const names = { 1: "moving", 2: "parcels", 3: "chilled", 4: "large" };
const scenes = process.argv[3] ? process.argv[3].split(",").map(Number) : [1, 2, 3, 4];
const src = readFileSync("design/loading/scene.glsl", "utf8");
const png = (f) => "data:image/png;base64," + readFileSync(f).toString("base64");
const sides = JSON.parse(readFileSync("design/loading/sides.json", "utf8"));
const sticker = png("design/sticker.png");
const b = await chromium.launch({ channel: "msedge", args: ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-gpu"] });
for (const scene of scenes) {
  const p = await b.newPage();
  p.on("console", (m) => console.log(m.text()));
  const url = await p.evaluate(async ({ src, scene, samples, side, H: toSide, size, sticker }) => {
    const W = 1180, H = 850, OX = 14, OY = 24;
    const cv = new OffscreenCanvas(W, H), gl = cv.getContext("webgl2");
    const dbg = gl.getExtension("WEBGL_debug_renderer_info");
    const t0 = performance.now();
    gl.getExtension("EXT_color_buffer_float"); gl.getExtension("EXT_float_blend");
    const sh = (type, s) => { const x = gl.createShader(type); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, "#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID%2,gl_VertexID/2)*4.-1.;gl_Position=vec4(p,0,1);}"));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, src.replace("#version 300 es", `#version 300 es\n#define SCENE ${scene}\n#define SIZE vec2(${W}.,${H}.)\n#define SCALE 1.`)));
    gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    gl.useProgram(pr);
    const tex = async (unit, name, url) => { const im = new Image(); im.src = url; await im.decode(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.uniform1i(gl.getUniformLocation(pr, name), unit); };
    await tex(1, "uSide", side); await tex(2, "uSticker", sticker); gl.activeTexture(gl.TEXTURE0);
    gl.uniformMatrix3fv(gl.getUniformLocation(pr, "uH"), false, toSide); gl.uniform2f(gl.getUniformLocation(pr, "uSize"), size[0], size[1]);
    const run = async (mode, n) => {
      const tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, W, H);
      gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer()); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tx, 0);
      gl.viewport(0, 0, W, H); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.enable(gl.SCISSOR_TEST);
      gl.uniform1i(gl.getUniformLocation(pr, "uMode"), mode); gl.uniform2f(gl.getUniformLocation(pr, "uOff"), OX, OY);
      const one = new Float32Array(4);
      for (let i = 0; i < n; i++) {
        gl.uniform1i(gl.getUniformLocation(pr, "uFrame"), i + mode * 5000);
        for (let y = 0; y < H; y += 85) { gl.scissor(0, y, W, 85); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.flush(); }
        if (i % 4 === 3) { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, one); await new Promise((r) => setTimeout(r)); }
      }
      const f = new Float32Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.FLOAT, f); return f;
    };
    const layer = (f, n, fn) => { const c = new OffscreenCanvas(W, H), x = c.getContext("2d"), im = x.createImageData(W, H);
      for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) { const s = ((H - 1 - y) * W + i) * 4; const v = fn([f[s] / n, f[s + 1] / n, f[s + 2] / n, f[s + 3] / n]); for (let k = 0; k < 4; k++) im.data[(y * W + i) * 4 + k] = v[k]; }
      x.putImageData(im, 0, 0); return c; };
    const g = (v) => 255 * Math.pow(Math.min(1, Math.max(0, v)), 1 / 2.2);
    const nS = Math.ceil(samples * 0.6), sh2 = await run(1, nS), ob = await run(0, samples);
    const road = layer(sh2, nS, (v) => [30, 27, 20, 255 * Math.pow(v[0], 1.15) * 0.62]);
    const cargo = layer(ob, samples, (v) => (v[3] < 0.003 ? [0, 0, 0, 0] : [g(v[0] / v[3]), g(v[1] / v[3]), g(v[2] / v[3]), 255 * v[3]]));
    const out = new OffscreenCanvas(W, H), x = out.getContext("2d");
    x.filter = "blur(3px)"; x.drawImage(road, 0, 0); x.filter = "none";
    x.drawImage(cargo, 0, 0);
    console.log(scene, gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : gl.RENDERER), Math.round(performance.now() - t0) + "ms");
    const u8 = new Uint8Array(await (await out.convertToBlob({ type: "image/png" })).arrayBuffer()); let s = ""; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode(...u8.subarray(i, i + 32768)); return btoa(s);
  }, { src, scene, samples, side: png(`design/loading/side-${scene}.png`), ...sides[scene], sticker }).catch((e) => { console.log(scene, String(e).slice(0, 900)); return null; });
  if (url) writeFileSync(`design/loading/${names[scene]}.png`, Buffer.from(url, "base64"));
  await p.close();
}
await b.close();
