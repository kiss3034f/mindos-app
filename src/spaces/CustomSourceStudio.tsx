// NotebookLM-style Custom Source Studio backed by IndexedDB (mindos_custom_sources_db).
// Anti-freeze design: raw text lives in IndexedDB, never dumped into localStorage mindos.v2 or Profile JSON export.
import React, { useMemo, useState } from 'react';
import type {
  SourceStudyAction,
  StoredCustomSource,
} from '../services/sourceRetrieval';
import { computeSourcesStorageStats } from '../services/sourceStore';
import { extractTextFromImageByok, isByokActive, loadByokConfig } from '../services/byokChatService';
import { compressImageFile, extractImageFromClipboard, type CompressedImage } from '../services/imageUtils';
import { MathText } from '../components/MathText';
import {
  IconBook,
  IconEye,
  IconFolder,
  IconImage,
  IconPlus,
  IconSparkles,
  IconTrash,
  IconX,
} from '../components/Icons';

const KIND_LABEL: Record<StoredCustomSource['kind'], string> = {
  note: 'Ghi chú / Markdown',
  problem: 'Đề bài tự sưu tầm',
  summary: 'Tóm tắt SGK / Đề cương',
  file: 'Tệp cục bộ',
};

const KIND_BADGE: Record<StoredCustomSource['kind'], string> = {
  note: 'bg-brand-soft text-brand',
  problem: 'bg-violet-ui-soft text-violet-ui',
  summary: 'bg-ok-soft text-ok',
  file: 'bg-warn-soft text-warn',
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
  onNotify,
}: {
  sources: StoredCustomSource[];
  selectedSubjects: string[];
  includeMindosKb: boolean;
  onAddSource: (input: {
    title: string;
    subjectTag: string;
    kind: StoredCustomSource['kind'];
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
  onNotify?: (msg: string, tone?: 'ok' | 'info' | 'warn') => void;
}) {
  const subjectOptions = useMemo(() => {
    const set = new Set([...selectedSubjects, 'Toán', 'Vật lí', 'Hóa học', 'Tiếng Anh', 'Khác']);
    return Array.from(set);
  }, [selectedSubjects]);

  const [title, setTitle] = useState('');
  const [subjectTag, setSubjectTag] = useState(subjectOptions[0] || 'Khác');
  const [kind, setKind] = useState<StoredCustomSource['kind']>('note');
  const [content, setContent] = useState('');
  const [fileName, setFileName] = useState<string | undefined>(undefined);
  const [fileErr, setFileErr] = useState('');
  const [saving, setSaving] = useState(false);
  const [filterSubj, setFilterSubj] = useState<string>('all');
  const [previewSrc, setPreviewSrc] = useState<StoredCustomSource | null>(null);
  const [srcImage, setSrcImage] = useState<CompressedImage | null>(null);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrNote, setOcrNote] = useState('');

  const handleSourceImageFile = async (file: File | Blob) => {
    setFileErr('');
    setOcrNote('');
    try {
      const compressed = await compressImageFile(file);
      setSrcImage(compressed);
    } catch (err) {
      setFileErr(err instanceof Error ? err.message : 'Không xử lý được ảnh.');
    }
  };

  const handleSourceImageInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) void handleSourceImageFile(file);
    e.target.value = '';
  };

  const handleSourcePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const imgFile = extractImageFromClipboard(e);
    if (imgFile) {
      e.preventDefault();
      void handleSourceImageFile(imgFile);
    }
  };

  const handleExtractSourceImage = async () => {
    if (!srcImage || ocrLoading) return;
    setFileErr('');
    setOcrNote('');
    const cfg = loadByokConfig();
    if (!isByokActive(cfg)) {
      setFileErr('Hãy gắn API Key cá nhân (BYOK) trong Trợ lý Socratic (biểu tượng bánh răng) để trích xuất chữ & công thức từ ảnh.');
      return;
    }
    setOcrLoading(true);
    try {
      const res = await extractTextFromImageByok({ cfg, image: srcImage });
      if (res.ok && res.text) {
        setContent((prev) => (prev.trim() ? `${prev.trim()}\n\n${res.text}` : res.text));
        if (!title.trim() && srcImage.fileName) {
          setTitle(srcImage.fileName.replace(/\.(png|jpe?g|webp|gif)$/i, ''));
        }
        setOcrNote('Đã trích xuất chữ & công thức ($LaTeX$) từ ảnh — sẵn sàng lưu vào IndexedDB.');
      } else {
        setFileErr(res.error || 'Không thể đọc nội dung từ ảnh.');
      }
    } finally {
      setOcrLoading(false);
    }
  };

  const storageStats = useMemo(() => computeSourcesStorageStats(sources), [sources]);
  const usedSubjects = useMemo(() => Array.from(new Set(sources.map((s) => s.subjectTag))), [sources]);

  const filteredSources = useMemo(() => {
    if (filterSubj === 'all') return sources;
    return sources.filter((s) => s.subjectTag === filterSubj);
  }, [sources, filterSubj]);

  const handleLoadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (ext === 'pdf') {
      setFileErr('Để giữ bản offline 1 tệp siêu nhẹ và tránh lỗi font PDF tiếng Việt, vui lòng copy-paste nội dung từ PDF vào ô văn bản bên dưới.');
      input.value = '';
      return;
    }
    if (!['txt', 'md', 'csv', 'json'].includes(ext)) {
      setFileErr('Chỉ hỗ trợ trực tiếp tệp .txt, .md, .csv, .json (hoặc copy-paste từ PDF/Word).');
      input.value = '';
      return;
    }
    if (file.size > 1_500_000) {
      setFileErr('Tệp vượt quá 1.5 MB. Hãy cắt phần trọng tâm 20/80 để truy xuất nhanh nhất.');
      input.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result ?? '').trim();
      setContent(text);
      setFileName(file.name);
      setKind('file');
      if (!title.trim()) {
        setTitle(file.name.replace(/\.(txt|md|csv|json)$/i, ''));
      }
      setFileErr('');
      input.value = '';
    };
    reader.onerror = () => {
      setFileErr('Không đọc được tệp cục bộ.');
      input.value = '';
    };
    reader.readAsText(file, 'utf-8');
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
        fileName,
        rawText: content.trim(),
      });
      setTitle('');
      setContent('');
      setFileName(undefined);
      setFileErr('');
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
            Lưu trữ trong <strong>IndexedDB</strong> cục bộ — chia đoạn tự động để Trợ lý Socratic & BM25 trích dẫn chính xác kiểu NotebookLM mà không làm nặng <code>localStorage</code>.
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
              Gồm 12+ phương pháp học, 13 bẫy tâm lý, Pareto 20/80 & sinh học. Tự động bị loại trừ khi Chatbox bật chế độ <em>"Chỉ dùng nguồn tôi chọn"</em>.
            </span>
          </span>
        </label>
        <span className={`px-2.5 py-0.5 rounded-full font-semibold ${includeMindosKb ? 'bg-ok-soft text-ok' : 'bg-subtle text-muted'}`}>
          {includeMindosKb ? 'Đang bật' : 'Đang tắt'}
        </span>
      </div>

      {/* Quick Study Pills (shown when ≥ 1 custom source is checked ON) */}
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

      {/* Add Source Form */}
      <form onSubmit={handleSave} className="card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-heading flex items-center gap-2">
            <IconPlus className="w-4 h-4 text-brand" />
            Thêm nguồn học mới (dán văn bản hoặc tải tệp)
          </h3>
          <div className="flex flex-wrap gap-2">
            <label className="btn-secondary text-xs min-h-[34px] px-3 py-1 cursor-pointer">
              <IconImage className="w-3.5 h-3.5 text-brand" />
              Tải ảnh đề / vở ghi
              <input type="file" accept="image/*" onChange={handleSourceImageInput} className="sr-only" />
            </label>
            <label className="btn-secondary text-xs min-h-[34px] px-3 py-1 cursor-pointer">
              Tải tệp .txt / .md / .csv / .json
              <input
                type="file"
                accept=".txt,.md,.csv,.json,.pdf,text/plain,text/markdown,text/csv,application/json"
                onChange={handleLoadFile}
                className="sr-only"
              />
            </label>
          </div>
        </div>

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

        <div>
          <label htmlFor="src-content" className="label text-xs">
            Nội dung tài liệu (tối thiểu 10 ký tự — với PDF, hãy copy-paste văn bản vào đây)
          </label>
          <textarea
            id="src-content"
            rows={5}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onPaste={handleSourcePaste}
            placeholder="Dán nội dung bài học, công thức, ghi chú Markdown hoặc Ctrl+V dán ảnh vở ghi / đề bài..."
            className="input text-xs"
            required
          />
          {srcImage && (
            <div className="mt-2 rounded-xl border border-rule bg-subtle p-3 flex flex-wrap items-center gap-3">
              <img src={srcImage.dataUrl} alt="Ảnh vở ghi đã nén" className="w-20 h-16 object-cover rounded-lg border border-rule" />
              <div className="flex-1 min-w-[160px] space-y-1 text-xs">
                <div className="font-semibold text-heading">Ảnh đã nén: {srcImage.width}×{srcImage.height}px · ~{srcImage.sizeKB} KB</div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={ocrLoading}
                    onClick={() => void handleExtractSourceImage()}
                    className="btn-primary text-xs min-h-[32px] px-3 py-1"
                  >
                    <IconSparkles className="w-3.5 h-3.5" />
                    {ocrLoading ? 'Đang trích xuất...' : 'Trích xuất chữ & công thức từ ảnh'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setSrcImage(null); setOcrNote(''); }}
                    className="btn-ghost text-xs min-h-[32px] px-2 py-1"
                  >
                    <IconX className="w-3.5 h-3.5" />
                    Bỏ ảnh
                  </button>
                </div>
              </div>
            </div>
          )}
          {ocrNote && <p className="text-[11px] text-ok font-semibold mt-1">{ocrNote}</p>}
          {fileName && <p className="text-[11px] text-ok font-semibold mt-1">Đã nạp tệp cục bộ: {fileName}</p>}
          {fileErr && <p className="text-xs font-semibold text-warn mt-1">{fileErr}</p>}
        </div>

        <button
          type="submit"
          disabled={saving || !title.trim() || content.trim().length < 10}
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
              Thêm 1 đoạn bài học hoặc tệp <code>.txt</code> / <code>.md</code> phía trên, tick bật checkbox rồi mở <strong>Trợ lý Socratic → Chỉ dùng nguồn tôi chọn</strong> để hỏi đáp bám sát 100% tài liệu.
            </p>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {filteredSources.map((src) => (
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
                        <span className={`px-2 py-0.5 rounded-full font-semibold ${KIND_BADGE[src.kind]}`}>
                          {KIND_LABEL[src.kind]}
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

                <p className="text-xs text-body whitespace-pre-line line-clamp-3 flex-1"><MathText text={src.rawText} /></p>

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
            ))}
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
                  <p className="whitespace-pre-line text-heading leading-relaxed"><MathText text={c.text} /></p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
