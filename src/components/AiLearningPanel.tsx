// "AI đã học được gì từ bạn?" Control Panel — Honest local IndexedDB self-correction memory dashboard.
import { useEffect, useMemo, useState } from 'react';
import {
  computeAdaptivePreferences,
  computeSelfDetectionStats,
  deleteFeedbackRule,
  exportAnonymizedEvalCases,
  FEEDBACK_REASON_LABELS,
  listAiFeedback,
  resetAiLearningMemory,
  toggleFeedbackRule,
  type AiFeedbackEntry,
} from '../services/adaptiveLearningService';
import { todayISO } from '../engine/time';
import { IconChevronDown, IconDownload, IconInfo, IconSparkles, IconTrash } from './Icons';

export function AiLearningPanel({
  onNotify,
}: {
  onNotify?: (msg: string, tone?: 'ok' | 'info' | 'warn') => void;
}) {
  const [entries, setEntries] = useState<AiFeedbackEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmReset, setConfirmReset] = useState(false);
  const [scienceOpen, setScienceOpen] = useState(false);

  const reload = async () => {
    setLoading(true);
    const rows = await listAiFeedback();
    setEntries(rows);
    setLoading(false);
  };

  useEffect(() => {
    void reload();
  }, []);

  const stats = useMemo(() => computeSelfDetectionStats(entries), [entries]);
  const prefs = useMemo(() => computeAdaptivePreferences(entries), [entries]);
  const ruleEntries = useMemo(
    () => entries.filter((e) => e.verdict === 'wrong' || e.verdict === 'partial'),
    [entries],
  );

  const handleToggle = async (entry: AiFeedbackEntry) => {
    const nextActive = !entry.active;
    setEntries((prev) => prev.map((e) => (e.id === entry.id ? { ...e, active: nextActive } : e)));
    await toggleFeedbackRule(entry.id, nextActive);
    onNotify?.(nextActive ? 'Đã bật lại quy tắc rút kinh nghiệm.' : 'Đã tạm tắt quy tắc này.', 'info');
  };

  const handleDelete = async (id: string) => {
    setEntries((prev) => prev.filter((e) => e.id !== id));
    await deleteFeedbackRule(id);
    onNotify?.('Đã xóa quy tắc khỏi bộ nhớ cục bộ.', 'info');
  };

  const handleReset = async () => {
    await resetAiLearningMemory();
    setEntries([]);
    setConfirmReset(false);
    onNotify?.('Đã đặt lại bộ nhớ rút kinh nghiệm AI trên máy này.', 'warn');
  };

  const handleExportAnon = () => {
    const json = exportAnonymizedEvalCases(entries);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mindos-ai-flagged-anon-${todayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.('Đã xuất các ca AI sai (ẩn danh hoàn toàn, không chứa API Key).', 'ok');
  };

  return (
    <section className="space-y-5 pb-20">
      <div className="card p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-violet-ui-soft text-violet-ui flex items-center justify-center shrink-0">
              <IconSparkles className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-heading">AI đã học được gì từ bạn?</h2>
              <p className="text-xs text-muted mt-0.5 max-w-2xl">
                <strong>Rút kinh nghiệm từ phản hồi của bạn trên máy này</strong> (lưu trong IndexedDB) — giúp Trợ lý AI tránh lặp lỗi và hợp gu giải thích hơn. Tính năng này <em>không thay đổi mô hình gốc của Google</em>.
              </p>
            </div>
          </div>
        </div>

        {/* Collapsible scientific tooltip */}
        <div className="rounded-xl border border-rule bg-subtle text-xs overflow-hidden">
          <button
            type="button"
            aria-expanded={scienceOpen}
            onClick={() => setScienceOpen((v) => !v)}
            className="w-full px-3.5 py-2 flex items-center justify-between gap-2 font-semibold text-heading cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <IconInfo className="w-3.5 h-3.5 text-brand" />
              Cơ sở khoa học
            </span>
            <IconChevronDown className={`w-4 h-4 text-muted transition-transform ${scienceOpen ? 'rotate-180' : ''}`} />
          </button>
          {scienceOpen && (
            <div className="px-3.5 pb-3 pt-1 border-t border-rule text-body space-y-1 leading-relaxed">
              <p>• <strong>In-Context Memory (Bộ nhớ ngữ cảnh ngắn):</strong> Chỉ chọn tối đa 2 bài học khớp nhất (≤ 80 từ) để nhắc AI trước khi trả lời, giữ nguyên độ nhẹ cho quota API của bạn.</p>
              <p>• <strong>Confidence Calibration (Đối chiếu độ tin cậy):</strong> So sánh mức tin cậy hệ thống dự đoán với đánh giá thật của bạn để nhận diện khi nào cần cảnh báo chặt hơn.</p>
            </div>
          )}
        </div>

        {/* Live Personal Accuracy & Self-Tuning Status */}
        <div className="grid sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl border border-rule bg-subtle p-3.5 space-y-1">
            <div className="text-muted">Tỷ lệ AI trả lời đúng theo đánh giá của bạn</div>
            <div className="text-2xl font-bold text-brand tabular-nums">
              {stats.total > 0 ? `${stats.correctCount}/${stats.total}` : '—'}
              {stats.total > 0 && <span className="text-sm font-semibold text-heading ml-1.5">({stats.accuracyPct}%)</span>}
            </div>
            <div className="text-[11px] text-muted">
              {stats.partialCount} chưa sát ý · {stats.wrongCount} sai/bịa nguồn
            </div>
          </div>

          <div className="rounded-xl border border-rule bg-subtle p-3.5 space-y-1.5">
            <div className="text-muted">Đối chiếu dự đoán độ tin cậy</div>
            <div className="space-y-1 text-[11px] text-heading tabular-nums">
              <div className="flex justify-between">
                <span>Tin cậy cao:</span>
                <strong>{stats.byPredicted.high.correct}/{stats.byPredicted.high.total} đúng</strong>
              </div>
              <div className="flex justify-between">
                <span>Trung bình:</span>
                <strong>{stats.byPredicted.medium.correct}/{stats.byPredicted.medium.total} đúng</strong>
              </div>
              <div className="flex justify-between">
                <span>Cần kiểm chứng:</span>
                <strong>{stats.byPredicted.low.correct}/{stats.byPredicted.low.total} đúng</strong>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-rule bg-subtle p-3.5 space-y-1.5">
            <div className="text-muted">Tự điều chỉnh cục bộ đang bật</div>
            {prefs.tightenedNotice || prefs.conciseNotice ? (
              <div className="space-y-1 text-[11px]">
                {prefs.tightenedNotice && (
                  <div className="px-2 py-1 rounded-lg bg-ok-soft text-ok font-semibold">
                    Đã siết lọc nguồn (≥ {prefs.minRelevanceScore})
                  </div>
                )}
                {prefs.conciseNotice && (
                  <div className="px-2 py-1 rounded-lg bg-brand-soft text-brand font-semibold">
                    Chế độ siêu ngắn gọn (≤ 5 dòng)
                  </div>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-heading">
                Đang dùng mức cân bằng mặc định. Hệ thống tự siết chặt nếu bạn báo ≥ 2 lần suy diễn ngoài nguồn hoặc trả lời quá dài.
              </p>
            )}
          </div>
        </div>

        {/* Action Bar */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            disabled={ruleEntries.length === 0}
            onClick={handleExportAnon}
            className="btn-secondary text-xs min-h-[36px] px-3.5 disabled:opacity-50"
          >
            <IconDownload className="w-3.5 h-3.5" />
            Xuất các ca AI sai (ẩn danh .json)
          </button>

          {!confirmReset ? (
            <button
              type="button"
              disabled={entries.length === 0}
              onClick={() => setConfirmReset(true)}
              className="btn-ghost text-xs min-h-[36px] px-3 text-bad disabled:opacity-50"
            >
              Đặt lại bộ nhớ rút kinh nghiệm
            </button>
          ) : (
            <div className="inline-flex items-center gap-2 rounded-xl border border-bad bg-bad-soft px-3 py-1.5 text-xs">
              <span className="font-semibold text-bad">Xóa toàn bộ quy tắc đã lưu?</span>
              <button type="button" onClick={() => void handleReset()} className="btn-danger text-xs min-h-[30px] px-2.5 py-0.5">
                Xác nhận
              </button>
              <button type="button" onClick={() => setConfirmReset(false)} className="btn-ghost text-xs min-h-[30px] px-2 py-0.5">
                Hủy
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Rules List */}
      <div className="card p-6 space-y-3">
        <h3 className="text-sm font-bold text-heading">
          Quy tắc rút kinh nghiệm từ phản hồi của bạn ({ruleEntries.length})
        </h3>
        {loading ? (
          <p className="text-xs text-muted">Đang tải bộ nhớ cục bộ...</p>
        ) : ruleEntries.length === 0 ? (
          <div className="rounded-xl border border-rule bg-subtle p-5 text-center text-xs text-muted">
            Chưa có góp ý nào cần sửa lỗi. Khi trò chuyện với <strong>Trợ lý Socratic</strong>, bạn có thể bấm <em>"🤔 Chưa sát ý"</em> hoặc <em>"❌ Sai / Bịa nguồn"</em> dưới bất kỳ câu trả lời nào để AI rút kinh nghiệm riêng cho bạn.
          </div>
        ) : (
          <div className="space-y-2.5">
            {ruleEntries.map((item) => {
              const reasonLabel = item.reasonTag !== 'none' ? FEEDBACK_REASON_LABELS[item.reasonTag] : 'Góp ý chung';
              return (
                <article
                  key={item.id}
                  className={`rounded-xl border p-3.5 text-xs space-y-2 transition-opacity ${
                    item.active ? 'border-rule bg-subtle' : 'border-rule bg-card opacity-60'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`px-2 py-0.5 rounded-full font-bold ${item.verdict === 'wrong' ? 'bg-bad-soft text-bad' : 'bg-warn-soft text-warn'}`}>
                        {item.verdict === 'wrong' ? 'Sai / Bịa nguồn' : 'Chưa sát ý'}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-brand-soft text-brand font-semibold">
                        {reasonLabel}
                      </span>
                      <span className="tag py-0 text-[11px]">{item.subject}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-heading">
                        <input
                          type="checkbox"
                          checked={item.active}
                          onChange={() => void handleToggle(item)}
                          aria-label={`Bật quy tắc ${reasonLabel}`}
                          className="accent-indigo-600"
                        />
                        {item.active ? 'Đang bật' : 'Đã tắt'}
                      </label>
                      <button
                        type="button"
                        aria-label="Xóa quy tắc"
                        onClick={() => void handleDelete(item.id)}
                        className="w-7 h-7 rounded-lg text-muted hover:text-bad hover:bg-bad-soft flex items-center justify-center cursor-pointer"
                      >
                        <IconTrash className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {item.userCorrectionRule && (
                    <p className="text-heading font-medium">
                      <strong>Ghi nhớ:</strong> {item.userCorrectionRule}
                    </p>
                  )}
                  {item.querySnippet && (
                    <p className="text-[11px] text-muted truncate">
                      Câu hỏi liên quan: "{item.querySnippet}"
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
