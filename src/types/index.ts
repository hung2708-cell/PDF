export type FileKind = 'pdf' | 'image';

export type RotationAngle = 0 | 90 | 180 | 270;

export interface SourceFileRecord {
  id: string;
  file: File;
  name: string;
  size: number;
  kind: FileKind;
  pageCount: number;
}

export interface PageItem {
  id: string;
  sourceFileId: string;
  sourceFileName: string;
  kind: FileKind;
  pageNumber: number; // 1-based
  totalSourcePages: number;
  file: File;
  mimeType: string;
  rotation: RotationAngle;
  previewUrl: string;
  previewWidth: number;
  previewHeight: number;
}

export interface NormalizedCropBox {
  x: number; // 0..1
  y: number; // 0..1
  width: number; // 0..1
  height: number; // 0..1
}

export type StandardPageSize = 'a4' | 'a5' | 'letter' | 'cropped_original';

export type OrientationMode = 'auto' | 'portrait';

export type CompressionLevel = 'max_quality' | 'balanced' | 'ultra_light';

export interface ProcessOptions {
  autoCrop: boolean;
  cropPaddingMm: number; // 0 to 10 mm
  pageSize: StandardPageSize;
  orientation: OrientationMode;
  compression: CompressionLevel;
  outputFileName: string;
}

export interface ProcessProgress {
  percent: number;
  message: string;
}

export interface ProcessResult {
  blob: Blob;
  url: string;
  fileName: string;
  originalSize: number;
  finalSize: number;
  savedPercent: number;
  pageCount: number;
}
