import {
  AlertTriangle,
  FilePlus2,
  Files,
  Loader2,
  Play,
  ShieldCheck,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CropPreviewPanel } from './components/CropPreviewPanel';
import { FileListItem } from './components/FileListItem';
import { OptionsPanel } from './components/OptionsPanel';
import { ResultCard } from './components/ResultCard';
import type {
  PageItem,
  ProcessOptions,
  ProcessProgress,
  ProcessResult,
  RotationAngle,
  SourceFileRecord,
} from './types';
import { inspectFileToPages } from './utils/fileInspector';
import { formatBytes } from './utils/format';
import { processPagesToPdf } from './utils/processor';

const DEFAULT_OPTIONS: ProcessOptions = {
  autoCrop: true,
  cropPaddingMm: 5,
  pageSize: 'a4',
  orientation: 'auto',
  compression: 'balanced',
  outputFileName: 'tai_lieu_chuan_hoa',
};

export function App() {
  const [sourceFiles, setSourceFiles] = useState<SourceFileRecord[]>([]);
  const [pages, setPages] = useState<PageItem[]>([]);
  const [selectedPageIndex, setSelectedPageIndex] = useState<number>(0);
  const [options, setOptions] = useState<ProcessOptions>(DEFAULT_OPTIONS);

  const [errors, setErrors] = useState<string[]>([]);
  const [inspectStatus, setInspectStatus] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<ProcessProgress | null>(null);
  const [result, setResult] = useState<ProcessResult | null>(null);
  const [isDropActive, setIsDropActive] = useState(false);

  // Drag-and-drop reorder state
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (result?.url) {
        URL.revokeObjectURL(result.url);
      }
    };
  }, [result]);

  const clearResult = useCallback(() => {
    setResult((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
  }, []);

  const handleIncomingFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const incoming = Array.from(fileList);
      if (incoming.length === 0) return;

      setInspectStatus('Đang kiểm tra và tách trang...');
      clearResult();
      const newErrors: string[] = [];
      const newSources: SourceFileRecord[] = [];
      const newPages: PageItem[] = [];

      for (const file of incoming) {
        try {
          const inspected = await inspectFileToPages(file, (msg) => setInspectStatus(msg));
          newSources.push(inspected.sourceRecord);
          newPages.push(...inspected.pages);
        } catch (err) {
          const msg =
            err instanceof Error ? err.message : `Không thể đọc file "${file.name}".`;
          newErrors.push(msg);
        }
      }

      if (newSources.length > 0) {
        setSourceFiles((prev) => [...prev, ...newSources]);
      }
      if (newPages.length > 0) {
        setPages((prev) => {
          const merged = [...prev, ...newPages];
          if (prev.length === 0) setSelectedPageIndex(0);
          return merged;
        });
      }
      if (newErrors.length > 0) {
        setErrors((prev) => [...prev, ...newErrors]);
      }
      setInspectStatus(null);
    },
    [clearResult]
  );

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      void handleIncomingFiles(e.target.files);
      e.target.value = '';
    }
  };

  const handleDropzoneDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDropActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleIncomingFiles(e.dataTransfer.files);
    }
  };

  const handleMove = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= pages.length || fromIndex === toIndex) return;
    clearResult();
    setPages((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
    if (selectedPageIndex === fromIndex) {
      setSelectedPageIndex(toIndex);
    }
  };

  const handleDragEnd = () => {
    if (dragIndex !== null && dragOverIndex !== null && dragIndex !== dragOverIndex) {
      handleMove(dragIndex, dragOverIndex);
    }
    setDragIndex(null);
    setDragOverIndex(null);
  };

  const handleRotatePage = (id: string) => {
    clearResult();
    setPages((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        const nextRot = ((p.rotation + 90) % 360) as RotationAngle;
        return { ...p, rotation: nextRot };
      })
    );
  };

  const handleRemovePage = (id: string) => {
    clearResult();
    setPages((prev) => {
      const targetIdx = prev.findIndex((p) => p.id === id);
      const target = prev[targetIdx];
      if (target?.kind === 'image' && target.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(target.previewUrl);
      }
      const next = prev.filter((p) => p.id !== id);
      if (selectedPageIndex >= next.length) {
        setSelectedPageIndex(Math.max(0, next.length - 1));
      }
      return next;
    });
  };

  const handleClearAll = () => {
    clearResult();
    pages.forEach((p) => {
      if (p.kind === 'image' && p.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(p.previewUrl);
      }
    });
    setSourceFiles([]);
    setPages([]);
    setSelectedPageIndex(0);
    setErrors([]);
    setProgress(null);
  };

  const handleProcess = async () => {
    if (pages.length === 0 || isProcessing) return;

    setErrors([]);
    clearResult();
    setIsProcessing(true);
    setProgress({ percent: 2, message: 'Đang chuẩn bị xử lý các trang...' });

    try {
      const res = await processPagesToPdf(pages, sourceFiles, options, (p) => {
        setProgress(p);
      });
      setResult(res);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Đã xảy ra lỗi trong quá trình xử lý file.';
      setErrors([msg]);
    } finally {
      setIsProcessing(false);
    }
  };

  const activeSourceIds = new Set(pages.map((p) => p.sourceFileId));
  const totalOriginalSize = sourceFiles
    .filter((sf) => activeSourceIds.has(sf.id))
    .reduce((sum, sf) => sum + sf.size, 0);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-xs">
              <Files className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                Gộp, Cắt Viền & Chuẩn Hóa PDF / Ảnh
              </h1>
              <p className="text-xs text-slate-500">
                Tự động cắt bỏ khoảng trắng thừa, chuẩn hóa khổ giấy A4/A5/Letter và nén giữ nét
              </p>
            </div>
          </div>

          <div className="inline-flex items-center gap-1.5 self-start rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 sm:self-auto">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>100% xử lý trên trình duyệt — Bảo mật tuyệt đối</span>
          </div>
        </div>
      </header>

      {/* Main */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
        {/* Error Alerts */}
        {errors.length > 0 && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-rose-900 shadow-xs">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                <div className="space-y-1 text-sm">
                  <div className="font-semibold">Phát hiện lỗi khi đọc hoặc xử lý file:</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-xs sm:text-sm text-rose-800">
                    {errors.map((err, idx) => (
                      <li key={idx}>{err}</li>
                    ))}
                  </ul>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setErrors([])}
                className="rounded-lg p-1 text-rose-500 hover:bg-rose-100 cursor-pointer"
                title="Đóng thông báo"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Hidden File Input */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
          onChange={handleFileInputChange}
          className="hidden"
        />

        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!isProcessing && e.dataTransfer.types.includes('Files')) {
              setIsDropActive(true);
            }
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setIsDropActive(false);
          }}
          onDrop={handleDropzoneDrop}
          onClick={() => !isProcessing && !inspectStatus && fileInputRef.current?.click()}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-6 text-center transition-all ${
            isDropActive
              ? 'border-indigo-500 bg-indigo-50/80 scale-[1.003]'
              : 'border-slate-300 bg-white hover:border-indigo-400 hover:bg-slate-50/70'
          } ${isProcessing || inspectStatus ? 'pointer-events-none opacity-65' : ''}`}
        >
          <div className="flex flex-col sm:flex-row items-center gap-4">
            <div
              className={`flex h-12 w-12 items-center justify-center rounded-2xl ${
                isDropActive ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-100 text-slate-500'
              }`}
            >
              {inspectStatus ? (
                <Loader2 className="h-6 w-6 animate-spin text-indigo-600" />
              ) : (
                <UploadCloud className="h-6 w-6" />
              )}
            </div>
            <div className="text-center sm:text-left">
              <p className="text-sm font-semibold text-slate-800 sm:text-base">
                {inspectStatus || 'Kéo thả nhiều file PDF, JPG, JPEG, PNG vào đây (có thể trộn lẫn)'}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Mỗi trang PDF và ảnh sẽ hiển thị riêng để bạn sắp xếp, xoay 90° và xem trước vùng cắt viền
              </p>
            </div>
            <button
              type="button"
              disabled={isProcessing || Boolean(inspectStatus)}
              onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700 cursor-pointer"
            >
              <FilePlus2 className="h-4 w-4" />
              Chọn file
            </button>
          </div>
        </div>

        {/* Result Card (when ready) */}
        {result && <ResultCard result={result} />}

        {/* Main 12-col workspace */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left 7 cols: Page List + Live Crop Preview */}
          <div className="space-y-5 lg:col-span-7">
            {/* Live Crop Preview */}
            <CropPreviewPanel
              pages={pages}
              selectedIndex={selectedPageIndex}
              autoCrop={options.autoCrop}
              cropPaddingMm={options.cropPaddingMm}
              onSelectIndex={(idx) => setSelectedPageIndex(idx)}
              onRotatePage={handleRotatePage}
            />

            {/* Page List */}
            {pages.length > 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-800">
                      Danh sách các trang ({pages.length} trang)
                    </h2>
                    <p className="text-xs text-slate-500">
                      Tổng dung lượng gốc: <strong className="text-slate-700">{formatBytes(totalOriginalSize)}</strong> • Bấm vào trang để xem khung cắt đỏ
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                    >
                      <FilePlus2 className="h-3.5 w-3.5" />
                      Thêm file
                    </button>
                    <button
                      type="button"
                      disabled={isProcessing}
                      onClick={handleClearAll}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Xóa tất cả
                    </button>
                  </div>
                </div>

                <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                  {pages.map((item, idx) => (
                    <FileListItem
                      key={item.id}
                      item={item}
                      index={idx}
                      total={pages.length}
                      isSelected={selectedPageIndex === idx}
                      isDragging={dragIndex === idx}
                      isDragOver={dragOverIndex === idx && dragIndex !== idx}
                      disabled={isProcessing}
                      onSelect={(i) => setSelectedPageIndex(i)}
                      onDragStart={(i) => setDragIndex(i)}
                      onDragEnter={(i) => setDragOverIndex(i)}
                      onDragEnd={handleDragEnd}
                      onMoveUp={(i) => handleMove(i, i - 1)}
                      onMoveDown={(i) => handleMove(i, i + 1)}
                      onRotate={handleRotatePage}
                      onRemove={handleRemovePage}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right 5 cols: Options + Progress + Action Button */}
          <div className="space-y-4 lg:col-span-5">
            <OptionsPanel
              options={options}
              disabled={isProcessing}
              onChange={(updater) => {
                clearResult();
                setOptions(updater);
              }}
            />

            {/* Progress Bar */}
            {isProcessing && progress && (
              <div className="rounded-2xl border border-indigo-200 bg-white p-4 shadow-xs space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-indigo-900">
                  <span className="truncate pr-2">{progress.message}</span>
                  <span className="shrink-0">{progress.percent}%</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-indigo-100">
                  <div
                    className="h-full rounded-full bg-indigo-600 transition-all duration-200"
                    style={{ width: `${progress.percent}%` }}
                  />
                </div>
              </div>
            )}

            {/* Primary Action Button */}
            <button
              type="button"
              disabled={pages.length === 0 || isProcessing || Boolean(inspectStatus)}
              onClick={handleProcess}
              className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-indigo-600 px-6 py-4 text-base font-bold text-white shadow-sm transition hover:bg-indigo-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500 cursor-pointer"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" />
                  Đang xử lý ({progress?.percent ?? 0}%)...
                </>
              ) : (
                <>
                  <Play className="h-5 w-5 fill-current" />
                  Xuất PDF đã cắt & chuẩn hóa ({pages.length} trang)
                </>
              )}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;
