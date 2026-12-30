// Client-side image compression for multimodal BYOK Gemini vision (token & speed saver).
// Resizes uploaded/pasted images via HTML <canvas> to max 1280px and JPEG quality 0.8.
import type React from 'react';

export const MAX_IMAGE_DIMENSION = 1280;
export const IMAGE_JPEG_QUALITY = 0.8;

export interface CompressedImage {
  mimeType: 'image/jpeg';
  base64: string;
  dataUrl: string;
  width: number;
  height: number;
  sizeKB: number;
  fileName?: string;
}

export function extractImageFromClipboard(
  e: ClipboardEvent | React.ClipboardEvent,
): File | null {
  const items = e.clipboardData?.items;
  if (!items) return null;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.kind === 'file' && item.type.startsWith('image/')) {
      return item.getAsFile();
    }
  }
  return null;
}

export function computeScaledDimensions(
  srcW: number,
  srcH: number,
  maxDim = MAX_IMAGE_DIMENSION,
): { width: number; height: number } {
  if (srcW <= 0 || srcH <= 0) return { width: 1, height: 1 };
  const maxSide = Math.max(srcW, srcH);
  if (maxSide <= maxDim) return { width: srcW, height: srcH };
  const scale = maxDim / maxSide;
  return {
    width: Math.max(1, Math.round(srcW * scale)),
    height: Math.max(1, Math.round(srcH * scale)),
  };
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh cục bộ.'));
    reader.readAsDataURL(blob);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Định dạng ảnh không được trình duyệt hỗ trợ.'));
    img.src = src;
  });
}

export async function compressImageFile(
  file: File | Blob,
  options?: { maxDim?: number; quality?: number },
): Promise<CompressedImage> {
  if (!file.type || !file.type.startsWith('image/')) {
    throw new Error('Vui lòng chọn hoặc dán tệp hình ảnh (PNG, JPG, WebP...).');
  }
  const maxDim = options?.maxDim ?? MAX_IMAGE_DIMENSION;
  const quality = options?.quality ?? IMAGE_JPEG_QUALITY;

  const rawDataUrl = await readBlobAsDataUrl(file);
  const img = await loadImageElement(rawDataUrl);
  const { width, height } = computeScaledDimensions(img.naturalWidth || img.width, img.naturalHeight || img.height, maxDim);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Không thể nén ảnh trên trình duyệt này.');
  }

  // Paint white background so transparent PNG screenshots convert cleanly to JPEG
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx !== -1 ? dataUrl.slice(commaIdx + 1) : '';
  const sizeKB = Math.max(1, Math.round((base64.length * 0.75) / 1024));

  return {
    mimeType: 'image/jpeg',
    base64,
    dataUrl,
    width,
    height,
    sizeKB,
    fileName: file instanceof File ? file.name : undefined,
  };
}
