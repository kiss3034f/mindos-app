// NotebookLM-style Custom Source Studio backed by IndexedDB (mindos_custom_sources_db).
// Supports client-side PDF (.pdf), Word (.docx), Images (.png/.jpg/.webp + Ctrl+V), and text/Markdown notes.
// Zero initial bundle bloat: pdfjs-dist & mammoth load lazily inside fileExtractor.ts.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  inferSourceFormat,
  type SourceStudyAction,
  type StoredCustomSource,
} from '../services/sourceRetrieval';
import { computeSourcesStorageStats } from '../services/sourceStore';
import { isByokActive, loadByokConfig } from '../services/byokChatService';
import { compressImageFile, extractImageFromClipboard, type CompressedImage } from '../services/imageUtils';
import {
  extractDocxFile,
  extractImageBatchWithByok,
  extractPdfFile,
  extractScannedPdfPagesWithByok,
  MAX_BATCH_IMAGES,
  MAX_SCANNED_PDF_OCR_PAGES,
  parsePageRange,
  validateUploadFile,
  type ExtractedSourceFormat,
} from '../services/fileExtractor';
import { MathText } from '../components/MathText';
import {
  IconBook,
  IconEye,
  IconFolder,
  IconImage,
  IconKey,
  IconPlus,
  IconSparkles,
  IconTrash,
  IconX,
} from '../components/Icons';

const FORMAT_BADGE: Record<ExtractedSourceFormat, { label: string; cls: string }> = {
  pdf: { label: 'PDF', cls: 'bg-bad-soft text-bad border border-bad/30' },
  docx: { label: 'DOCX', cls: 'bg-brand-soft text-brand border border-brand/30' },
  image: { label: 'ẢNH', cls: 'bg-warn-soft text-warn border border-warn/30' },
  text: { label: 'GHI CHÚ', cls: 'bg-ok-soft text-ok border border-ok/30' },
};

export const QUICK_STUDY_PILLS: { id: SourceStudyAction; label: string }[] = [
  { id: 'summary_20_80', label: 'Tóm tắt cốt lõi 20/80 từ nguồn' },
  { id: 'active_recall_3', label: 'Tạo 3 câu hỏi Active Recall từ nguồn' },
  { id: 'compare_table', label: 'Bảng so sánh khái niệm dễ nhầm' },
  { id: 'chavruta_debate', label: 'Phản biện Chavruta dựa trên nguồn' },
];

export function CustomSourceStudio({
  sources,
  selectedSubjects,
  includeMindosKb,
  onAddSource,
  onToggleSource,
  onDeleteSource,
  onToggleMindosKb,
  onExportSources,
  onImportSources,
  onSendToRecall,
  onSendToPractice,
  onRunStudyAction,
  onOpenByokSettings,
  onNotify,
}: {
  sources: StoredCustomSource[];
  selectedSubjects: string[];
  includeMindosKb: boolean;
  onAddSource: (input: {
    title: string;
    subjectTag: string;
    kind: StoredCustomSource['kind'];
    sourceFormat?: StoredCustomSource['sourceFormat'];
    fileName?: string;
    rawText: string;
  }) => Promise<void>;
  onToggleSource: (id: string, enabled: boolean) => Promise<void>;
  onDeleteSource: (id: string) => Promise<void>;
  onToggleMindosKb: (enabled: boolean) => void;
  onExportSources: () => void;
  onImportSources: (raw: string) => Promise<void>;
  onSendToRecall: (text: string) => void;
  onSendToPractice: (topic: string, stem: string) => void;
  onRunStudyAction: (action: SourceStudyAction) => void;
  onOpenByokSettings?: () => void;
  onNotify?: (msg: string, tone?: 'ok' | 'info' | 'warn') => void;
}) {
  const subjectOptions = useMemo(() => {
    const set = new Set([...selectedSubjects, 'Toán', 'Vật lí', 'Hóa học', 'Tiếng Anh', 'Khác']);
    return Array.from(set);
  }, [selectedSubjects]);

  const [title, setTitle] = useState('');
  const [subjectTag, setSubjectTag] = useState(subjectOptions[0] || 'Khác');
  const [kind, setKind] = useState<StoredCustomSource['kind']>('note');
  const [sourceFormat, setSourceFormat] = useState<ExtractedSourceFormat>('text');
  const [content, setContent] = useState('');
  const [fileName, setFileName] = useState<string | undefined>(undefined);
  const [fileErr, setFileErr] = useState('');
  const [saving, setSaving] = useState(false);
  const [filterSubj, setFilterSubj] = useState<string>('all');
  const [previewSrc, setPreviewSrc] = useState<StoredCustomSource | null>(null);
  const [showKatexPreview, setShowKatexPreview] = useState(false);

  // Drag-and-drop & extraction state
  const [isDragging, setIsDragging] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [progressText, setProgressText] = useState('');
  const [ocrNote, setOcrNote] = useState('');
  const extractAbortRef = useRef<AbortController | null>(null);

  // Huge PDF (> 60 pages) & Scanned PDF state
  const [pendingHugePdf, setPendingHugePdf] = useState<{ file: File; totalPages: number } | null>(null);
  const [hugePdfRange, setHugePdfRange] = useState('1-20');
  const [pendingScannedPdf, setPendingScannedPdf] = useState<{ file: File; totalPages: number } | null>(null);
  const [scanStartPage, setScanStartPage] = useState(1);
  const [scanEndPage, setScanEndPage] = useState(5);

  // Multi-image batch state (up to 5 images)
  const [imageBatch, setImageBatch] = useState<CompressedImage[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const storageStats = useMemo(() => computeSourcesStorageStats(sources), [sources]);
  const usedSubjects = useMemo(() => Array.from(new Set(sources.map((s) => s.subjectTag))), [sources]);
  const filteredSources = useMemo(() => {
    if (filterSubj === 'all') return sources;
    return sources.filter((s) => s.subjectTag === filterSubj);
  }, [sources, filterSubj]);

  const byokReady = isByokActive(loadByokConfig());

  useEffect(() => {
    return () => {
      extractAbortRef.current?.abort();
    };
  }, []);

  const addImagesToBatch = async (files: (File | Blob)[]) => {
    setFileErr('');
    setOcrNote('');
    const remainingSlots = MAX_BATCH_IMAGES - imageBatch.length;
    if (remainingSlots <= 0) {
      setFileErr(`Mỗi lượt hỗ trợ tối đa ${MAX_BATCH_IMAGES} ảnh. Hãy trích xuất hoặc bỏ bớt ảnh cũ nhé.`);
      return;
    }
    const toProcess = files.slice(0, remainingSlots);
    const compressedList: CompressedImage[] = [];
    for (const f of toProcess) {
      const check = validateUploadFile({
        name: f instanceof File ? f.name : 'anh-dan.png',
        size: f.size,
        type: f.type,
      });
      if (!check.ok) {
        setFileErr(check.error);
        continue;
      }
      try {
        const comp = await compressImageFile(f);
        compressedList.push(comp);
      } catch (err) {
        setFileErr(err instanceof Error ? err.message : 'Không xử lý được ảnh.');
      }
    }
    if (compressedList.length > 0) {
      setImageBatch((prev) => [...prev, ...compressedList].slice(0, MAX_BATCH_IMAGES));
      setSourceFormat('image');
      setKind('file');
      if (!title.trim() && compressedList[0].fileName) {
        setTitle(compressedList[0].fileName.replace(/\.(png|jpe?g|webp)$/i, ''));
      }
    }
  };

  // Global Ctrl+V image paste while Source Studio is active
  useEffect(() => {
    const onWindowPaste = (e: ClipboardEvent) => {
      const imgFile = extractImageFromClipboard(e);
      if (imgFile) {
        e.preventDefault();
        void addImagesToBatch([imgFile]);
      }
    };
    window.addEventListener('paste', onWindowPaste);
    return () => window.removeEventListener('paste', onWindowPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageBatch.length, title]);

  const cancelExtraction = () => {
    extractAbortRef.current?.abort();
  };

  const runPdfExtraction = async (file: File, startPage?: number, endPage?: number) => {
    extractAbortRef.current?.abort();
    const controller = new AbortController();
    extractAbortRef.current = controller;
    setExtracting(true);
    setProgressPct(5);
    setProgressText('Đang chuẩn bị đọc tệp PDF...');
    setFileErr('');
    setOcrNote('');
    setPendingHugePdf(null);
    setPendingScannedPdf(null);

    try {
      const res = await extractPdfFile(file, {
        startPage,
        endPage,
        signal: controller.signal,
        onProgress: (pct, msg) => {
          setProgressPct(pct);
          setProgressText(msg);
        },
      });
      if (!res.ok) {
        setFileErr(res.error || 'Không đọc được tệp PDF.');
        return;
      }
      if (res.isHugePdf) {
        setPendingHugePdf({ file, totalPages: res.totalPages });
        setHugePdfRange(`1-${Math.min(20, res.totalPages)}`);
        setOcrNote(`Tệp PDF có ${res.totalPages} trang (khá lớn). Hãy chọn khoảng trang cần học (ví dụ: 1-20) để máy xử lý mượt nhất.`);
        return;
      }
      setFileName(file.name);
      setKind('file');
      setSourceFormat('pdf');
      if (!title.trim()) setTitle(res.suggestedTitle);

      if (res.isScanned) {
        setPendingScannedPdf({ file, totalPages: res.totalPages });
        setScanStartPage(1);
        setScanEndPage(Math.min(MAX_SCANNED_PDF_OCR_PAGES, res.totalPages));
        if (res.markdown) setContent(res.markdown);
        setOcrNote(
          `PDF này là dạng ảnh chụp (${res.totalPages} trang) nên chưa có lớp chữ sẵn. Bạn có thể dùng AI (BYOK) đọc tối đa ${MAX_SCANNED_PDF_OCR_PAGES} trang/lần ngay bên dưới.`,
        );
      } else {
        setContent(res.markdown);
        setOcrNote(`Đã trích xuất thành công ${res.extractedPages} trang từ PDF (0 token). Kiểm tra lại rồi bấm "Lưu vào Kho Nguồn cá nhân".`);
      }
    } finally {
      if (extractAbortRef.current === controller) extractAbortRef.current = null;
      setExtracting(false);
    }
  };

  const runDocxExtraction = async (file: File) => {
    extractAbortRef.current?.abort();
    const controller = new AbortController();
    extractAbortRef.current = controller;
    setExtracting(true);
    setProgressPct(10);
    setProgressText('Đang chuẩn bị đọc tệp Word...');
    setFileErr('');
    setOcrNote('');
    setPendingHugePdf(null);
    setPendingScannedPdf(null);

    try {
      const res = await extractDocxFile(file, {
        signal: controller.signal,
        onProgress: (pct, msg) => {
          setProgressPct(pct);
          setProgressText(msg);
        },
      });
      if (!res.ok) {
        setFileErr(res.error || 'Không đọc được tệp .docx.');
        return;
      }
      setFileName(file.name);
      setKind('file');
      setSourceFormat('docx');
      if (!title.trim()) setTitle(res.suggestedTitle);
      setContent(res.markdown);
      setOcrNote('Đã trích xuất nội dung Word (.docx) thành Markdown sạch (0 token). Bạn có thể chỉnh sửa trước khi lưu.');
    } finally {
      if (extractAbortRef.current === controller) extractAbortRef.current = null;
      setExtracting(false);
    }
  };

  const handleFilesSelected = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setFileErr('');
    setOcrNote('');

    // Separate images for batch processing vs single document
    const imgFiles: File[] = [];
    const docFiles: File[] = [];

    for (const f of files) {
      const check = validateUploadFile(f);
      if (!check.ok) {
        setFileErr(check.error);
        continue;
      }
      if (check.kind === 'image') imgFiles.push(f);
      else docFiles.push(f);
    }

    if (imgFiles.length > 0) {
      await addImagesToBatch(imgFiles);
    }

    const doc = docFiles[0];
    if (!doc) return;
    const docCheck = validateUploadFile(doc);
    if (!docCheck.ok) return;

    if (docCheck.kind === 'pdf') {
      await runPdfExtraction(doc);
      return;
    }
    if (docCheck.kind === 'docx') {
      await runDocxExtraction(doc);
      return;
    }

    // Plain text / Markdown / CSV / JSON
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '').trim();
      setContent(text);
      setFileName(doc.name);
      setKind('file');
      setSourceFormat('text');
      if (!title.trim()) {
        setTitle(doc.name.replace(/\.(txt|md|csv|json)$/i, ''));
      }
      setOcrNote(`Đã nạp tệp văn bản cục bộ: ${doc.name}.`);
    };
    reader.onerror = () => setFileErr('Không đọc được tệp văn bản cục bộ.');
    reader.readAsText(doc, 'utf-8');
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      void handleFilesSelected(e.target.files);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleFilesSelected(e.dataTransfer.files);
    }
  };

  const handleExtractImageBatch = async () => {
    if (imageBatch.length === 0 || extracting) return;
    const cfg = loadByokConfig();
    if (!isByokActive(cfg)) {
      setFileErr('Hãy gắn API Key cá nhân (BYOK) trong Trợ lý Socratic để AI trích xuất chữ & công thức từ ảnh.');
      return;
    }
    extractAbortRef.current?.abort();
    const controller = new AbortController();
    extractAbortRef.current = controller;
    setExtracting(true);
    setProgressPct(5);
    setProgressText(`Đang đọc ${imageBatch.length} ảnh...`);
    setFileErr('');
    setOcrNote('');

    try {
      const res = await extractImageBatchWithByok({
        images: imageBatch,
        cfg,
        signal: controller.signal,
        onProgress: (pct, msg) => {
          setProgressPct(pct);
          setProgressText(msg);
        },
      });
      if (!res.ok) {
        setFileErr(res.error || 'Không thể trích xuất nội dung từ ảnh.');
        return;
      }
      setContent((prev) => (prev.trim() ? `${prev.trim()}\n\n${res.markdown}` : res.markdown));
      setSourceFormat('image');
      setKind('file');
      setFileName(imageBatch[0]?.fileName || `anh-chup-${imageBatch.length}.jpg`);
      if (!title.trim()) setTitle(`Ghi chú từ ${res.processedCount} ảnh chụp`);
      setOcrNote(`Đã trích xuất thành công ${res.processedCount} ảnh thành Markdown + $LaTeX$. Kiểm tra lại rồi bấm lưu nhé.`);
    } finally {
      if (extractAbortRef.current === controller) extractAbortRef.current = null;
      setExtracting(false);
    }
  };

  const handleExtractScannedPdf = async () => {
    if (!pendingScannedPdf || extracting) return;
    const cfg = loadByokConfig();
    if (!isByokActive(cfg)) {
      setFileErr('Hãy gắn API Key cá nhân (BYOK) trong Trợ lý Socratic để đọc PDF dạng ảnh chụp.');
      return;
    }
    extractAbortRef.current?.abort();
    const controller = new AbortController();
    extractAbortRef.current = controller;
    setExtracting(true);
    setProgressPct(5);
    setProgressText('Đang chuẩn bị đọc PDF ảnh chụp bằng AI...');
    setFileErr('');

    try {
      const res = await extractScannedPdfPagesWithByok({
        file: pendingScannedPdf.file,
        cfg,
        startPage: scanStartPage,
        endPage: scanEndPage,
        signal: controller.signal,
        onProgress: (pct, msg) => {
          setProgressPct(pct);
          setProgressText(msg);
        },
      });
      if (!res.ok) {
        setFileErr(res.error || 'Không đọc được các trang PDF ảnh chụp.');
        return;
      }
      setContent((prev) => (prev.trim() ? `${prev.trim()}\n\n${res.markdown}` : res.markdown));
      setSourceFormat('pdf');
      setPendingScannedPdf(null);
      setOcrNote(`Đã đọc ${res.pagesProcessed} trang PDF ảnh chụp bằng AI (BYOK). Kiểm tra lại nội dung rồi bấm lưu.`);
    } finally {
      if (extractAbortRef.current === controller) extractAbortRef.current = null;
      setExtracting(false);
    }
  };

  const handleImportJsonFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        await onImportSources(String(reader.result ?? ''));
        onNotify?.('Đã nhập kho nguồn cá nhân vào IndexedDB.', 'ok');
      } catch (err) {
        onNotify?.(err instanceof Error ? err.message : 'Lỗi nhập kho nguồn.', 'warn');
      }
      input.value = '';
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || content.trim().length < 10 || saving) return;
    setSaving(true);
    try {
      await onAddSource({
        title: title.trim(),
        subjectTag: subjectTag || 'Khác',
        kind,
        sourceFormat,
        fileName,
        rawText: content.trim(),
      });
      setTitle('');
      setContent('');
      setFileName(undefined);
      setSourceFormat('text');
      setKind('note');
      setImageBatch([]);
      setPendingHugePdf(null);
      setPendingScannedPdf(null);
      setShowKatexPreview(false);
      setFileErr('');
      setOcrNote('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-heading tracking-tight">Kho Nguồn Cá Nhân (Source Studio)</h2>
          <p className="text-sm text-muted mt-0.5">
            Lưu trữ trong <strong>IndexedDB</strong> cục bộ — hỗ trợ PDF, Word (<code>.docx</code>), ảnh chụp (<code>Ctrl+V</code>) &amp; ghi chú chữ để Trợ lý Socratic trích dẫn chính xác.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-soft text-brand font-semibold"
            title="Dung lượng lưu trong IndexedDB trình duyệt"
          >
            <IconFolder className="w-3.5 h-3.5" />
            {sources.length} nguồn · {storageStats.totalChunks} đoạn · {storageStats.formatted}
          </span>
          <button
            type="button"
            disabled={sources.length === 0}
            onClick={onExportSources}
            className="btn-secondary text-xs min-h-[34px] px-3 py-1"
          >
            Xuất kho nguồn (.json)
          </button>
          <label className="btn-ghost text-xs min-h-[34px] px-3 py-1 cursor-pointer">
            Nhập kho nguồn
            <input type="file" accept="application/json,.json" onChange={handleImportJsonFile} className="sr-only" />
          </label>
        </div>
      </header>

      {/* Built-in MindOS Knowledge Base Toggle */}
      <div className="card p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <label className="flex items-start gap-2.5 cursor-pointer text-heading">
          <input
            type="checkbox"
            checked={includeMindosKb}
            onChange={(e) => onToggleMindosKb(e.target.checked)}
            className="mt-0.5 accent-indigo-600"
          />
          <span>
            <strong className="text-sm">Kho kiến thức gốc MindOS</strong>
            <span className="block text-muted">
              Gồm 12+ phương pháp học, 13 bẫy tâm lý, Pareto 20/80 &amp; sinh học. Tự động bị loại trừ khi Chatbox bật chế độ <em>"Chỉ theo tài liệu của tôi"</em>.
            </span>
          </span>
        </label>
        <span className={`px-2.5 py-0.5 rounded-full font-semibold ${includeMindosKb ? 'bg-ok-soft text-ok' : 'bg-subtle text-muted'}`}>
          {includeMindosKb ? 'Đang bật' : 'Đang tắt'}
        </span>
      </div>

      {/* Quick Study Pills */}
      {storageStats.enabledCount > 0 && (
        <section className="card p-4 bg-brand-soft/60 border-brand/30 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-heading">
            <IconSparkles className="w-4 h-4 text-brand" />
            Thao tác học nhanh từ {storageStats.enabledCount} nguồn đang tick chọn
          </div>
          <div className="flex flex-wrap gap-2">
            {QUICK_STUDY_PILLS.map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => onRunStudyAction(pill.id)}
                className="px-3 py-1.5 rounded-full border border-brand/40 bg-card hover:bg-brand hover:text-white text-xs font-semibold text-heading transition-colors cursor-pointer"
              >
                {pill.label}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Add Source Form with Drag-and-Drop Zone */}
      <form onSubmit={handleSave} className="card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-heading flex items-center gap-2">
            <IconPlus className="w-4 h-4 text-brand" />
            Thêm nguồn học mới (PDF, Word .docx, Ảnh hoặc ghi chú)
          </h3>
          {sourceFormat !== 'text' && (
            <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${FORMAT_BADGE[sourceFormat].cls}`}>
              {FORMAT_BADGE[sourceFormat].label}
            </span>
          )}
        </div>

        {/* Drag-and-Drop / Click Upload Zone */}
        <div
          role="button"
          tabIndex={0}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          aria-label="Khu vực kéo thả hoặc chọn tệp PDF, Word, ảnh hoặc văn bản"
          className={`rounded-2xl border-2 border-dashed p-5 text-center transition-colors cursor-pointer space-y-2 ${
            isDragging
              ? 'border-brand bg-brand-soft'
              : 'border-rule bg-subtle/60 hover:border-brand hover:bg-brand-soft/40'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.docx,.doc,.txt,.md,.csv,.json,.png,.jpg,.jpeg,.webp,image/*"
            onChange={handleFileInputChange}
            className="sr-only"
          />
          <div className="flex flex-wrap items-center justify-center gap-1.5 text-[11px]">
            <span className={`px-2 py-0.5 rounded-full font-bold ${FORMAT_BADGE.pdf.cls}`}>PDF</span>
            <span className={`px-2 py-0.5 rounded-full font-bold ${FORMAT_BADGE.docx.cls}`}>Word .docx</span>
            <span className={`px-2 py-0.5 rounded-full font-bold ${FORMAT_BADGE.image.cls}`}>Ảnh chụp / Ctrl+V</span>
            <span className={`px-2 py-0.5 rounded-full font-bold ${FORMAT_BADGE.text.cls}`}>Ghi chú chữ</span>
          </div>
          <p className="text-xs font-semibold text-heading">
            Kéo thả tệp vào đây, bấm để chọn tệp hoặc dán ảnh trực tiếp bằng <kbd className="px-1.5 py-0.5 rounded bg-card border border-rule text-[10px]">Ctrl+V</kbd>
          </p>
          <p className="text-[11px] text-muted">
            PDF &amp; Word ≤ 15 MB (đọc 100% cục bộ, 0 token) · Ảnh ≤ 10 MB/ảnh, tối đa 5 ảnh/lần (nén tự động)
          </p>
        </div>

        {/* Live Progress Bar & Cancel */}
        {extracting && (
          <div className="rounded-xl border border-brand/30 bg-brand-soft/60 p-3 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-heading">{progressText || 'Đang xử lý tệp...'}</span>
              <button
                type="button"
                onClick={cancelExtraction}
                className="text-bad font-bold underline cursor-pointer shrink-0"
              >
                Hủy
              </button>
            </div>
            <div className="h-2 rounded-full bg-card overflow-hidden">
              <div
                className="h-full bg-brand rounded-full transition-all duration-200"
                style={{ width: `${Math.max(4, Math.min(100, progressPct))}%` }}
              />
            </div>
          </div>
        )}

        {/* Huge PDF (> 60 pages) Page Range Selector */}
        {pendingHugePdf && (
          <div className="rounded-xl border border-warn/40 bg-warn-soft p-3.5 text-xs space-y-2">
            <div className="font-bold text-heading">
              Tệp "{pendingHugePdf.file.name}" có {pendingHugePdf.totalPages} trang — hãy chọn khoảng trang cần đọc
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={hugePdfRange}
                onChange={(e) => setHugePdfRange(e.target.value)}
                placeholder="VD: 1-20"
                className="input text-xs min-h-[34px] w-32 bg-card"
              />
              <button
                type="button"
                onClick={() => {
                  const { startPage, endPage } = parsePageRange(hugePdfRange, pendingHugePdf.totalPages);
                  void runPdfExtraction(pendingHugePdf.file, startPage, endPage);
                }}
                className="btn-primary text-xs min-h-[34px] px-3 py-1"
              >
                Đọc khoảng trang này
              </button>
              <button
                type="button"
                onClick={() => setPendingHugePdf(null)}
                className="btn-ghost text-xs min-h-[34px] px-2 py-1"
              >
                Bỏ qua
              </button>
            </div>
          </div>
        )}

        {/* Scanned PDF 1-Click BYOK Vision Fallback */}
        {pendingScannedPdf && (
          <div className="rounded-xl border border-warn/40 bg-warn-soft p-3.5 text-xs space-y-2.5">
            <div className="font-bold text-heading">
              PDF này là dạng ảnh chụp — Dùng AI (BYOK) đọc chữ từ các trang đã chọn (tối đa {MAX_SCANNED_PDF_OCR_PAGES} trang/lần)
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 text-heading">
                Từ trang
                <input
                  type="number"
                  min={1}
                  max={pendingScannedPdf.totalPages}
                  value={scanStartPage}
                  onChange={(e) => setScanStartPage(Math.max(1, Number(e.target.value) || 1))}
                  className="input text-xs min-h-[32px] w-16 py-1 bg-card"
                />
              </label>
              <label className="inline-flex items-center gap-1.5 text-heading">
                đến trang
                <input
                  type="number"
                  min={scanStartPage}
                  max={Math.min(pendingScannedPdf.totalPages, scanStartPage + MAX_SCANNED_PDF_OCR_PAGES - 1)}
                  value={scanEndPage}
                  onChange={(e) =>
                    setScanEndPage(
                      Math.min(
                        pendingScannedPdf.totalPages,
                        scanStartPage + MAX_SCANNED_PDF_OCR_PAGES - 1,
                        Math.max(scanStartPage, Number(e.target.value) || scanStartPage),
                      ),
                    )
                  }
                  className="input text-xs min-h-[32px] w-16 py-1 bg-card"
                />
              </label>
              {byokReady ? (
                <button
                  type="button"
                  disabled={extracting}
                  onClick={() => void handleExtractScannedPdf()}
                  className="btn-primary text-xs min-h-[34px] px-3 py-1"
                >
                  <IconSparkles className="w-3.5 h-3.5" />
                  Đọc chữ bằng AI (BYOK)
                </button>
              ) : (
                onOpenByokSettings && (
                  <button
                    type="button"
                    onClick={onOpenByokSettings}
                    className="btn-secondary text-xs min-h-[34px] px-3 py-1"
                  >
                    <IconKey className="w-3.5 h-3.5 text-brand" />
                    Mở cài đặt API Key (BYOK)
                  </button>
                )
              )}
            </div>
          </div>
        )}

        {/* Multi-Image Batch Strip (Up to 5 Images) */}
        {imageBatch.length > 0 && (
          <div className="rounded-xl border border-rule bg-subtle p-3.5 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-heading inline-flex items-center gap-1.5">
                <IconImage className="w-4 h-4 text-brand" />
                Ảnh đã chọn ({imageBatch.length}/{MAX_BATCH_IMAGES})
              </span>
              <button
                type="button"
                onClick={() => setImageBatch([])}
                className="text-muted hover:text-bad underline cursor-pointer"
              >
                Xóa tất cả ảnh
              </button>
            </div>
            <div className="flex flex-wrap gap-2.5">
              {imageBatch.map((img, idx) => (
                <div key={idx} className="relative rounded-lg border border-rule bg-card p-1.5 w-28 space-y-1">
                  <img
                    src={img.dataUrl}
                    alt={`Ảnh ${idx + 1} đã nén`}
                    className="w-full h-16 object-cover rounded"
                  />
                  <div className="text-[10px] text-muted truncate tabular-nums">
                    Ảnh {idx + 1} · ~{img.sizeKB} KB
                  </div>
                  <button
                    type="button"
                    aria-label={`Bỏ ảnh ${idx + 1}`}
                    onClick={() => setImageBatch((prev) => prev.filter((_, i) => i !== idx))}
                    className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-bad text-white flex items-center justify-center cursor-pointer"
                  >
                    <IconX className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
            {byokReady ? (
              <button
                type="button"
                disabled={extracting}
                onClick={() => void handleExtractImageBatch()}
                className="btn-primary text-xs min-h-[34px] px-3.5 py-1"
              >
                <IconSparkles className="w-3.5 h-3.5" />
                Trích xuất chữ &amp; công thức từ {imageBatch.length} ảnh
              </button>
            ) : (
              <div className="rounded-lg border border-warn/40 bg-warn-soft p-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-heading">
                <span>
                  Để AI tự đọc chữ &amp; công thức từ ảnh, bạn hãy gắn <strong>API Key cá nhân (BYOK)</strong> (hoặc tự gõ nội dung ở ô bên dưới).
                </span>
                {onOpenByokSettings && (
                  <button
                    type="button"
                    onClick={onOpenByokSettings}
                    className="btn-secondary text-[11px] min-h-[30px] px-2.5 py-0.5 shrink-0"
                  >
                    <IconKey className="w-3 h-3 text-brand" />
                    Mở cài đặt API Key
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        <div className="grid sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="src-title" className="label text-xs">Tiêu đề nguồn</label>
            <input
              id="src-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="VD: Đề cương Quang học lớp 12"
              className="input text-xs"
              required
            />
          </div>
          <div>
            <label htmlFor="src-subject" className="label text-xs">Gắn nhãn môn / kỹ năng</label>
            <select
              id="src-subject"
              value={subjectTag}
              onChange={(e) => setSubjectTag(e.target.value)}
              className="input text-xs"
            >
              {subjectOptions.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="src-kind" className="label text-xs">Phân loại</label>
            <select
              id="src-kind"
              value={kind}
              onChange={(e) => setKind(e.target.value as StoredCustomSource['kind'])}
              className="input text-xs"
            >
              <option value="note">Ghi chú / Markdown</option>
              <option value="summary">Tóm tắt SGK / Đề cương</option>
              <option value="problem">Đề bài tự sưu tầm</option>
              <option value="file">Tệp cục bộ</option>
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="src-content" className="label text-xs mb-0">
              Nội dung xem trước &amp; chỉnh sửa trước khi lưu (tối thiểu 10 ký tự)
            </label>
            {content.trim() && (
              <button
                type="button"
                aria-pressed={showKatexPreview}
                onClick={() => setShowKatexPreview((v) => !v)}
                className="text-xs font-semibold text-brand hover:underline cursor-pointer"
              >
                {showKatexPreview ? '← Sửa văn bản' : 'Xem công thức (KaTeX)'}
              </button>
            )}
          </div>
          {showKatexPreview ? (
            <div className="paper-reading rounded-xl p-4 text-xs text-heading whitespace-pre-line leading-relaxed min-h-[120px] max-h-72 overflow-y-auto">
              <MathText text={content} />
            </div>
          ) : (
            <textarea
              id="src-content"
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Dán nội dung bài học, công thức Markdown hoặc tải tệp PDF / Word / ảnh phía trên..."
              className="input text-xs"
              required
            />
          )}
          {ocrNote && <p className="text-[11px] text-ok font-semibold">{ocrNote}</p>}
          {fileName && !ocrNote && <p className="text-[11px] text-ok font-semibold">Đã nạp tệp cục bộ: {fileName}</p>}
          {fileErr && <p className="text-xs font-semibold text-warn">{fileErr}</p>}
        </div>

        <button
          type="submit"
          disabled={saving || extracting || !title.trim() || content.trim().length < 10}
          className="btn-primary text-xs"
        >
          {saving ? 'Đang chia đoạn & lưu IndexedDB...' : 'Lưu vào Kho Nguồn cá nhân'}
        </button>
      </form>

      {/* NotebookLM-Style Source List */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-heading">
            Nguồn của bạn ({filteredSources.length}) · Đang bật cho AI: <span className="text-brand">{storageStats.enabledCount}</span>
          </h3>
          {usedSubjects.length > 1 && (
            <div className="flex flex-wrap gap-1.5 text-xs">
              <button
                type="button"
                onClick={() => setFilterSubj('all')}
                className={`px-2.5 py-1 rounded-full border font-semibold cursor-pointer ${
                  filterSubj === 'all' ? 'bg-brand text-white border-brand' : 'bg-card border-rule text-body hover:text-heading'
                }`}
              >
                Tất cả môn
              </button>
              {usedSubjects.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setFilterSubj(s)}
                  className={`px-2.5 py-1 rounded-full border font-semibold cursor-pointer ${
                    filterSubj === s ? 'bg-brand-soft text-brand border-brand' : 'bg-card border-rule text-body hover:text-heading'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          )}
        </div>

        {filteredSources.length === 0 ? (
          <div className="card p-8 text-center space-y-2">
            <span className="w-10 h-10 rounded-xl bg-subtle text-muted mx-auto flex items-center justify-center">
              <IconBook className="w-5 h-5" />
            </span>
            <p className="text-sm font-semibold text-heading">Chưa có nguồn tài liệu cá nhân nào</p>
            <p className="text-xs text-muted max-w-md mx-auto">
              Tải lên 1 tệp <code>.pdf</code>, <code>.docx</code>, ảnh chụp hoặc dán ghi chú phía trên, tick bật checkbox rồi mở <strong>Trợ lý Socratic → Chỉ theo tài liệu</strong> để hỏi đáp có trích dẫn chính xác.
            </p>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {filteredSources.map((src) => {
              const fmt = inferSourceFormat(src);
              const fmtBadge = FORMAT_BADGE[fmt];
              return (
                <article
                  key={src.id}
                  className={`card p-4 space-y-3 flex flex-col transition-colors ${
                    src.enabled ? 'border-brand/60 bg-card' : 'opacity-75 bg-subtle/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <label className="flex items-start gap-2.5 cursor-pointer min-w-0 flex-1">
                      <input
                        type="checkbox"
                        checked={src.enabled}
                        onChange={(e) => onToggleSource(src.id, e.target.checked)}
                        aria-label={`Bật nguồn ${src.title} cho ngữ cảnh AI`}
                        className="mt-1 accent-indigo-600 shrink-0"
                      />
                      <div className="min-w-0 space-y-1">
                        <h4 className="text-sm font-bold text-heading leading-snug break-words">{src.title}</h4>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className={`px-2 py-0.5 rounded-full font-bold ${fmtBadge.cls}`}>
                            {fmtBadge.label}
                          </span>
                          <span className="tag py-0 text-[11px]">{src.subjectTag}</span>
                          <span className="text-muted tabular-nums">
                            {src.wordCount} từ · {src.chunks.length} đoạn
                          </span>
                        </div>
                      </div>
                    </label>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewSrc(src)}
                        aria-label={`Xem trước nguồn ${src.title}`}
                        title="Xem trước & các đoạn đã chia"
                        className="w-8 h-8 rounded-lg text-body hover:text-brand hover:bg-brand-soft flex items-center justify-center cursor-pointer"
                      >
                        <IconEye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSource(src.id)}
                        aria-label={`Xóa nguồn ${src.title}`}
                        title="Xóa nguồn"
                        className="w-8 h-8 rounded-lg text-muted hover:text-bad hover:bg-bad-soft flex items-center justify-center cursor-pointer"
                      >
                        <IconTrash className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-body whitespace-pre-line line-clamp-3 flex-1">
                    <MathText text={src.rawText} />
                  </p>

                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-rule">
                    <button
                      type="button"
                      onClick={() => onSendToRecall(src.rawText)}
                      className="btn-primary text-xs min-h-[34px] px-3 py-1"
                    >
                      Active Recall
                    </button>
                    <button
                      type="button"
                      onClick={() => onSendToPractice(`${src.subjectTag} · ${src.title}`, src.rawText)}
                      className="btn-secondary text-xs min-h-[34px] px-3 py-1"
                    >
                      Bóc tách 4 bước
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Preview Modal showing chunks */}
      {previewSrc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Xem trước ${previewSrc.title}`}
          onClick={(e) => { if (e.target === e.currentTarget) setPreviewSrc(null); }}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="card w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-rule flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-heading truncate">{previewSrc.title}</h3>
                <p className="text-xs text-muted">
                  {previewSrc.subjectTag} · {previewSrc.wordCount} từ · {previewSrc.chunks.length} đoạn BM25
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewSrc(null)}
                aria-label="Đóng xem trước"
                className="w-8 h-8 rounded-lg bg-subtle text-heading hover:bg-card flex items-center justify-center cursor-pointer shrink-0"
              >
                <IconX className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {previewSrc.chunks.map((c) => (
                <div key={c.id} className="paper-reading rounded-xl p-4 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between font-bold text-brand">
                    <span>[Nguồn: {previewSrc.title} • Đoạn #{c.chunkIndex}]</span>
                    <span className="text-muted font-normal tabular-nums">{c.wordCount} từ</span>
                  </div>
                  <p className="whitespace-pre-line text-heading leading-relaxed">
                    <MathText text={c.text} />
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
