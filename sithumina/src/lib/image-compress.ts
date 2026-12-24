/**
 * Client-side image resizer and compressor for uploaded vehicle photos.
 * Preserves alpha transparency (outputting compact WebP) when PNG/WebP images
 * have transparent pixels, and encodes opaque photos as compact JPEG.
 */
function hasAlphaTransparency(ctx: CanvasRenderingContext2D, width: number, height: number): boolean {
  const sampleW = Math.min(32, width);
  const sampleH = Math.min(32, height);
  const temp = document.createElement("canvas");
  temp.width = sampleW;
  temp.height = sampleH;
  const tctx = temp.getContext("2d");
  if (!tctx) return false;
  tctx.drawImage(ctx.canvas, 0, 0, sampleW, sampleH);
  const data = tctx.getImageData(0, 0, sampleW, sampleH).data;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 245) return true;
  }
  return false;
}

export async function compressImageFileToDataUrl(
  file: File,
  maxDimension = 1080,
  quality = 0.82
): Promise<string> {
  const readRaw = () =>
    new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
      reader.onerror = () => resolve("");
      reader.readAsDataURL(file);
    });

  if (typeof window === "undefined" || typeof document === "undefined" || file.type === "image/svg+xml") {
    return readRaw();
  }

  // Already tiny (< 90 KB): avoid unnecessary re-encoding
  if (file.size > 0 && file.size <= 90 * 1024 && (file.type === "image/jpeg" || file.type === "image/webp" || file.type === "image/png")) {
    return readRaw();
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Image decode failed"));
      el.src = objectUrl;
    });

    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (!width || !height) return await readRaw();

    const scale = Math.min(1, maxDimension / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return await readRaw();

    ctx.clearRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    // Keep alpha channel intact for background-removed PNG/WebP vehicle cutouts
    const isTransparentSource = file.type === "image/png" || file.type === "image/webp";
    if (isTransparentSource && hasAlphaTransparency(ctx, targetW, targetH)) {
      const webp = canvas.toDataURL("image/webp", 0.86);
      if (webp && webp.startsWith("data:image/webp")) return webp;
      return canvas.toDataURL("image/png");
    }

    // Opaque photo: flatten onto white and encode as compact JPEG
    const jpgCanvas = document.createElement("canvas");
    jpgCanvas.width = targetW;
    jpgCanvas.height = targetH;
    const jctx = jpgCanvas.getContext("2d");
    if (!jctx) return await readRaw();
    jctx.fillStyle = "#ffffff";
    jctx.fillRect(0, 0, targetW, targetH);
    jctx.drawImage(canvas, 0, 0);

    const compressed = jpgCanvas.toDataURL("image/jpeg", quality);
    if (compressed && compressed.startsWith("data:image/")) {
      return compressed;
    }
    return await readRaw();
  } catch {
    return await readRaw();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Removes an edge-connected uniform light/white studio background from a vehicle photo
 * and returns a transparent WebP/PNG data URL suitable for floating cutout display.
 */
export async function removeLightBackgroundFromDataUrl(
  src: string,
  tolerance = 36
): Promise<string> {
  if (typeof window === "undefined" || typeof document === "undefined" || !src) return src;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.crossOrigin = "anonymous";
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Image load failed"));
      el.src = src;
    });

    const maxDim = 960;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return src;
    ctx.drawImage(img, 0, 0, w, h);

    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;

    // Sample corner average as background color reference
    const corners = [0, (w - 1) * 4, ((h - 1) * w) * 4, ((h - 1) * w + (w - 1)) * 4];
    let bgR = 0;
    let bgG = 0;
    let bgB = 0;
    for (const c of corners) {
      bgR += data[c];
      bgG += data[c + 1];
      bgB += data[c + 2];
    }
    bgR /= 4;
    bgG /= 4;
    bgB /= 4;

    const visited = new Uint8Array(w * h);
    const stack = new Int32Array(w * h);
    let top = 0;

    const pushEdge = (x: number, y: number) => {
      const idx = y * w + x;
      if (!visited[idx]) {
        visited[idx] = 1;
        stack[top++] = idx;
      }
    };

    for (let x = 0; x < w; x++) {
      pushEdge(x, 0);
      pushEdge(x, h - 1);
    }
    for (let y = 0; y < h; y++) {
      pushEdge(0, y);
      pushEdge(w - 1, y);
    }

    const maxDistSq = tolerance * tolerance * 3;
    const softDistSq = (tolerance + 18) * (tolerance + 18) * 3;

    while (top > 0) {
      const idx = stack[--top];
      const p = idx * 4;
      const a = data[p + 3];
      if (a < 10) continue;

      const dr = data[p] - bgR;
      const dg = data[p + 1] - bgG;
      const db = data[p + 2] - bgB;
      const distSq = dr * dr + dg * dg + db * db;

      if (distSq <= maxDistSq) {
        data[p + 3] = 0;
        const x = idx % w;
        const y = (idx - x) / w;
        if (x > 0) pushEdge(x - 1, y);
        if (x < w - 1) pushEdge(x + 1, y);
        if (y > 0) pushEdge(x, y - 1);
        if (y < h - 1) pushEdge(x, y + 1);
      } else if (distSq <= softDistSq) {
        // Soft edge feathering
        const factor = (distSq - maxDistSq) / Math.max(1, softDistSq - maxDistSq);
        data[p + 3] = Math.round(data[p + 3] * factor);
      }
    }

    ctx.putImageData(imgData, 0, 0);
    const out = canvas.toDataURL("image/webp", 0.88);
    return out.startsWith("data:image/webp") ? out : canvas.toDataURL("image/png");
  } catch {
    return src;
  }
}
