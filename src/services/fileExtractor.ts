// Unified Client-Side Document & Image Extractor for MindOS Custom Source Studio.
// Lazy-loading invariant: pdfjs-dist and mammoth are loaded ONLY via dynamic import()
// when the user picks a .pdf or .docx file (0 KB added to initial Vercel entry bundle).
import { extractTextFromImageByok, isByokActive, type ByokConfig } from './byokChatService';
import type { CompressedImage } from './imageUtils';

export const MAX_DOC_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB for PDF / Word (.docx)
export const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB per image before compression
export const MAX_TEXT_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB for plain text / Markdown
export const MAX_BATCH_IMAGES = 5;
export const MAX_SCANNED_PDF_OCR_PAGES = 5;
export const HUGE_PDF_PAGE_THRESHOLD = 60;
export const SCANNED_PDF_CHARS_PER_PAGE = 20;

export type ExtractedSourceFormat = 'pdf' | 'docx' | 'image' | 'text';
export type ProgressCallback = (percent: number, statusText: string) => void;

function stripFileExtension(name: string): string {
  return name.replace(/\.[a-z0-9]{1,6}$/i, '').trim() || 'Tài liệu mới';
}

function getExtension(name: string): string {
  const parts = name.split('.');
  return parts.length > 1 ? (parts.pop() ?? '').toLowerCase() : '';
}

function yieldToMainThread(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export function validateUploadFile(file: {
  name: string;
  size: number;
  type?: string;
}): { ok: true; kind: ExtractedSourceFormat } | { ok: false; error: string } {
  const ext = getExtension(file.name);
  const mime = (file.type ?? '').toLowerCase();

  if (ext === 'doc') {
    return {
      ok: false,
      error:
        'File .doc đời cũ chưa hỗ trợ trực tiếp — bạn hãy mở bằng Word/Google Docs và lưu lại thành .docx nhé.',
    };
  }

  if (ext === 'pdf' || mime === 'application/pdf') {
    if (file.size > MAX_DOC_SIZE_BYTES) {
      return {
        ok: false,
        error: 'Tệp PDF vượt quá giới hạn 15 MB. Hãy cắt gọn phần trọng tâm hoặc tách nhỏ tệp trước khi tải lên.',
      };
    }
    return { ok: true, kind: 'pdf' };
  }

  if (
    ext === 'docx' ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    if (file.size > MAX_DOC_SIZE_BYTES) {
      return {
        ok: false,
        error: 'Tệp Word (.docx) vượt quá giới hạn 15 MB. Hãy tách nhỏ chương cần học trước khi tải lên.',
      };
    }
    return { ok: true, kind: 'docx' };
  }

  if (
    ['png', 'jpg', 'jpeg', 'webp'].includes(ext) ||
    mime.startsWith('image/')
  ) {
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      return {
        ok: false,
        error: 'Mỗi ảnh cần nhỏ hơn 10 MB trước khi nén.',
      };
    }
    return { ok: true, kind: 'image' };
  }

  if (['txt', 'md', 'csv', 'json'].includes(ext) || mime.startsWith('text/')) {
    if (file.size > MAX_TEXT_SIZE_BYTES) {
      return {
        ok: false,
        error: 'Tệp văn bản vượt quá 5 MB. Hãy cắt phần trọng tâm 20/80 để truy xuất nhanh nhất.',
      };
    }
    return { ok: true, kind: 'text' };
  }

  return {
    ok: false,
    error: 'Định dạng chưa hỗ trợ. Hãy chọn tệp .pdf, .docx, .txt, .md, .csv hoặc ảnh (.png, .jpg, .webp).',
  };
}

export function parsePageRange(
  rangeText: string,
  totalPages: number,
): { startPage: number; endPage: number } {
  const safeTotal = Math.max(1, Math.floor(totalPages));
  const cleaned = rangeText.trim().replace(/\s+/g, '');
  const m = cleaned.match(/^(\d+)(?:[-–—:](\d+))?$/);
  if (!m) {
    return { startPage: 1, endPage: Math.min(safeTotal, 20) };
  }
  const a = Math.max(1, Math.min(safeTotal, Number(m[1])));
  const b = m[2] ? Math.max(1, Math.min(safeTotal, Number(m[2]))) : a;
  return { startPage: Math.min(a, b), endPage: Math.max(a, b) };
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(Number(code)));
}

function stripTagsClean(fragment: string): string {
  return decodeHtmlEntities(fragment.replace(/<[^>]+>/g, ''))
    .replace(/[ \t]+/g, ' ')
    .trim();
}

/**
 * Pure HTML-to-Markdown converter (zero DOM dependency; safe in both browser & Node unit tests).
 * Preserves headings (# / ## / ###), bullet/numbered lists, and tables as Markdown pipe tables.
 */
export function convertDocxHtmlToMarkdown(html: string): string {
  if (!html || !html.trim()) return '';
  let md = html.replace(/\r\n/g, '\n');

  // Convert HTML tables to Markdown pipe tables
  md = md.replace(/<table[\s\S]*?<\/table>/gi, (tableHtml) => {
    const rows: string[][] = [];
    const rowRe = /<tr[\s\S]*?<\/tr>/gi;
    let rm: RegExpExecArray | null;
    while ((rm = rowRe.exec(tableHtml)) !== null) {
      const cells: string[] = [];
      const cellRe = /<(th|td)[^>]*>([\s\S]*?)<\/\1>/gi;
      let cm: RegExpExecArray | null;
      while ((cm = cellRe.exec(rm[0])) !== null) {
        cells.push(stripTagsClean(cm[2]).replace(/\|/g, '/'));
      }
      if (cells.length > 0) rows.push(cells);
    }
    if (rows.length === 0) return '';
    const colCount = Math.max(...rows.map((r) => r.length));
    const normRow = (r: string[]) =>
      `| ${Array.from({ length: colCount }, (_, i) => r[i] ?? '').join(' | ')} |`;
    const header = normRow(rows[0]);
    const sep = `| ${Array.from({ length: colCount }, () => '---').join(' | ')} |`;
    const body = rows.slice(1).map(normRow);
    return `\n\n${[header, sep, ...body].join('\n')}\n\n`;
  });

  // Headings h1–h3 (and h4–h6 mapped to ###)
  md = md.replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, (_m, inner) => `\n\n# ${stripTagsClean(inner)}\n\n`);
  md = md.replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, (_m, inner) => `\n\n## ${stripTagsClean(inner)}\n\n`);
  md = md.replace(/<h[3-6][^>]*>([\s\S]*?)<\/h[3-6]>/gi, (_m, inner) => `\n\n### ${stripTagsClean(inner)}\n\n`);

  // Inline bold/italic & line breaks
  md = md.replace(/<br\s*\/?>/gi, '\n');
  md = md.replace(/<(strong|b)[^>]*>([\s\S]*?)<\/\1>/gi, (_m, _t, inner) => `**${stripTagsClean(inner)}**`);
  md = md.replace(/<(em|i)[^>]*>([\s\S]*?)<\/\1>/gi, (_m, _t, inner) => `*${stripTagsClean(inner)}*`);

  // List items
  md = md.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_m, inner) => `\n- ${stripTagsClean(inner)}`);
  md = md.replace(/<\/?(ul|ol)[^>]*>/gi, '\n\n');

  // Paragraphs & blocks
  md = md.replace(/<\/(p|div)>/gi, '\n\n');
  md = md.replace(/<(p|div)[^>]*>/gi, '');

  // Strip remaining tags & decode entities
  md = decodeHtmlEntities(md.replace(/<[^>]+>/g, ''));

  return md
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, '').trimStart())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function extractDocxFile(
  file: File,
  opts?: { onProgress?: ProgressCallback; signal?: AbortSignal },
): Promise<{ ok: boolean; markdown: string; suggestedTitle: string; error?: string }> {
  const check = validateUploadFile(file);
  if (!check.ok) return { ok: false, markdown: '', suggestedTitle: '', error: check.error };
  if (opts?.signal?.aborted) return { ok: false, markdown: '', suggestedTitle: '', error: 'Đã hủy đọc tệp Word.' };

  opts?.onProgress?.(15, 'Đang nạp trình đọc Word (.docx)...');
  try {
    const mammothMod = await import('mammoth/mammoth.browser');
    const mammoth = mammothMod.default ?? mammothMod;
    if (opts?.signal?.aborted) return { ok: false, markdown: '', suggestedTitle: '', error: 'Đã hủy đọc tệp Word.' };

    opts?.onProgress?.(45, 'Đang chuyển đổi nội dung Word sang văn bản có cấu trúc...');
    const arrayBuffer = await file.arrayBuffer();
    const htmlRes = await mammoth.convertToHtml({ arrayBuffer });
    let markdown = convertDocxHtmlToMarkdown(htmlRes?.value ?? '');
    if (!markdown) {
      const rawRes = await mammoth.extractRawText({ arrayBuffer });
      markdown = (rawRes?.value ?? '').trim();
    }
    if (!markdown) {
      return {
        ok: false,
        markdown: '',
        suggestedTitle: stripFileExtension(file.name),
        error: 'Không tìm thấy nội dung chữ trong tệp Word này.',
      };
    }
    opts?.onProgress?.(100, 'Đã trích xuất xong tệp Word (.docx).');
    return {
      ok: true,
      markdown,
      suggestedTitle: stripFileExtension(file.name),
    };
  } catch (err) {
    return {
      ok: false,
      markdown: '',
      suggestedTitle: stripFileExtension(file.name),
      error: `Không đọc được tệp .docx: ${err instanceof Error ? err.message : 'Tệp có thể bị lỗi hoặc đặt mật khẩu.'}`,
    };
  }
}

export function isLikelyScannedPdf(pageTexts: string[]): boolean {
  if (pageTexts.length === 0) return false;
  const totalChars = pageTexts.reduce((sum, t) => sum + t.replace(/\s+/g, '').length, 0);
  return totalChars / pageTexts.length < SCANNED_PDF_CHARS_PER_PAGE;
}

async function loadPdfjsLazy() {
  const pdfjsLib = await import('pdfjs-dist');
  const { default: workerSrc } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;
  return pdfjsLib;
}

export async function extractPdfFile(
  file: File,
  opts?: {
    startPage?: number;
    endPage?: number;
    onProgress?: ProgressCallback;
    signal?: AbortSignal;
  },
): Promise<{
  ok: boolean;
  markdown: string;
  suggestedTitle: string;
  totalPages: number;
  extractedPages: number;
  isScanned: boolean;
  isHugePdf: boolean;
  error?: string;
}> {
  const suggestedTitle = stripFileExtension(file.name);
  const check = validateUploadFile(file);
  if (!check.ok) {
    return {
      ok: false,
      markdown: '',
      suggestedTitle,
      totalPages: 0,
      extractedPages: 0,
      isScanned: false,
      isHugePdf: false,
      error: check.error,
    };
  }
  if (opts?.signal?.aborted) {
    return {
      ok: false,
      markdown: '',
      suggestedTitle,
      totalPages: 0,
      extractedPages: 0,
      isScanned: false,
      isHugePdf: false,
      error: 'Đã hủy đọc tệp PDF.',
    };
  }

  opts?.onProgress?.(10, 'Đang nạp trình đọc PDF...');
  try {
    const pdfjsLib = await loadPdfjsLazy();
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const doc = await loadingTask.promise;
    const totalPages = doc.numPages;

    if (!opts?.startPage && !opts?.endPage && totalPages > HUGE_PDF_PAGE_THRESHOLD) {
      await loadingTask.destroy().catch(() => {});
      return {
        ok: true,
        markdown: '',
        suggestedTitle,
        totalPages,
        extractedPages: 0,
        isScanned: false,
        isHugePdf: true,
      };
    }

    const startPage = Math.max(1, Math.min(totalPages, opts?.startPage ?? 1));
    const endPage = Math.max(startPage, Math.min(totalPages, opts?.endPage ?? totalPages));
    const count = endPage - startPage + 1;

    const rawPageTexts: string[] = [];
    const mdSections: string[] = [];

    for (let p = startPage; p <= endPage; p++) {
      if (opts?.signal?.aborted) {
        await loadingTask.destroy().catch(() => {});
        return {
          ok: false,
          markdown: '',
          suggestedTitle,
          totalPages,
          extractedPages: rawPageTexts.length,
          isScanned: false,
          isHugePdf: false,
          error: 'Đã hủy đọc tệp PDF.',
        };
      }
      const pct = Math.min(98, 12 + Math.round(((p - startPage + 1) / Math.max(1, count)) * 84));
      opts?.onProgress?.(pct, `Đang đọc trang ${p} / ${endPage}...`);

      const page = await doc.getPage(p);
      const textContent = await page.getTextContent();
      const lines: string[] = [];
      let lineBuf = '';
      for (const item of textContent.items) {
        if ('str' in item) {
          lineBuf += item.str;
          if (item.hasEOL) {
            lines.push(lineBuf.trim());
            lineBuf = '';
          } else {
            lineBuf += ' ';
          }
        }
      }
      if (lineBuf.trim()) lines.push(lineBuf.trim());
      const pageText = lines.filter(Boolean).join('\n').replace(/[ \t]{2,}/g, ' ').trim();
      rawPageTexts.push(pageText);
      if (pageText) {
        mdSections.push(`## Trang ${p}\n\n${pageText}`);
      }
      await yieldToMainThread();
    }

    await loadingTask.destroy().catch(() => {});
    const isScanned = isLikelyScannedPdf(rawPageTexts);
    opts?.onProgress?.(100, isScanned ? 'Phát hiện PDF dạng ảnh chụp.' : 'Đã trích xuất xong tệp PDF.');

    return {
      ok: true,
      markdown: mdSections.join('\n\n'),
      suggestedTitle,
      totalPages,
      extractedPages: count,
      isScanned,
      isHugePdf: false,
    };
  } catch (err) {
    return {
      ok: false,
      markdown: '',
      suggestedTitle,
      totalPages: 0,
      extractedPages: 0,
      isScanned: false,
      isHugePdf: false,
      error: `Không đọc được tệp PDF: ${err instanceof Error ? err.message : 'Tệp có thể bị lỗi hoặc đặt mật khẩu.'}`,
    };
  }
}

export async function extractScannedPdfPagesWithByok(params: {
  file: File;
  cfg: ByokConfig;
  startPage: number;
  endPage: number;
  onProgress?: ProgressCallback;
  signal?: AbortSignal;
}): Promise<{ ok: boolean; markdown: string; pagesProcessed: number; error?: string }> {
  const { file, cfg, onProgress, signal } = params;
  if (!isByokActive(cfg)) {
    return {
      ok: false,
      markdown: '',
      pagesProcessed: 0,
      error:
        'Bạn cần gắn API Key cá nhân (BYOK) trong Trợ lý Socratic để AI đọc chữ từ PDF dạng ảnh chụp.',
    };
  }

  try {
    onProgress?.(5, 'Đang nạp trình kết xuất trang PDF...');
    const pdfjsLib = await loadPdfjsLazy();
    const arrayBuffer = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const doc = await loadingTask.promise;
    const totalPages = doc.numPages;

    const start = Math.max(1, Math.min(totalPages, params.startPage));
    const clampedEnd = Math.max(
      start,
      Math.min(totalPages, params.endPage, start + MAX_SCANNED_PDF_OCR_PAGES - 1),
    );
    const totalBatch = clampedEnd - start + 1;
    const sections: string[] = [];

    for (let p = start; p <= clampedEnd; p++) {
      if (signal?.aborted) {
        await loadingTask.destroy().catch(() => {});
        return { ok: false, markdown: '', pagesProcessed: sections.length, error: 'Đã hủy đọc PDF bằng AI.' };
      }
      const pct = Math.round(((p - start) / Math.max(1, totalBatch)) * 90) + 5;
      onProgress?.(pct, `AI đang đọc ảnh trang ${p} / ${clampedEnd}...`);

      const page = await doc.getPage(p);
      const baseViewport = page.getViewport({ scale: 1 });
      const maxEdge = Math.max(baseViewport.width, baseViewport.height);
      const scale = Math.min(2, 1280 / Math.max(1, maxEdge));
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        await loadingTask.destroy().catch(() => {});
        return { ok: false, markdown: '', pagesProcessed: sections.length, error: 'Không khởi tạo được canvas để đọc ảnh trang PDF.' };
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport }).promise;

      const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
      const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
      const res = await extractTextFromImageByok({
        cfg,
        image: { mimeType: 'image/jpeg', base64, dataUrl },
        signal,
      });
      if (!res.ok) {
        await loadingTask.destroy().catch(() => {});
        return {
          ok: false,
          markdown: sections.join('\n\n'),
          pagesProcessed: sections.length,
          error: res.error || `Không đọc được trang ${p}.`,
        };
      }
      sections.push(`## Trang ${p}\n\n${res.text}`);
      await yieldToMainThread();
    }

    await loadingTask.destroy().catch(() => {});
    onProgress?.(100, `Đã trích xuất xong ${sections.length} trang PDF ảnh chụp.`);
    return {
      ok: true,
      markdown: sections.join('\n\n'),
      pagesProcessed: sections.length,
    };
  } catch (err) {
    return {
      ok: false,
      markdown: '',
      pagesProcessed: 0,
      error: `Lỗi khi đọc PDF ảnh chụp: ${err instanceof Error ? err.message : 'Không rõ.'}`,
    };
  }
}

export async function extractImageBatchWithByok(params: {
  images: CompressedImage[];
  cfg: ByokConfig;
  onProgress?: ProgressCallback;
  signal?: AbortSignal;
}): Promise<{ ok: boolean; markdown: string; processedCount: number; error?: string }> {
  const { cfg, onProgress, signal } = params;
  const batch = params.images.slice(0, MAX_BATCH_IMAGES);
  if (batch.length === 0) {
    return { ok: false, markdown: '', processedCount: 0, error: 'Chưa có ảnh nào được chọn.' };
  }
  if (!isByokActive(cfg)) {
    return {
      ok: false,
      markdown: '',
      processedCount: 0,
      error:
        'Bạn cần gắn API Key cá nhân (BYOK) trong Trợ lý Socratic để trích xuất chữ & công thức từ ảnh.',
    };
  }

  const sections: string[] = [];
  for (let i = 0; i < batch.length; i++) {
    if (signal?.aborted) {
      return { ok: false, markdown: sections.join('\n\n'), processedCount: i, error: 'Đã hủy trích xuất ảnh.' };
    }
    const pct = Math.round((i / batch.length) * 90) + 5;
    onProgress?.(pct, `Đang đọc ảnh ${i + 1} / ${batch.length}...`);

    const res = await extractTextFromImageByok({ cfg, image: batch[i], signal });
    if (!res.ok) {
      return {
        ok: false,
        markdown: sections.join('\n\n'),
        processedCount: i,
        error: res.error || `Không đọc được ảnh ${i + 1}.`,
      };
    }
    sections.push(batch.length > 1 ? `## Ảnh ${i + 1}\n\n${res.text}` : res.text);
  }

  onProgress?.(100, `Đã trích xuất xong ${batch.length} ảnh.`);
  return {
    ok: true,
    markdown: sections.join('\n\n'),
    processedCount: batch.length,
  };
}
