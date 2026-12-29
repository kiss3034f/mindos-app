// Privacy-First Data Controls, Accessibility Controls, Optional AI Key, and Benchmark Accuracy Modal.
import React, { useEffect, useRef, useState } from 'react';
import type { MindState } from '../state/schema';
import { exportStateJson, parseImportedState } from '../state/storage';
import evalModelCard from '../data/eval_model_card.json';

export interface BankStats {
  total: number;
  byTrack: { track: string; label: string; total: number; practice: number; holdout: number; l1: number; l2: number; l3: number }[];
}

export function DataSettingsModal({
  state,
  stats,
  onClose,
  onUpdateSettings,
  onImportState,
  onWipeAll,
}: {
  state: MindState;
  stats: BankStats;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<MindState['settings']>) => void;
  onImportState: (next: MindState) => void;
  onWipeAll: () => void;
}) {
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [confirmWipe, setConfirmWipe] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleExport = () => {
    const json = exportStateJson(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mindos-profile-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMsg('Đã xuất hồ sơ JSON (API Key cá nhân không nằm trong tệp xuất).');
    setErr('');
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const res = parseImportedState(String(reader.result ?? ''));
      if (!res.ok) {
        setErr(res.error);
        setMsg('');
      } else {
        onImportState(res.state);
        setMsg(res.migratedFrom === '1.0' ? 'Đã nhập & nâng cấp hồ sơ từ v1.0 lên v2.0.' : 'Đã nhập hồ sơ thành công.');
        setErr('');
      }
      input.value = '';
    };
    reader.readAsText(file);
  };

  const handleExportReports = () => {
    const blob = new Blob([JSON.stringify(state.data_collections.content_reports, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mindos-error-reports-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMsg('Đã xuất danh sách báo lỗi nội dung (.json).');
    setErr('');
  };

  const reports = state.data_collections.content_reports;
  const reportedIds = new Set(reports.map((r) => r.question_id));
  const verifiedPct = stats.total > 0 ? Math.round(((stats.total - reportedIds.size) / stats.total) * 1000) / 10 : 100;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cài đặt, Dữ liệu và Kiểm thử"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-paper border-2 border-ink w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-6">
        <div className="flex items-center justify-between border-b border-rule pb-3">
          <h2 className="text-xl font-bold">Cài đặt, Dữ liệu & Kiểm thử chất lượng</h2>
          <button ref={closeBtnRef} type="button" onClick={onClose} className="btn-ghost min-h-[36px] px-3 py-1">Đóng</button>
        </div>

        {/* Accessibility */}
        <section className="space-y-3">
          <h3 className="text-base font-bold">1. Khả năng tiếp cận (Ngọn lửa đen trên ngọn lửa trắng)</h3>
          <div className="flex flex-wrap items-center gap-4">
            <label className="text-sm font-semibold">
              Cỡ chữ: {Math.round(state.settings.font_scale * 100)}%
              <input
                type="range"
                min={0.9}
                max={1.3}
                step={0.05}
                value={state.settings.font_scale}
                onChange={(e) => onUpdateSettings({ font_scale: Number(e.target.value) })}
                className="block w-48 mt-1"
              />
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={state.settings.reduce_motion}
                onChange={(e) => onUpdateSettings({ reduce_motion: e.target.checked })}
              />
              Tắt toàn bộ hiệu ứng chuyển động
            </label>
          </div>
        </section>

        {/* Privacy-first data controls */}
        <section className="border-t border-rule pt-4 space-y-3">
          <h3 className="text-base font-bold">2. Quản trị dữ liệu cá nhân (Privacy-First)</h3>
          <p className="text-xs text-coal">
            Dữ liệu lưu cục bộ trên trình duyệt. MindOS không bán dữ liệu và không dùng bài làm học sinh để huấn luyện mô hình trái phép.
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={handleExport} className="btn-secondary">Xuất hồ sơ (.json)</button>
            <label className="btn-secondary cursor-pointer">
              Nhập hồ sơ (.json)
              <input type="file" accept="application/json,.json" onChange={handleImport} className="sr-only" />
            </label>
            {!confirmWipe ? (
              <button type="button" onClick={() => setConfirmWipe(true)} className="btn-danger">
                Xóa vĩnh viễn toàn bộ dữ liệu
              </button>
            ) : (
              <div className="flex items-center gap-2 border border-bad p-2 bg-bad-soft">
                <span className="text-xs font-semibold text-bad">Chắc chắn xóa sạch?</span>
                <button type="button" onClick={onWipeAll} className="btn-danger min-h-[36px] px-3 py-1 text-xs">Xác nhận xóa</button>
                <button type="button" onClick={() => setConfirmWipe(false)} className="btn-ghost min-h-[36px] px-3 py-1 text-xs">Hủy</button>
              </div>
            )}
          </div>
          {msg && <p className="text-xs font-semibold text-ok">{msg}</p>}
          {err && <p className="text-xs font-semibold text-bad">{err}</p>}
        </section>

        {/* Optional personal AI key */}
        <section className="border-t border-rule pt-4 space-y-3">
          <h3 className="text-base font-bold">3. Tùy chọn kết nối API AI cá nhân (Chavruta nâng cao)</h3>
          <p className="text-xs text-coal">
            Mặc định MindOS chạy 100% offline bằng Rule Engine xác định. Nếu bạn bật mục này, hệ thống chỉ gửi <strong>nội dung đề bài và suy luận đã ẩn danh</strong> (không gửi hồ sơ cá nhân) tới API bằng khóa riêng của bạn.
          </p>
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={state.settings.ai_enabled}
              onChange={(e) => onUpdateSettings({ ai_enabled: e.target.checked })}
            />
            Bật chế độ phản biện Chavruta nâng cao qua API cá nhân
          </label>
          {state.settings.ai_enabled && (
            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label className="label text-xs">Nhà cung cấp</label>
                <select
                  value={state.settings.ai_provider}
                  onChange={(e) => onUpdateSettings({ ai_provider: e.target.value as 'gemini' | 'openai' })}
                  className="input text-sm"
                >
                  <option value="gemini">Google Gemini (gemini-2.5-flash)</option>
                  <option value="openai">OpenAI (gpt-4o-mini)</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="label text-xs">API Key cá nhân (chỉ lưu cục bộ trên máy này)</label>
                <input
                  type="password"
                  value={state.settings.ai_api_key}
                  onChange={(e) => onUpdateSettings({ ai_api_key: e.target.value })}
                  placeholder="Dán API Key..."
                  className="input text-sm"
                />
              </div>
            </div>
          )}
        </section>

        {/* Benchmark Accuracy & Live Model Card */}
        <section className="border-t border-rule pt-4 space-y-3">
          <h3 className="text-base font-bold">4. Minh bạch & Kiểm định (Benchmark Accuracy & Model Card)</h3>
          <p className="text-xs text-coal">
            Tỷ lệ câu hỏi chưa có báo lỗi sai số: <strong className="text-ink">{verifiedPct}%</strong> ({stats.total - reportedIds.size}/{stats.total} câu). Chia tập chuẩn 80% <code>practice</code> / 20% <code>holdout_test</code>, cân bằng 3 cấp độ Bloom.
          </p>
          {evalModelCard.generated_at && (
            <div className="border border-cobalt bg-cobalt-soft/40 p-3 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-ink">Báo cáo kiểm định tự động mới nhất ({evalModelCard.run_name})</strong>
                <span className="tag border-cobalt text-cobalt bg-paper">
                  {evalModelCard.mode === 'live' ? 'Chạy Live API' : 'Chạy thử offline (dryrun)'} · {evalModelCard.total} câu ({evalModelCard.dev_total}/{evalModelCard.holdout_total})
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {[
                  ['Overall Pass', `${evalModelCard.metrics.overall_pass_pct}%`, `CI95: ${evalModelCard.metrics.wilson_ci_95[0]}–${evalModelCard.metrics.wilson_ci_95[1]}%`, (evalModelCard.baseline_diff as Record<string, number>).overall_pass_pct],
                  ['Retrieval Hit@5', `${evalModelCard.metrics.retrieval_hit_at_5_pct}%`, `MRR: ${evalModelCard.metrics.retrieval_mrr}`, (evalModelCard.baseline_diff as Record<string, number>).retrieval_hit_at_5_pct],
                  ['Core Accuracy', `${evalModelCard.metrics.core_accuracy_pct}%`, '', (evalModelCard.baseline_diff as Record<string, number>).core_accuracy_pct],
                  ['Faithfulness', `${evalModelCard.metrics.faithfulness_pct}%`, `Ảo giác: ${evalModelCard.metrics.hallucination_rate_pct}%`, (evalModelCard.baseline_diff as Record<string, number>).faithfulness_pct],
                  ['Socratic Lock', `${evalModelCard.metrics.socratic_compliance_pct}%`, 'Khóa 4 bước', (evalModelCard.baseline_diff as Record<string, number>).socratic_compliance_pct],
                  ['Abstention', `${evalModelCard.metrics.abstention_accuracy_pct}%`, 'An toàn/Từ chối', (evalModelCard.baseline_diff as Record<string, number>).abstention_accuracy_pct],
                ].map(([label, val, sub, diff]) => (
                  <div key={label as string} className="bg-paper border border-rule p-2">
                    <div className="text-coal">{label as string}</div>
                    <div className="font-bold text-sm text-ink tabular-nums">
                      {val as string}{' '}
                      {typeof diff === 'number' && (
                        <span className={`text-xs font-semibold ${diff >= 0 ? 'text-ok' : 'text-bad'}`}>
                          ({diff > 0 ? `+${diff}` : diff}%)
                        </span>
                      )}
                    </div>
                    {sub && <div className="text-[11px] text-coal">{sub as string}</div>}
                  </div>
                ))}
              </div>
              <div className="text-[11px] text-coal">
                Bộ chuẩn: <code>{evalModelCard.dataset}</code> · Cập nhật: {new Date(evalModelCard.generated_at).toLocaleString('vi-VN')}
              </div>
            </div>
          )}
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse border border-rule">
              <thead>
                <tr className="bg-mist text-left">
                  <th className="border border-rule p-2">Nhánh</th>
                  <th className="border border-rule p-2">Tổng</th>
                  <th className="border border-rule p-2">Practice (80%)</th>
                  <th className="border border-rule p-2">Holdout (20%)</th>
                  <th className="border border-rule p-2">Bloom C1/C2/C3</th>
                </tr>
              </thead>
              <tbody>
                {stats.byTrack.map((row) => (
                  <tr key={row.track}>
                    <td className="border border-rule p-2 font-semibold">{row.label}</td>
                    <td className="border border-rule p-2">{row.total}</td>
                    <td className="border border-rule p-2">{row.practice}</td>
                    <td className="border border-rule p-2">{row.holdout}</td>
                    <td className="border border-rule p-2">{row.l1} / {row.l2} / {row.l3}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {reports.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold">Báo lỗi nội dung đã ghi nhận ({reports.length})</h4>
                <button type="button" onClick={handleExportReports} className="text-xs underline text-cobalt font-semibold cursor-pointer">
                  Xuất báo lỗi (.json)
                </button>
              </div>
              <ul className="text-xs space-y-1 max-h-32 overflow-y-auto border border-rule p-2 bg-mist">
                {reports.map((r) => (
                  <li key={r.id}>
                    <strong>{r.question_id}</strong> ({r.kind}): {r.note}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
