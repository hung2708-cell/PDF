import { ChevronLeft, ChevronRight, Crop, Eye, RotateCw } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import type { NormalizedCropBox, PageItem } from '../types';
import { detectContentCropBox, rotateCanvasOrImage } from '../utils/autoCrop';

interface CropPreviewPanelProps {
  pages: PageItem[];
  selectedIndex: number;
  autoCrop: boolean;
  cropPaddingMm: number;
  onSelectIndex: (index: number) => void;
  onRotatePage: (id: string) => void;
}

export const CropPreviewPanel: React.FC<CropPreviewPanelProps> = ({
  pages,
  selectedIndex,
  autoCrop,
  cropPaddingMm,
  onSelectIndex,
  onRotatePage,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [cropBox, setCropBox] = useState<NormalizedCropBox | null>(null);

  const page = pages[selectedIndex] ?? null;

  useEffect(() => {
    if (!page || !page.previewUrl) return;
    let cancelled = false;

    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const rotated = rotateCanvasOrImage(img, page.rotation);
      const box = autoCrop
        ? detectContentCropBox(rotated, cropPaddingMm)
        : { x: 0, y: 0, width: 1, height: 1 };

      setCropBox(box);

      const displayCanvas = canvasRef.current;
      if (!displayCanvas) return;

      displayCanvas.width = rotated.width;
      displayCanvas.height = rotated.height;
      const ctx = displayCanvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, rotated.width, rotated.height);
      ctx.drawImage(rotated, 0, 0);

      if (autoCrop) {
        const rx = box.x * rotated.width;
        const ry = box.y * rotated.height;
        const rw = box.width * rotated.width;
        const rh = box.height * rotated.height;

        // Shade trimmed margins outside the kept box
        ctx.fillStyle = 'rgba(15, 23, 42, 0.30)';
        // Top
        ctx.fillRect(0, 0, rotated.width, ry);
        // Bottom
        ctx.fillRect(0, ry + rh, rotated.width, rotated.height - (ry + rh));
        // Left
        ctx.fillRect(0, ry, rx, rh);
        // Right
        ctx.fillRect(rx + rw, ry, rotated.width - (rx + rw), rh);

        // Red dashed border around kept content
        ctx.save();
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = Math.max(2, Math.round(Math.max(rotated.width, rotated.height) / 220));
        const dashLen = Math.max(6, Math.round(ctx.lineWidth * 3));
        ctx.setLineDash([dashLen, Math.round(dashLen * 0.65)]);
        ctx.strokeRect(
          rx + ctx.lineWidth / 2,
          ry + ctx.lineWidth / 2,
          Math.max(1, rw - ctx.lineWidth),
          Math.max(1, rh - ctx.lineWidth)
        );
        ctx.restore();
      }
    };
    img.src = page.previewUrl;

    return () => {
      cancelled = true;
    };
  }, [page, autoCrop, cropPaddingMm]);

  if (!page) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs min-h-[280px]">
        <Eye className="h-9 w-9 text-slate-300 mb-2" />
        <p className="text-sm font-medium text-slate-600">Chưa có trang nào để xem trước</p>
        <p className="mt-1 text-xs text-slate-400">
          Hãy tải lên file PDF hoặc ảnh để xem khung cắt viền trực tiếp
        </p>
      </div>
    );
  }

  const keptAreaPercent = cropBox ? Math.round(cropBox.width * cropBox.height * 100) : 100;
  const trimmedPercent = Math.max(0, 100 - keptAreaPercent);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2 min-w-0">
          <Crop className="h-4 w-4 shrink-0 text-rose-500" />
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-slate-800 truncate">
              Xem trước vùng giữ lại (Trang {selectedIndex + 1}/{pages.length})
            </h3>
            <p className="text-[11px] text-slate-500 truncate" title={page.sourceFileName}>
              {page.sourceFileName}
              {page.kind === 'pdf' ? ` • Trang gốc ${page.pageNumber}` : ''}
              {page.rotation !== 0 ? ` • Xoay ${page.rotation}°` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onRotatePage(page.id)}
            title="Xoay trang 90°"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            <RotateCw className="h-3.5 w-3.5" />
            Xoay 90°
          </button>
          <button
            type="button"
            disabled={selectedIndex <= 0}
            onClick={() => onSelectIndex(selectedIndex - 1)}
            title="Trang trước"
            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={selectedIndex >= pages.length - 1}
            onClick={() => onSelectIndex(selectedIndex + 1)}
            title="Trang sau"
            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Canvas Preview */}
      <div className="relative flex items-center justify-center rounded-xl bg-slate-100/90 p-3 border border-slate-200/80 min-h-[260px] max-h-[420px] overflow-hidden">
        <canvas
          ref={canvasRef}
          className="max-h-[390px] max-w-full w-auto h-auto rounded shadow-sm object-contain bg-white"
        />
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        {autoCrop ? (
          <div className="flex items-center gap-2 text-slate-600">
            <span className="inline-block h-3 w-5 border-2 border-dashed border-rose-500 rounded-xs bg-white" />
            <span>Đường đứt nét đỏ: vùng nội dung sẽ giữ lại</span>
          </div>
        ) : (
          <span className="text-slate-500">Đang tắt tự động cắt viền (giữ nguyên toàn trang)</span>
        )}

        {autoCrop && (
          <span className="inline-flex items-center rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 border border-rose-200">
            {trimmedPercent > 0
              ? `Cắt bỏ ~${trimmedPercent}% viền thừa`
              : 'Nội dung đã sát viền'}
          </span>
        )}
      </div>
    </div>
  );
};
