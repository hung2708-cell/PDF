import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import type {
  CompressionLevel,
  PageItem,
  ProcessOptions,
  ProcessProgress,
  ProcessResult,
  SourceFileRecord,
  StandardPageSize,
} from '../types';
import {
  cropCanvasByNormalizedBox,
  detectContentCropBox,
  rotateCanvasOrImage,
} from './autoCrop';

const PAGE_DIMENSIONS_PT: Record<Exclude<StandardPageSize, 'cropped_original'>, [number, number]> = {
  a4: [595.28, 841.89],
  a5: [419.53, 595.28],
  letter: [612, 792],
};

function getCompressionParams(level: CompressionLevel): {
  dpi: number;
  quality: number;
  maxImageSide: number;
} {
  switch (level) {
    case 'max_quality':
      return { dpi: 220, quality: 0.92, maxImageSide: 3200 };
    case 'balanced':
      return { dpi: 175, quality: 0.84, maxImageSide: 2100 };
    case 'ultra_light':
      return { dpi: 115, quality: 0.68, maxImageSide: 1350 };
  }
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Không thể giải mã hình ảnh "${file.name}".`));
    };
    img.src = url;
  });
}

function canvasToJpegBytes(canvas: HTMLCanvasElement, quality: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          reject(new Error('Không thể xuất dữ liệu ảnh từ Canvas trình duyệt.'));
          return;
        }
        const buf = await blob.arrayBuffer();
        resolve(new Uint8Array(buf));
      },
      'image/jpeg',
      quality
    );
  });
}

function computeTargetPageRect(
  contentW: number,
  contentH: number,
  options: ProcessOptions,
  dpi: number
): { pageW: number; pageH: number; x: number; y: number; drawW: number; drawH: number } {
  if (options.pageSize === 'cropped_original') {
    let ptW = contentW * (72 / dpi);
    let ptH = contentH * (72 / dpi);
    const maxPdfDim = 14000;
    if (Math.max(ptW, ptH) > maxPdfDim) {
      const clamp = maxPdfDim / Math.max(ptW, ptH);
      ptW *= clamp;
      ptH *= clamp;
    }
    return { pageW: ptW, pageH: ptH, x: 0, y: 0, drawW: ptW, drawH: ptH };
  }

  const [baseW, baseH] = PAGE_DIMENSIONS_PT[options.pageSize];
  const isLandscape = options.orientation === 'auto' && contentW > contentH;
  const pageW = isLandscape ? baseH : baseW;
  const pageH = isLandscape ? baseW : baseH;

  const scale = Math.min(pageW / contentW, pageH / contentH);
  const drawW = contentW * scale;
  const drawH = contentH * scale;
  const x = (pageW - drawW) / 2;
  const y = (pageH - drawH) / 2;

  return { pageW, pageH, x, y, drawW, drawH };
}

function downscaleCanvasIfNeeded(canvas: HTMLCanvasElement, maxSide: number): HTMLCanvasElement {
  const maxDim = Math.max(canvas.width, canvas.height);
  if (maxDim <= maxSide) return canvas;

  const ratio = maxSide / maxDim;
  const targetW = Math.max(1, Math.round(canvas.width * ratio));
  const targetH = Math.max(1, Math.round(canvas.height * ratio));

  const out = document.createElement('canvas');
  out.width = targetW;
  out.height = targetH;
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(canvas, 0, 0, targetW, targetH);
  }
  return out;
}

export async function processPagesToPdf(
  pages: PageItem[],
  sourceFiles: SourceFileRecord[],
  options: ProcessOptions,
  onProgress: (p: ProcessProgress) => void
): Promise<ProcessResult> {
  if (pages.length === 0) {
    throw new Error('Vui lòng thêm ít nhất 1 trang hoặc ảnh để xử lý.');
  }

  const outPdf = await PDFDocument.create();
  const { dpi, quality, maxImageSide } = getCompressionParams(options.compression);

  // Cache parsed PDF documents per sourceFileId
  const pdfJsCache = new Map<
    string,
    { doc: pdfjsLib.PDFDocumentProxy; task: pdfjsLib.PDFDocumentLoadingTask }
  >();
  const pdfLibCache = new Map<string, PDFDocument>();

  try {
    for (let i = 0; i < pages.length; i++) {
      const item = pages[i];
      const percent = Math.round((i / pages.length) * 88);
      onProgress({
        percent,
        message: `Đang xử lý trang ${i + 1}/${pages.length}: ${item.sourceFileName}${
          item.kind === 'pdf' ? ` (tr.${item.pageNumber})` : ''
        }...`,
      });

      // Fast lossless vector path for PDFs when autoCrop is OFF, max_quality is selected, and rotation is 0
      if (
        item.kind === 'pdf' &&
        !options.autoCrop &&
        options.compression === 'max_quality' &&
        item.rotation === 0
      ) {
        let srcDoc = pdfLibCache.get(item.sourceFileId);
        if (!srcDoc) {
          const bytes = new Uint8Array(await item.file.arrayBuffer());
          srcDoc = await PDFDocument.load(bytes, { ignoreEncryption: false });
          pdfLibCache.set(item.sourceFileId, srcDoc);
        }

        const srcPage = srcDoc.getPage(item.pageNumber - 1);
        const { width: pw, height: ph } = srcPage.getSize();

        if (options.pageSize === 'cropped_original') {
          const [copied] = await outPdf.copyPages(srcDoc, [item.pageNumber - 1]);
          outPdf.addPage(copied);
        } else {
          const [embedded] = await outPdf.embedPages([srcPage]);
          const rect = computeTargetPageRect(pw, ph, options, 72);
          const newPage = outPdf.addPage([rect.pageW, rect.pageH]);
          newPage.drawPage(embedded, {
            x: rect.x,
            y: rect.y,
            width: rect.drawW,
            height: rect.drawH,
          });
        }

        await new Promise((r) => setTimeout(r, 0));
        continue;
      }

      // Raster / Auto-Crop / Rotate / Compress path
      let workingCanvas: HTMLCanvasElement;

      if (item.kind === 'image') {
        const img = await loadImageElement(item.file);
        workingCanvas = rotateCanvasOrImage(img, item.rotation);
      } else {
        let cached = pdfJsCache.get(item.sourceFileId);
        if (!cached) {
          const bytes = new Uint8Array(await item.file.arrayBuffer());
          const task = pdfjsLib.getDocument({ data: bytes });
          const doc = await task.promise;
          cached = { doc, task };
          pdfJsCache.set(item.sourceFileId, cached);
        }

        const page = await cached.doc.getPage(item.pageNumber);
        const scale = dpi / 72;
        const viewport = page.getViewport({ scale });

        const rawCanvas = document.createElement('canvas');
        rawCanvas.width = Math.max(1, Math.floor(viewport.width));
        rawCanvas.height = Math.max(1, Math.floor(viewport.height));
        const ctx = rawCanvas.getContext('2d');
        if (!ctx) {
          throw new Error('Không thể khởi tạo Canvas 2D để xử lý trang PDF.');
        }

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, rawCanvas.width, rawCanvas.height);
        await page.render({ canvas: rawCanvas, canvasContext: ctx, viewport }).promise;

        workingCanvas =
          item.rotation === 0 ? rawCanvas : rotateCanvasOrImage(rawCanvas, item.rotation);
        if (item.rotation !== 0) {
          rawCanvas.width = 0;
          rawCanvas.height = 0;
        }
      }

      // Auto-Crop whitespace & dark borders
      if (options.autoCrop) {
        const cropBox = detectContentCropBox(workingCanvas, options.cropPaddingMm);
        const cropped = cropCanvasByNormalizedBox(workingCanvas, cropBox);
        workingCanvas.width = 0;
        workingCanvas.height = 0;
        workingCanvas = cropped;
      }

      // Downscale oversized images according to compression level
      const finalCanvas = downscaleCanvasIfNeeded(workingCanvas, maxImageSide);
      if (finalCanvas !== workingCanvas) {
        workingCanvas.width = 0;
        workingCanvas.height = 0;
      }

      const jpgBytes = await canvasToJpegBytes(finalCanvas, quality);
      const embeddedJpg = await outPdf.embedJpg(jpgBytes);

      const rect = computeTargetPageRect(
        finalCanvas.width,
        finalCanvas.height,
        options,
        item.kind === 'pdf' ? dpi : 96
      );

      const outPage = outPdf.addPage([rect.pageW, rect.pageH]);
      outPage.drawImage(embeddedJpg, {
        x: rect.x,
        y: rect.y,
        width: rect.drawW,
        height: rect.drawH,
      });

      finalCanvas.width = 0;
      finalCanvas.height = 0;
      await new Promise((r) => setTimeout(r, 0));
    }
  } finally {
    for (const { task } of pdfJsCache.values()) {
      await task.destroy().catch(() => {});
    }
  }

  onProgress({ percent: 93, message: 'Đang đóng gói và tối ưu file PDF kết quả...' });
  const finalBytes = await outPdf.save({ useObjectStreams: true });
  const blob = new Blob([new Uint8Array(finalBytes)], { type: 'application/pdf' });

  // Calculate original size from unique source files that have at least 1 page remaining
  const activeSourceIds = new Set(pages.map((p) => p.sourceFileId));
  const originalSize = sourceFiles
    .filter((sf) => activeSourceIds.has(sf.id))
    .reduce((sum, sf) => sum + sf.size, 0);

  const finalSize = blob.size;
  const savedPercent = originalSize > 0 ? ((originalSize - finalSize) / originalSize) * 100 : 0;

  const baseName = options.outputFileName.trim() || 'tai_lieu_chuan_hoa';
  const fileName = baseName.toLowerCase().endsWith('.pdf') ? baseName : `${baseName}.pdf`;

  onProgress({ percent: 100, message: 'Hoàn tất!' });

  return {
    blob,
    url: URL.createObjectURL(blob),
    fileName,
    originalSize,
    finalSize,
    savedPercent,
    pageCount: outPdf.getPageCount(),
  };
}
