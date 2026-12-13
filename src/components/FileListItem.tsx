import {
  ArrowDown,
  ArrowUp,
  FileText,
  GripVertical,
  Image as ImageIcon,
  RotateCw,
  Trash2,
} from 'lucide-react';
import React from 'react';
import type { PageItem } from '../types';

interface FileListItemProps {
  item: PageItem;
  index: number;
  total: number;
  isSelected: boolean;
  isDragging: boolean;
  isDragOver: boolean;
  disabled: boolean;
  onSelect: (index: number) => void;
  onDragStart: (index: number) => void;
  onDragEnter: (index: number) => void;
  onDragEnd: () => void;
  onMoveUp: (index: number) => void;
  onMoveDown: (index: number) => void;
  onRotate: (id: string) => void;
  onRemove: (id: string) => void;
}

export const FileListItem: React.FC<FileListItemProps> = ({
  item,
  index,
  total,
  isSelected,
  isDragging,
  isDragOver,
  disabled,
  onSelect,
  onDragStart,
  onDragEnter,
  onDragEnd,
  onMoveUp,
  onMoveDown,
  onRotate,
  onRemove,
}) => {
  return (
    <div
      draggable={!disabled}
      onClick={() => onSelect(index)}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(index));
        onDragStart(index);
      }}
      onDragEnter={(e) => {
        e.preventDefault();
        onDragEnter(index);
      }}
      onDragOver={(e) => e.preventDefault()}
      onDragEnd={onDragEnd}
      className={`group flex items-center gap-2.5 rounded-xl border p-2 transition-all select-none ${
        isDragging
          ? 'opacity-40 border-indigo-400 bg-indigo-50/40'
          : isDragOver
          ? 'border-indigo-500 bg-indigo-50/60 shadow-sm ring-2 ring-indigo-200'
          : isSelected
          ? 'border-indigo-500 bg-indigo-50/50 ring-1 ring-indigo-400'
          : 'border-slate-200 bg-white hover:border-slate-300 hover:shadow-xs'
      } ${disabled ? 'pointer-events-none opacity-70' : 'cursor-pointer'}`}
    >
      {/* Drag Handle & Order */}
      <div
        className="flex items-center gap-1 pl-0.5 text-slate-400 cursor-grab active:cursor-grabbing"
        title="Kéo để sắp xếp lại thứ tự"
      >
        <GripVertical className="h-4 w-4 shrink-0 group-hover:text-slate-600" />
        <span
          className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-xs font-semibold ${
            isSelected ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600'
          }`}
        >
          {index + 1}
        </span>
      </div>

      {/* Thumbnail with live CSS rotation preview */}
      <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 flex items-center justify-center">
        {item.previewUrl ? (
          <img
            src={item.previewUrl}
            alt={item.sourceFileName}
            style={{ transform: `rotate(${item.rotation}deg)` }}
            className="h-full w-full object-contain transition-transform duration-150"
            draggable={false}
          />
        ) : item.kind === 'pdf' ? (
          <FileText className="h-6 w-6 text-rose-500" />
        ) : (
          <ImageIcon className="h-6 w-6 text-sky-500" />
        )}
      </div>

      {/* Page Info */}
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs sm:text-sm font-medium text-slate-800" title={item.sourceFileName}>
          {item.sourceFileName}
        </p>
        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
          <span
            className={`inline-flex items-center rounded px-1.5 py-0.5 font-medium ${
              item.kind === 'pdf'
                ? 'bg-rose-50 text-rose-700 border border-rose-200/70'
                : 'bg-sky-50 text-sky-700 border border-sky-200/70'
            }`}
          >
            {item.kind === 'pdf'
              ? `PDF · Trang ${item.pageNumber}/${item.totalSourcePages}`
              : item.mimeType === 'image/png'
              ? 'PNG'
              : 'JPG'}
          </span>
          {item.rotation !== 0 && (
            <span className="inline-flex items-center rounded bg-amber-50 px-1.5 py-0.5 font-medium text-amber-700 border border-amber-200/70">
              Xoay {item.rotation}°
            </span>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={() => onRotate(item.id)}
          disabled={disabled}
          title="Xoay trang 90°"
          className="rounded-lg p-1.5 text-slate-500 hover:bg-indigo-50 hover:text-indigo-600 cursor-pointer disabled:opacity-30"
        >
          <RotateCw className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => onMoveUp(index)}
          disabled={disabled || index === 0}
          title="Đưa lên trên"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
        >
          <ArrowUp className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onMoveDown(index)}
          disabled={disabled || index === total - 1}
          title="Đưa xuống dưới"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
        >
          <ArrowDown className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onRemove(item.id)}
          disabled={disabled}
          title="Xóa trang này"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer disabled:opacity-30"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
