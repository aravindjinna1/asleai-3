export function downscaleImageDataUrl(dataUrl: string, maxDim = 1440): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (!w || !h || (w <= maxDim && h <= maxDim)) {
        resolve(dataUrl);
        return;
      }
      const scale = Math.min(maxDim / w, maxDim / h);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      }
      const out = canvas.toDataURL("image/png");
      canvas.width = 0;
      canvas.height = 0;
      resolve(out);
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

export async function imageFileOrBlobToPngDataUrl(blob: Blob): Promise<string> {
  const bitmapUrl = URL.createObjectURL(blob);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Could not decode image."));
      img.src = bitmapUrl;
    });
    const maxDim = 1440;
    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    const scale = natW > maxDim || natH > maxDim ? Math.min(maxDim / natW, maxDim / natH) : 1;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(natW * scale));
    canvas.height = Math.max(1, Math.round(natH * scale));
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    }
    const dataUrl = canvas.toDataURL("image/png");
    canvas.width = 0;
    canvas.height = 0;
    return dataUrl;
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export function buildScreenContextForInput(extractedText: string, existingValue: string): string {
  const systemBlock = [
    "[SYSTEM INSTRUCTION FOR SCREEN CONTENT]",
    "Analyze the OCR content from the user's current screen below. Answer any question, MCQ, or coding task; otherwise help with the code, notes, or article.",
    "",
    "--- EXTRACTED SCREEN CONTENT ---",
    extractedText,
    "--- END OF SCREEN CONTENT ---"
  ].join("\n");

  const rawExisting = (existingValue || "").trim();
  if (!rawExisting) return systemBlock;

  const userMarker = "[USER QUESTION / INSTRUCTION]";
  const markerIdx = rawExisting.indexOf(userMarker);
  if (rawExisting.includes("[SYSTEM INSTRUCTION FOR SCREEN CONTENT]")) {
    if (markerIdx !== -1) {
      const preservedUserPrompt = rawExisting.slice(markerIdx + userMarker.length).trim();
      if (preservedUserPrompt) {
        return `${systemBlock}\n\n${userMarker}\n${preservedUserPrompt}`;
      }
    }
    return systemBlock;
  }

  return `${systemBlock}\n\n${userMarker}\n${rawExisting}`;
}
