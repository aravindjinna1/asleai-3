"use client";

import { useEffect, useRef, useState } from "react";
import { Crop, FileSearch, Paperclip, X } from "lucide-react";

interface RegionCropModalProps {
  open: boolean;
  imageDataUrl: string | null;
  onClose: () => void;
  onAttachVisionImage: (croppedOrFullDataUrl: string) => void;
  onRunOcr: (croppedOrFullDataUrl: string) => Promise<void>;
}

interface SelectionRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function RegionCropModal(props: RegionCropModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [startPt, setStartPt] = useState<{ x: number; y: number } | null>(null);
  const [rect, setRect] = useState<SelectionRect | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!props.open || !props.imageDataUrl) return;
    setRect(null);
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const maxW = Math.min(820, Math.max(280, window.innerWidth - 48));
      const maxH = Math.min(480, Math.max(180, window.innerHeight - 210));
      const scale = Math.min(maxW / img.width, maxH / img.height, 1);
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      }
    };
    img.src = props.imageDataUrl;
  }, [props.open, props.imageDataUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    if (rect && rect.w > 4 && rect.h > 4) {
      ctx.fillStyle = "rgba(9, 14, 26, 0.48)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.beginPath();
      ctx.rect(rect.x, rect.y, rect.w, rect.h);
      ctx.clip();
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      ctx.restore();
      ctx.strokeStyle = "#7c3aed";
      ctx.lineWidth = 2;
      ctx.strokeRect(rect.x, rect.y, rect.w, rect.h);
    }
  }, [rect]);

  if (!props.open || !props.imageDataUrl) return null;

  function toCanvasCoords(e: React.MouseEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const bounds = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(canvas.width, ((e.clientX - bounds.left) * canvas.width) / bounds.width)),
      y: Math.max(0, Math.min(canvas.height, ((e.clientY - bounds.top) * canvas.height) / bounds.height))
    };
  }

  function exportSelectedDataUrl(): string {
    const img = imgRef.current;
    const canvas = canvasRef.current;
    if (!img || !canvas || !rect || rect.w < 10 || rect.h < 10) {
      return props.imageDataUrl!;
    }
    const scaleX = img.naturalWidth / canvas.width;
    const scaleY = img.naturalHeight / canvas.height;
    const rawW = Math.max(1, Math.round(rect.w * scaleX));
    const rawH = Math.max(1, Math.round(rect.h * scaleY));
    const maxDim = 1440;
    const downScale = rawW > maxDim || rawH > maxDim ? Math.min(maxDim / rawW, maxDim / rawH) : 1;
    const cropCanvas = document.createElement("canvas");
    cropCanvas.width = Math.max(1, Math.round(rawW * downScale));
    cropCanvas.height = Math.max(1, Math.round(rawH * downScale));
    const ctx = cropCanvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(
        img,
        rect.x * scaleX,
        rect.y * scaleY,
        rect.w * scaleX,
        rect.h * scaleY,
        0,
        0,
        cropCanvas.width,
        cropCanvas.height
      );
    }
    const out = cropCanvas.toDataURL("image/png");
    cropCanvas.width = 0;
    cropCanvas.height = 0;
    return out;
  }

  async function handleOcr(useFull: boolean) {
    setBusy(true);
    try {
      const payload = useFull ? props.imageDataUrl! : exportSelectedDataUrl();
      await props.onRunOcr(payload);
      props.onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/65 backdrop-blur-sm overflow-hidden">
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-[880px] max-h-[calc(100dvh-1rem)] sm:max-h-[92vh] bg-[#16181e]/94 backdrop-blur-xl rounded-2xl sm:rounded-3xl shadow-[0_28px_70px_-18px_rgba(0,0,0,0.72)] ring-1 ring-white/12 text-white overflow-hidden flex flex-col"
      >
        <div className="px-3.5 py-3 sm:px-5 sm:py-3.5 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2 className="font-landing-display text-sm font-semibold text-white">
              Select Screen Region
            </h2>
            <p className="text-[11px] text-[#cbd5e1] truncate sm:whitespace-normal">
              Drag across the question area to crop before OCR or Vision attachment.
            </p>
          </div>
          <button
            type="button"
            onClick={props.onClose}
            aria-label="Close region cropper"
            className="p-2 rounded-xl bg-white/[0.06] text-[#cbd5e1] hover:text-white hover:bg-white/15 ring-1 ring-white/10 cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 p-2.5 sm:p-4 flex justify-center items-center bg-[#0f1116] overflow-auto">
          <canvas
            ref={canvasRef}
            onMouseDown={(e) => {
              const pt = toCanvasCoords(e);
              setStartPt(pt);
              setDragging(true);
              setRect({ x: pt.x, y: pt.y, w: 0, h: 0 });
            }}
            onMouseMove={(e) => {
              if (!dragging || !startPt) return;
              const pt = toCanvasCoords(e);
              setRect({
                x: Math.min(startPt.x, pt.x),
                y: Math.min(startPt.y, pt.y),
                w: Math.abs(pt.x - startPt.x),
                h: Math.abs(pt.y - startPt.y)
              });
            }}
            onMouseUp={() => setDragging(false)}
            onMouseLeave={() => setDragging(false)}
            className="max-w-full max-h-full rounded-xl ring-1 ring-white/15 cursor-crosshair"
          />
        </div>

        <div className="px-3.5 py-2.5 sm:px-5 sm:py-3 border-t border-white/10 bg-black/25 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setRect(null)}
            className="px-3 py-1.5 rounded-xl ring-1 ring-white/15 bg-white/[0.07] hover:bg-white/[0.14] text-xs font-medium text-[#e2e8f0] hover:text-white cursor-pointer transition-colors"
          >
            Reset Selection
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleOcr(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#a78bfa]/20 hover:bg-[#a78bfa]/30 ring-1 ring-[#a78bfa]/45 text-xs font-semibold text-[#e9d5ff] cursor-pointer transition-all"
            >
              <FileSearch className="w-3.5 h-3.5 text-[#c4b5fd]" />
              <span>Extract Text + Image</span>
            </button>

            <button
              type="button"
              disabled={busy || !rect || rect.w < 10}
              onClick={() => void handleOcr(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#a78bfa]/20 hover:bg-[#a78bfa]/30 ring-1 ring-[#a78bfa]/45 disabled:opacity-45 text-xs font-semibold text-[#e9d5ff] cursor-pointer transition-all"
            >
              <Crop className="w-3.5 h-3.5 text-[#c4b5fd]" />
              <span>Crop &amp; Extract Text</span>
            </button>

            <button
              type="button"
              onClick={() => {
                props.onAttachVisionImage(exportSelectedDataUrl());
                props.onClose();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-[#7c3aed] hover:bg-[#e11d48] text-xs font-semibold text-white shadow-[0_8px_20px_-6px_rgba(124,58,237,0.5)] cursor-pointer transition-all"
            >
              <Paperclip className="w-3.5 h-3.5" />
              <span>Attach Image + Text</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
