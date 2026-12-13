import { CheckCircle2, Download, FileCheck2, Info } from 'lucide-react';
import React from 'react';
import type { ProcessResult } from '../types';
import { formatBytes } from '../utils/format';

interface ResultCardProps {
  result: ProcessResult;
}

export const ResultCard: React.FC<ResultCardProps> = ({ result }) => {
  const reduced = result.savedPercent > 0.1;
  const increased = result.savedPercent < -0.1;

  return (
    <div className="rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/50 p-5 shadow-sm">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Hoàn tất! File PDF đã sẵn sàng tải xuống
            </h3>
            <p className="mt-0.5 flex items-center gap-1.5 text-sm text-slate-600">
              <FileCheck2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span className="font-medium text-slate-800 break-all">{result.fileName}</span>
              <span className="text-xs text-slate-500">({result.pageCount} trang)</span>
            </p>
          </div>
        </div>

        <a
          href={result.url}
          download={result.fileName}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.99]"
        >
          <Download className="h-4 w-4" />
          Tải file PDF kết quả
        </a>
      </div>

      {/* Metrics */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-3">
          <div className="text-xs font-medium text-slate-500">Dung lượng gốc</div>
          <div className="mt-1 text-lg font-bold text-slate-800">
            {formatBytes(result.originalSize)}
          </div>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-white px-4 py-3">
          <div className="text-xs font-medium text-slate-500">Dung lượng sau xử lý</div>
          <div className="mt-1 text-lg font-bold text-emerald-700">
            {formatBytes(result.finalSize)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-3">
          <div className="text-xs font-medium text-slate-500">Tiết kiệm được</div>
          <div
            className={`mt-1 text-lg font-bold ${
              reduced
                ? 'text-emerald-600'
                : increased
                ? 'text-amber-600'
                : 'text-slate-700'
            }`}
          >
            {reduced
              ? `Giảm ${result.savedPercent.toFixed(1)}%`
              : increased
              ? `Tăng ${Math.abs(result.savedPercent).toFixed(1)}%`
              : 'Không đổi'}
          </div>
        </div>
      </div>

      {increased && (
        <div className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 border border-amber-200">
          <Info className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
          <span>
            File gốc đã được nén rất chặt. Để giảm dung lượng thêm nữa, bạn có thể chọn mức{' '}
            <strong>Cân bằng (150–200 DPI)</strong> hoặc <strong>Siêu nhẹ</strong>.
          </span>
        </div>
      )}
    </div>
  );
};
