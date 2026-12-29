// Entry Consent & Purpose Gate (AI Education Criteria #1, #4, #5, #7, #8).
import React, { useState } from 'react';
import { HealthSafetyNotice } from './Common';
import { IconCheck, IconShield, IconSparkles } from './Icons';
import { DEMO_PROFILES, type DemoPresetId } from '../data/demoProfiles';

export interface ConsentPayload {
  age_band: '13-15' | '16-17' | '18+';
  age_confirmed_13plus: boolean;
  guardian_ack_under16: boolean;
}

export function ConsentGate({
  onAccept,
  onImport,
  onLoadDemo,
}: {
  onAccept: (payload: ConsentPayload) => void;
  onImport: (fileText: string) => void;
  onLoadDemo: (presetId: DemoPresetId) => void;
}) {
  const [ageBand, setAgeBand] = useState<'13-15' | '16-17' | '18+' | ''>('');
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [guardianAck, setGuardianAck] = useState(false);
  const [importErr, setImportErr] = useState('');
  const [showDemoPicker, setShowDemoPicker] = useState(false);

  const canProceed =
    ageBand !== '' && agreeTerms && (ageBand !== '13-15' || guardianAck);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        onImport(String(reader.result ?? ''));
      } catch (err) {
        setImportErr(err instanceof Error ? err.message : 'Không đọc được tệp.');
      } finally {
        input.value = '';
      }
    };
    reader.readAsText(file);
  };

  return (
    <main className="flex-1 bg-canvas text-body px-4 py-10">
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="card p-6 sm:p-8 space-y-3 border-t-4 border-t-brand">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-soft text-brand text-xs font-semibold">
            <IconShield className="w-3.5 h-3.5" />
            MindOS v2.0 · Hệ điều hành 4 tầng
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold text-heading tracking-tight leading-tight">
            Hệ điều hành Tư duy Học tập Cá nhân hóa
          </h1>
          <p className="text-sm sm:text-base text-body max-w-prose leading-relaxed">
            Chẩn đoán năng lực qua 3 cấp độ Bloom, phát hiện điểm mù tư duy và kê đơn phác đồ tinh gọn kết nối 4 tầng: Sinh học não bộ → Tâm lý & Môi trường → Chiến lược 20/80 → Kỹ thuật học & Ghi nhớ.
          </p>
        </header>

        <section className="grid sm:grid-cols-2 gap-4">
          <div className="card p-5 border-l-4 border-l-ok space-y-2">
            <h2 className="text-base font-bold text-heading flex items-center gap-2">
              <IconCheck className="w-4 h-4 text-ok" />
              Phạm vi hỗ trợ & Đầu ra
            </h2>
            <ul className="text-sm text-body space-y-1.5 list-disc pl-4">
              <li><strong>3 nhánh mục tiêu:</strong> THPT (Toán – Lí – Hóa), IELTS, Tự học Kỹ năng / Lập trình.</li>
              <li><strong>Đầu ra:</strong> Phác đồ tinh gọn (1 Core + ≤2 Kỹ thuật + 1 Bio-Fix), Time Blocking, Sổ Lỗi Sai 20/80 và lịch Ebbinghaus.</li>
              <li><strong>Kiểm chứng được:</strong> Mọi câu hỏi đều có <em>Nguồn đối chiếu</em>; mọi phương pháp có <em>Cơ sở khoa học</em>.</li>
            </ul>
          </div>

          <div className="card p-5 border-l-4 border-l-bad space-y-2">
            <h2 className="text-base font-bold text-heading">Những gì MindOS KHÔNG làm</h2>
            <ul className="text-sm text-body space-y-1.5 list-disc pl-4">
              <li><strong>Không giải bài hộ:</strong> Đáp án bị khóa mặc định cho tới khi bạn khóa dữ kiện và nhập suy luận thử.</li>
              <li><strong>Không thay thế giáo viên hay bác sĩ:</strong> Khuyến nghị sinh học chỉ mang tính giáo dục.</li>
              <li><strong>Không thu thập định danh nhạy cảm:</strong> Không hỏi SĐT, địa chỉ nhà hay CCCD.</li>
            </ul>
          </div>
        </section>

        <section className="card p-6 space-y-5">
          <div className="space-y-2">
            <h2 className="text-base font-bold text-heading">Chính sách dữ liệu (Privacy-First) & Độ tuổi</h2>
            <p className="text-sm text-body leading-relaxed">
              Toàn bộ hồ sơ và bài làm được lưu <strong>100% cục bộ trên trình duyệt của bạn</strong> (<code className="text-xs bg-subtle px-1.5 py-0.5 rounded-md">localStorage</code>). Bạn có thể Xuất (.json), Nhập (.json) hoặc Xóa vĩnh viễn bất cứ lúc nào.
            </p>
            <HealthSafetyNotice />
          </div>

          <fieldset className="space-y-2.5">
            <legend className="text-sm font-semibold text-heading">Xác nhận độ tuổi (khuyến nghị từ 13 tuổi trở lên):</legend>
            <div className="grid sm:grid-cols-3 gap-2.5">
              {(
                [
                  ['13-15', '13 – 15 tuổi (cần phụ huynh/GV đồng hành)'],
                  ['16-17', '16 – 17 tuổi (THPT)'],
                  ['18+', '18 tuổi trở lên'],
                ] as const
              ).map(([val, lbl]) => (
                <label
                  key={val}
                  className={`flex items-start gap-2.5 p-3.5 rounded-xl border cursor-pointer text-sm transition-colors ${
                    ageBand === val
                      ? 'border-brand bg-brand-soft font-semibold text-heading'
                      : 'border-rule bg-subtle hover:border-brand text-body'
                  }`}
                >
                  <input
                    type="radio"
                    name="age_band"
                    value={val}
                    checked={ageBand === val}
                    onChange={() => setAgeBand(val)}
                    className="mt-1"
                  />
                  <span>{lbl}</span>
                </label>
              ))}
            </div>
          </fieldset>

          {ageBand === '13-15' && (
            <label className="flex items-start gap-2.5 text-sm p-3.5 rounded-xl bg-warn-soft border border-warn text-heading cursor-pointer">
              <input
                type="checkbox"
                checked={guardianAck}
                onChange={(e) => setGuardianAck(e.target.checked)}
                className="mt-1"
              />
              <span>
                Tôi dưới 16 tuổi và có sự đồng hành / đồng ý của phụ huynh hoặc giáo viên khi sử dụng MindOS.
              </span>
            </label>
          )}

          <label className="flex items-start gap-2.5 text-sm text-heading cursor-pointer">
            <input
              type="checkbox"
              checked={agreeTerms}
              onChange={(e) => setAgreeTerms(e.target.checked)}
              className="mt-1"
            />
            <span>
              Tôi hiểu rõ phạm vi hỗ trợ, nguyên tắc không làm bài hộ, lưu ý sức khỏe và đồng ý lưu dữ liệu cục bộ trên trình duyệt này.
            </span>
          </label>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              disabled={!canProceed}
              onClick={() =>
                onAccept({
                  age_band: ageBand as '13-15' | '16-17' | '18+',
                  age_confirmed_13plus: true,
                  guardian_ack_under16: ageBand === '13-15' ? guardianAck : true,
                })
              }
              className="btn-hero px-6"
            >
              Đồng ý và bắt đầu chẩn đoán
            </button>

            <label className="btn-secondary cursor-pointer">
              Nhập hồ sơ cũ (.json)
              <input type="file" accept="application/json,.json" onChange={handleFile} className="sr-only" />
            </label>

            <button
              type="button"
              onClick={() => setShowDemoPicker((v) => !v)}
              className="btn-ghost border-brand text-brand hover:bg-brand-soft"
            >
              <IconSparkles className="w-4 h-4" />
              Xem nhanh với Hồ sơ mẫu
            </button>
          </div>

          {showDemoPicker && (
            <div className="rounded-2xl border border-brand bg-brand-soft p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-heading">Chọn 1 hồ sơ mẫu để khám phá ngay cả 6 tab</span>
                <button
                  type="button"
                  onClick={() => setShowDemoPicker(false)}
                  className="text-xs underline text-muted hover:text-heading cursor-pointer"
                >
                  Đóng
                </button>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                {DEMO_PROFILES.map((p) => (
                  <div key={p.id} className="card p-4 space-y-2.5 flex flex-col justify-between">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-heading">{p.title}</h3>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            p.badgeTone === 'bad' ? 'bg-bad-soft text-bad' : 'bg-warn-soft text-warn'
                          }`}
                        >
                          {p.badge}
                        </span>
                      </div>
                      <p className="text-xs text-body">{p.subtitle}</p>
                      <ul className="text-[11px] text-muted list-disc pl-4 space-y-0.5">
                        {p.highlights.map((h) => (
                          <li key={h}>{h}</li>
                        ))}
                      </ul>
                    </div>
                    <button
                      type="button"
                      onClick={() => onLoadDemo(p.id)}
                      className="btn-primary text-xs min-h-[38px] w-full"
                    >
                      Mở ngay hồ sơ này
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
          {importErr && <p className="text-sm text-bad font-semibold">{importErr}</p>}
        </section>
      </div>
    </main>
  );
}
