import * as pdfjsLib from 'pdfjs-dist';
import type { PageItem, SourceFileRecord } from '../types';
import { generateId, getFileExtension } from './format';

// Configure pdf.js worker locally from bundled asset (100% client-side, offline-safe)
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png']);
const PDF_EXTENSIONS = new Set(['pdf']);

export function detectFileKind(file: File): 'pdf' | 'image' | null {
  const ext = getFileExtension(file.name);
  if (file.type === 'application/pdf' || PDF_EXTENSIONS.has(ext)) {
    return 'pdf';
  }
  if (
    file.type === 'image/jpeg' ||
    file.type === 'image/jpg' ||
    file.type === 'image/png' ||
    IMAGE_EXTENSIONS.has(ext)
  ) {
    return 'image';
  }
  return null;
}

function loadImageElement(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new Error('Không thể đọc file ảnh. File có thể bị hỏng hoặc sai định dạng.'));
    img.src = url;
  });
}

export interface InspectedFileResult {
  sourceRecord: SourceFileRecord;
  pages: PageItem[];
}

export async function inspectFileToPages(
  file: File,
  onStatus?: (msg: string) => void
): Promise<InspectedFileResult> {
  if (file.size === 0) {
    throw new Error(`File "${file.name}" có dung lượng 0 byte (file rỗng hoặc bị hỏng).`);
  }

  const kind = detectFileKind(file);
  if (!kind) {
    throw new Error(
      `File "${file.name}" không được hỗ trợ. Chỉ chấp nhận PDF, JPG, JPEG hoặc PNG.`
    );
  }

  const sourceFileId = generateId();

  if (kind === 'image') {
    onStatus?.(`Đang đọc ảnh "${file.name}"...`);
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await loadImageElement(objectUrl);
      const origW = img.naturalWidth;
      const origH = img.naturalHeight;

      // Create a crisp preview image capped at 900px max side for fast live crop preview
      const maxPreview = 900;
      let prevW = origW;
      let prevH = origH;
      let previewUrl = objectUrl;

      if (Math.max(origW, origH) > maxPreview) {
        const ratio = maxPreview / Math.max(origW, origH);
        prevW = Math.max(1, Math.round(origW * ratio));
        prevH = Math.max(1, Math.round(origH * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = prevW;
        canvas.height = prevH;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, prevW, prevH);
          ctx.drawImage(img, 0, 0, prevW, prevH);
          previewUrl = canvas.toDataURL('image/jpeg', 0.85);
        }
        URL.revokeObjectURL(objectUrl);
      }

      const sourceRecord: SourceFileRecord = {
        id: sourceFileId,
        file,
        name: file.name,
        size: file.size,
        kind: 'image',
        pageCount: 1,
      };

      const pageItem: PageItem = {
        id: generateId(),
        sourceFileId,
        sourceFileName: file.name,
        kind: 'image',
        pageNumber: 1,
        totalSourcePages: 1,
        file,
        mimeType:
          file.type || (getFileExtension(file.name) === 'png' ? 'image/png' : 'image/jpeg'),
        rotation: 0,
        previewUrl,
        previewWidth: prevW,
        previewHeight: prevH,
      };

      return { sourceRecord, pages: [pageItem] };
    } catch (err) {
      URL.revokeObjectURL(objectUrl);
      const message = err instanceof Error ? err.message : 'File ảnh bị hỏng.';
      throw new Error(`Lỗi đọc "${file.name}": ${message}`);
    }
  }

  // PDF inspection: extract every page as a PageItem with crisp preview
  const buffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });

  try {
    const pdf = await loadingTask.promise;
    const numPages = pdf.numPages;
    if (numPages < 1) {
      throw new Error('File PDF không có trang nào.');
    }

    const pages: PageItem[] = [];

    for (let pageNum = 1; pageNum <= numPages; pageNum++) {
      onStatus?.(`Đang đọc "${file.name}" (trang ${pageNum}/${numPages})...`);
      const page = await pdf.getPage(pageNum);
      const baseVp = page.getViewport({ scale: 1 });
      const targetMaxSide = 760;
      const scale = Math.min(1.5, targetMaxSide / Math.max(baseVp.width, baseVp.height));
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d');

      let previewUrl = '';
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvas, canvasContext: ctx, viewport }).promise;
        previewUrl = canvas.toDataURL('image/jpeg', 0.82);
      }

      pages.push({
        id: generateId(),
        sourceFileId,
        sourceFileName: file.name,
        kind: 'pdf',
        pageNumber: pageNum,
        totalSourcePages: numPages,
        file,
        mimeType: 'application/pdf',
        rotation: 0,
        previewUrl,
        previewWidth: canvas.width,
        previewHeight: canvas.height,
      });

      canvas.width = 0;
      canvas.height = 0;
      await new Promise((r) => setTimeout(r, 0));
    }

    await loadingTask.destroy();

    const sourceRecord: SourceFileRecord = {
      id: sourceFileId,
      file,
      name: file.name,
      size: file.size,
      kind: 'pdf',
      pageCount: numPages,
    };

    return { sourceRecord, pages };
  } catch (err: unknown) {
    const e = err as { name?: string; message?: string };
    if (e?.name === 'PasswordException') {
      throw new Error(
        `File "${file.name}" có mật khẩu bảo vệ. Vui lòng gỡ mật khẩu trước khi tải lên.`
      );
    }
    if (e?.name === 'InvalidPDFException') {
      throw new Error(
        `File "${file.name}" bị hỏng hoặc không phải định dạng PDF hợp lệ.`
      );
    }
    throw new Error(
      `Không thể đọc file PDF "${file.name}": ${e?.message || 'File bị lỗi hoặc không hợp lệ.'}`
    );
  }
}
