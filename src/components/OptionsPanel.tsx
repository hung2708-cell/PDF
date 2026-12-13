import { Crop, Maximize2, Sliders, Sparkles } from 'lucide-react';
import React from 'react';
import type {
  CompressionLevel,
  OrientationMode,
  ProcessOptions,
  StandardPageSize,
} from '../types';

interface OptionsPanelProps {
  options: ProcessOptions;
  disabled: boolean;
  onChange: (updater: (prev: ProcessOptions) => ProcessOptions) => void;
}

export const OptionsPanel: React.FC<OptionsPanelProps> = ({
  options,
  disabled,
  onChange,
}) => {
  return (
    <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
        <Sliders className="h-5 w-5 text-indigo-600" />
        <h2 className="text-base font-semibold text-slate-800">
          Cấu hình cắt viền, khổ giấy & nén
        </h2>
      </div>

      {/* 1. Auto-Crop Whitespace / Borders */}
      <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Crop className="h-4 w-4 text-rose-500 shrink-0" />
            <div>
              <div className="text-sm font-semibold text-slate-800">
                Tự động cắt bỏ viền thừa
              </div>
              <div className="text-[11px] text-slate-500">
                Nhận diện và loại bỏ viền trắng hoặc viền đen scan
              </div>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={options.autoCrop}
            disabled={disabled}
            onClick={() => onChange((prev) => ({ ...prev, autoCrop: !prev.autoCrop }))}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none disabled:opacity-50 ${
              options.autoCrop ? 'bg-indigo-600' : 'bg-slate-300'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition duration-200 ${
                options.autoCrop ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        {options.autoCrop && (
          <div className="pt-2 border-t border-slate-200/70">
            <div className="flex items-center justify-between text-xs font-medium text-slate-700">
              <span>Độ nhạy cắt viền (lề an toàn)</span>
              <span className="rounded bg-indigo-100 px-2 py-0.5 font-semibold text-indigo-700">
                {options.cropPaddingMm === 0
                  ? 'Cắt sát (0 mm)'
                  : `Chừa lề ${options.cropPaddingMm} mm`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={10}
              step={1}
              disabled={disabled}
              value={options.cropPaddingMm}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  cropPaddingMm: Number(e.target.value),
                }))
              }
              className="mt-2 w-full accent-indigo-600 cursor-pointer"
            />
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>0mm (Cắt sát chữ)</span>
              <span>5mm (Tiêu chuẩn)</span>
              <span>10mm (Lề rộng)</span>
            </div>
          </div>
        )}
      </div>

      {/* 2. Fit to Standard Page Size */}
      <div className="space-y-3">
        <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
          <Maximize2 className="h-3.5 w-3.5 text-indigo-500" />
          Chuẩn hóa vừa khít khổ giấy
        </label>

        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { id: 'a4', label: 'Khổ A4 (Mặc định)', desc: '210 × 297 mm' },
              { id: 'a5', label: 'Khổ A5', desc: '148 × 210 mm' },
              { id: 'letter', label: 'Khổ Letter', desc: '216 × 279 mm' },
              { id: 'cropped_original', label: 'Giữ kích thước cắt', desc: 'Không ép khổ giấy' },
            ] as { id: StandardPageSize; label: string; desc: string }[]
          ).map((sz) => {
            const active = options.pageSize === sz.id;
            return (
              <button
                key={sz.id}
                type="button"
                disabled={disabled}
                onClick={() => onChange((prev) => ({ ...prev, pageSize: sz.id }))}
                className={`rounded-xl border p-2.5 text-left transition cursor-pointer disabled:opacity-50 ${
                  active
                    ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500'
                    : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <div
                  className={`text-xs font-semibold ${
                    active ? 'text-indigo-950' : 'text-slate-700'
                  }`}
                >
                  {sz.label}
                </div>
                <div className="text-[11px] text-slate-500">{sz.desc}</div>
              </button>
            );
          })}
        </div>

        {options.pageSize !== 'cropped_original' && (
          <div className="space-y-1.5 pt-1">
            <label className="block text-xs font-medium text-slate-600">Chiều trang giấy</label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'auto', label: 'Tự động (Dọc / Ngang)' },
                  { id: 'portrait', label: 'Ép tất cả về khổ Dọc' },
                ] as { id: OrientationMode; label: string }[]
              ).map((ori) => (
                <button
                  key={ori.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => onChange((prev) => ({ ...prev, orientation: ori.id }))}
                  className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition cursor-pointer ${
                    options.orientation === ori.id
                      ? 'border-indigo-500 bg-indigo-50/60 text-indigo-800'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {ori.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 3. Smart Compression */}
      <div className="space-y-2">
        <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
          <Sparkles className="h-3.5 w-3.5 text-amber-500" />
          Nén thông minh giữ độ nét
        </label>
        <div className="grid grid-cols-1 gap-2">
          {(
            [
              {
                id: 'max_quality',
                label: 'Giữ nét tối đa (ưu tiên văn bản rõ)',
                desc: '220 DPI • Chất lượng 92% (giữ vector gốc nếu không cắt viền)',
              },
              {
                id: 'balanced',
                label: 'Cân bằng (150–200 DPI)',
                desc: '175 DPI • Chất lượng 84% — chữ sắc nét, giảm dung lượng tốt',
              },
              {
                id: 'ultra_light',
                label: 'Siêu nhẹ',
                desc: '115 DPI • Chất lượng 68% — tối ưu gửi qua mạng/email',
              },
            ] as { id: CompressionLevel; label: string; desc: string }[]
          ).map((preset) => {
            const active = options.compression === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                disabled={disabled}
                onClick={() => onChange((prev) => ({ ...prev, compression: preset.id }))}
                className={`rounded-xl border p-2.5 text-left transition-all cursor-pointer disabled:cursor-not-allowed ${
                  active
                    ? 'border-indigo-500 bg-indigo-50/70 ring-1 ring-indigo-500'
                    : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <div
                  className={`text-sm font-medium ${
                    active ? 'text-indigo-950' : 'text-slate-700'
                  }`}
                >
                  {preset.label}
                </div>
                <div className="mt-0.5 text-xs text-slate-500">{preset.desc}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Output File Name */}
      <div className="space-y-1.5">
        <label
          htmlFor="output-name"
          className="block text-xs font-semibold uppercase tracking-wider text-slate-500"
        >
          Tên file PDF đầu ra
        </label>
        <input
          id="output-name"
          type="text"
          disabled={disabled}
          value={options.outputFileName}
          onChange={(e) => onChange((prev) => ({ ...prev, outputFileName: e.target.value }))}
          placeholder="tai_lieu_chuan_hoa"
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-100"
        />
      </div>
    </div>
  );
};
