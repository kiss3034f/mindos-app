// Shared UI primitives: AI transparency banner, scientific citation block, content error report modal.
import React, { useState } from 'react';
import type { ContentReport } from '../state/schema';
import { uid } from '../engine/time';

export const AI_TRANSPARENCY_TEXT =
  'Nội dung phân tích và gợi ý do hệ thống/AI hỗ trợ tạo — hãy luôn đối chiếu SGK/tài liệu chuẩn và tự kiểm chứng bước suy luận.';

export function TransparencyBanner() {
  return (
    <div
      role="note"
      aria-label="Thông báo minh bạch hệ thống"
      className="border-b border-rule bg-mist px-4 py-2 text-xs text-coal flex flex-wrap items-center justify-between gap-2 no-print"
    >
      <span>{AI_TRANSPARENCY_TEXT}</span>
      <span className="font-semibold text-ink">100% cục bộ · Không giải bài hộ</span>
    </div>
  );
}

export function HealthSafetyNotice() {
  return (
    <div className="callout-warn text-xs mt-3">
      <strong>Lưu ý an toàn sức khỏe:</strong> Các gợi ý về giấc ngủ, dinh dưỡng và vận động mang tính giáo dục tổng quát — hãy tham khảo bác sĩ/chuyên gia nếu bạn có bệnh lý nền. Với học sinh THPT hoặc giai đoạn học thuộc nặng, hệ thống mặc định khuyến nghị ngủ đủ <strong>7–8 giờ (5 chu kỳ 90 phút)</strong>; chế độ Siesta chỉ là tùy chọn tham khảo có kiểm soát.
    </div>
  );
}

export function SourceBadge({ source }: { source: string }) {
  return (
    <div className="text-xs text-coal border-l-2 border-cobalt pl-2.5 py-0.5">
      <span className="font-semibold text-ink">Nguồn đối chiếu:</span> {source}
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
      <button type="button" onClick={() => setOpen(true)} className="text-xs underline text-coal hover:text-bad cursor-pointer">
        Báo lỗi nội dung / Ghi nhận sai số
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="mt-2 p-3 border border-rule bg-mist space-y-2 text-xs">
      <div className="flex items-center justify-between">
        <span className="font-semibold text-ink">Báo lỗi câu {questionId}</span>
        <button type="button" onClick={() => setOpen(false)} className="underline text-coal">Đóng</button>
      </div>
      <select value={kind} onChange={(e) => setKind(e.target.value as ContentReport['kind'])} className="input text-xs min-h-[36px]">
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
      ? 'border-warn bg-warn-soft text-ink'
      : toast.tone === 'info'
      ? 'border-cobalt bg-cobalt-soft text-ink'
      : 'border-ok bg-ok-soft text-ink';
  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-4 right-4 z-50 max-w-sm border-2 px-4 py-3 text-sm font-semibold flex items-center gap-3 shadow-sm no-print ${cls}`}
    >
      <span>{toast.message}</span>
      <button type="button" onClick={onDismiss} className="text-xs underline shrink-0 cursor-pointer" aria-label="Đóng thông báo">
        Đóng
      </button>
    </div>
  );
}
