// Shared UI primitives: AI transparency banner, scientific citation block, content error report modal, Accordion, SegmentedTabs.
import React, { useState } from 'react';
import type { ContentReport } from '../state/schema';
import { uid } from '../engine/time';
import { IconBook, IconChevronDown, IconInfo, IconShield } from './Icons';

export const AI_TRANSPARENCY_TEXT =
  'Nội dung phân tích và gợi ý do hệ thống/AI hỗ trợ tạo — hãy luôn đối chiếu SGK/tài liệu chuẩn và tự kiểm chứng bước suy luận.';

export function TransparencyBanner() {
  return (
    <div
      role="note"
      aria-label="Thông báo minh bạch hệ thống"
      className="border-b border-rule bg-subtle px-4 py-1.5 text-[11px] text-muted flex flex-wrap items-center justify-between gap-2 no-print"
    >
      <span className="inline-flex items-center gap-1.5 min-w-0">
        <IconInfo className="w-3.5 h-3.5 shrink-0 text-brand" />
        <span className="truncate sm:whitespace-normal">{AI_TRANSPARENCY_TEXT}</span>
      </span>
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-card border border-rule font-semibold text-heading shrink-0">
        <IconShield className="w-3 h-3 text-ok" />
        100% cục bộ · Không giải bài hộ
      </span>
    </div>
  );
}

export function HealthSafetyNotice() {
  return (
    <div className="callout-warn text-xs">
      <strong>Lưu ý an toàn sức khỏe:</strong> Các gợi ý về giấc ngủ, dinh dưỡng và vận động mang tính giáo dục tổng quát — hãy tham khảo bác sĩ/chuyên gia nếu bạn có bệnh lý nền. Với học sinh THPT hoặc giai đoạn học thuộc nặng, hệ thống mặc định khuyến nghị ngủ đủ <strong>7–8 giờ (5 chu kỳ 90 phút)</strong>; chế độ Siesta chỉ là tùy chọn tham khảo có kiểm soát.
    </div>
  );
}

export function SourceBadge({ source }: { source: string }) {
  return (
    <div className="inline-flex items-center gap-1.5 text-xs text-body bg-brand-soft border border-rule rounded-lg px-2.5 py-1">
      <IconBook className="w-3.5 h-3.5 text-brand shrink-0" />
      <span>
        <span className="font-semibold text-heading">Nguồn đối chiếu:</span> {source}
      </span>
    </div>
  );
}

export function Accordion({
  title,
  subtitle,
  badge,
  badgeTone = 'neutral',
  defaultOpen = false,
  className = '',
  children,
}: {
  title: React.ReactNode;
  subtitle?: string;
  badge?: React.ReactNode;
  badgeTone?: 'neutral' | 'brand' | 'ok' | 'warn' | 'bad' | 'violet';
  defaultOpen?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const badgeCls =
    badgeTone === 'brand'
      ? 'bg-brand-soft text-brand border-transparent'
      : badgeTone === 'ok'
      ? 'bg-ok-soft text-ok border-transparent'
      : badgeTone === 'warn'
      ? 'bg-warn-soft text-warn border-transparent'
      : badgeTone === 'bad'
      ? 'bg-bad-soft text-bad border-transparent'
      : badgeTone === 'violet'
      ? 'bg-violet-ui-soft text-violet-ui border-transparent'
      : 'bg-subtle text-body border-rule';

  return (
    <div className={`card overflow-hidden ${className}`}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-subtle transition-colors duration-200 cursor-pointer"
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold text-heading">{title}</span>
            {badge !== undefined && badge !== null && (
              <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${badgeCls}`}>
                {badge}
              </span>
            )}
          </div>
          {subtitle && <p className="text-xs text-muted mt-0.5">{subtitle}</p>}
        </div>
        <IconChevronDown
          className={`w-4 h-4 text-muted shrink-0 transition-transform duration-200 ${open ? 'rotate-180 text-brand' : ''}`}
        />
      </button>
      {open && <div className="px-4 pb-4 pt-3 border-t border-rule">{children}</div>}
    </div>
  );
}

export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  className = '',
}: {
  items: readonly { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`inline-flex flex-wrap gap-1 p-1 rounded-xl bg-subtle border border-rule ${className}`}
    >
      {items.map((item) => {
        const active = value === item.id;
        return (
          <button
            key={item.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(item.id)}
            className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-all duration-200 cursor-pointer whitespace-nowrap ${
              active
                ? 'bg-card text-brand shadow-card'
                : 'text-body hover:text-heading'
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

export function Pagination({
  page,
  totalItems,
  pageSize = 10,
  onPageChange,
}: {
  page: number;
  totalItems: number;
  pageSize?: number;
  onPageChange: (nextPage: number) => void;
}) {
  if (totalItems <= pageSize) return null;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * pageSize + 1;
  const end = Math.min(totalItems, safePage * pageSize);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 text-xs">
      <span className="text-muted">
        Hiển thị <strong className="text-heading tabular-nums">{start}–{end}</strong> /{' '}
        <strong className="text-heading tabular-nums">{totalItems}</strong> mục
      </span>
      <div className="inline-flex items-center gap-1.5">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          className="btn-ghost min-h-[34px] px-3 py-1 text-xs"
        >
          Trang trước
        </button>
        <span className="px-2.5 py-1 rounded-lg bg-subtle border border-rule font-semibold text-heading tabular-nums">
          Trang {safePage}/{totalPages}
        </span>
        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
          className="btn-ghost min-h-[34px] px-3 py-1 text-xs"
        >
          Trang sau
        </button>
      </div>
    </div>
  );
}

export function ReportErrorButton({
  questionId,
  onReport,
}: {
  questionId: string;
  onReport: (r: ContentReport) => void;
}) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<ContentReport['kind']>('answer_wrong');
  const [note, setNote] = useState('');
  const [sent, setSent] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!note.trim()) return;
    onReport({ id: uid('rep'), question_id: questionId, kind, note: note.trim(), created_at: new Date().toISOString() });
    setNote('');
    setSent(true);
    setTimeout(() => {
      setSent(false);
      setOpen(false);
    }, 900);
  };

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-xs font-medium text-muted hover:text-bad underline cursor-pointer">
        Báo lỗi nội dung / Ghi nhận sai số
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="mt-2 p-3.5 rounded-xl border border-rule bg-subtle space-y-2.5 text-xs w-full">
      <div className="flex items-center justify-between">
        <span className="font-semibold text-heading">Báo lỗi câu {questionId}</span>
        <button type="button" onClick={() => setOpen(false)} className="underline text-muted hover:text-heading cursor-pointer">Đóng</button>
      </div>
      <select value={kind} onChange={(e) => setKind(e.target.value as ContentReport['kind'])} className="input text-xs min-h-[38px]">
        <option value="answer_wrong">Đáp án hoặc phép tính có thể sai</option>
        <option value="unclear">Đề bài / câu chữ chưa rõ</option>
        <option value="source">Nguồn đối chiếu chưa chính xác</option>
        <option value="typo">Lỗi chính tả / ký hiệu</option>
        <option value="other">Khác</option>
      </select>
      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={2}
        placeholder="Mô tả ngắn sai số bạn phát hiện..."
        className="input text-xs"
        required
      />
      <div className="flex items-center gap-2">
        <button type="submit" className="btn-primary min-h-[36px] text-xs px-3 py-1">Lưu báo lỗi</button>
        {sent && <span className="text-ok font-semibold">Đã ghi nhận vào báo cáo kiểm thử.</span>}
      </div>
    </form>
  );
}

export type ToastState = { message: string; tone: 'ok' | 'info' | 'warn' } | null;

export function ToastBanner({ toast, onDismiss }: { toast: ToastState; onDismiss: () => void }) {
  if (!toast) return null;
  const cls =
    toast.tone === 'warn'
      ? 'border-warn bg-warn-soft text-heading'
      : toast.tone === 'info'
      ? 'border-brand bg-brand-soft text-heading'
      : 'border-ok bg-ok-soft text-heading';
  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-32 lg:bottom-20 right-4 z-50 max-w-sm rounded-xl border border-l-4 px-4 py-3 text-sm font-semibold flex items-center gap-3 shadow-card-hover no-print ${cls}`}
    >
      <span>{toast.message}</span>
      <button type="button" onClick={onDismiss} className="text-xs underline shrink-0 cursor-pointer text-muted hover:text-heading" aria-label="Đóng thông báo">
        Đóng
      </button>
    </div>
  );
}
