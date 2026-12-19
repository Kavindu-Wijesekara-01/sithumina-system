/**
 * Client-side image resizer and JPEG compressor for uploaded vehicle photos.
 * Keeps Firestore base64 image payloads compact (typically 50–150 KB) so public
 * gallery cards and photo endpoints load fast.
 */
export async function compressImageFileToDataUrl(
  file: File,
  maxDimension = 1080,
  quality = 0.8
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

  // Already tiny (< 90 KB JPEG/WebP): avoid re-encoding loss
  if (file.size > 0 && file.size <= 90 * 1024 && (file.type === "image/jpeg" || file.type === "image/webp")) {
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

    // Fill white in case source PNG has transparency
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const compressed = canvas.toDataURL("image/jpeg", quality);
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
