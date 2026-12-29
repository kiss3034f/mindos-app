// Entry Consent & Purpose Gate (AI Education Criteria #1, #4, #5, #7, #8).
import React, { useState } from 'react';
import { HealthSafetyNotice } from './Common';

export interface ConsentPayload {
  age_band: '13-15' | '16-17' | '18+';
  age_confirmed_13plus: boolean;
  guardian_ack_under16: boolean;
}

export function ConsentGate({
  onAccept,
  onImport,
}: {
  onAccept: (payload: ConsentPayload) => void;
  onImport: (fileText: string) => void;
}) {
  const [ageBand, setAgeBand] = useState<'13-15' | '16-17' | '18+' | ''>('');
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [guardianAck, setGuardianAck] = useState(false);
  const [importErr, setImportErr] = useState('');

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
    <main className="min-h-screen bg-paper text-ink px-4 py-10">
      <div className="max-w-3xl mx-auto space-y-8">
        <header className="border-b-2 border-ink pb-6">
          <p className="text-sm font-semibold text-cobalt mb-2">MindOS v2.0 · Hệ điều hành 4 tầng</p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight leading-tight">
            Hệ điều hành Tư duy Học tập Cá nhân hóa
          </h1>
          <p className="mt-3 text-base text-coal max-w-prose">
            MindOS chẩn đoán năng lực qua 3 cấp độ nhận thức Bloom, phát hiện điểm mù tư duy và kê đơn một phác đồ tinh gọn kết nối 4 tầng: Sinh học não bộ → Tâm lý & Môi trường → Chiến lược 20/80 → Kỹ thuật học & Ghi nhớ.
          </p>
        </header>

        <section className="grid sm:grid-cols-2 gap-6">
          <div className="border-l-4 border-ink pl-4 space-y-2">
            <h2 className="text-base font-bold">Phạm vi hỗ trợ & Đầu ra</h2>
            <ul className="text-sm text-coal space-y-1.5 list-disc pl-4">
              <li><strong>3 nhánh mục tiêu:</strong> Học sinh THPT (Toán – Lí – Hóa), Luyện thi IELTS, Tự học kỹ năng / Lập trình.</li>
              <li><strong>Đầu ra:</strong> Phác đồ tinh gọn (1 Chiến lược + tối đa 2 Kỹ thuật + 1 Gói Sinh học), lịch Time Blocking, Sổ Lỗi Sai 20/80 và lịch ôn Ebbinghaus.</li>
              <li><strong>Kiểm chứng được:</strong> Mọi câu hỏi đều có <em>Nguồn đối chiếu</em>; mọi phương pháp có <em>Cơ sở khoa học</em> và giải thích <em>Vì sao chọn cho bạn</em>.</li>
            </ul>
          </div>

          <div className="border-l-4 border-bad pl-4 space-y-2">
            <h2 className="text-base font-bold">Những gì MindOS KHÔNG làm</h2>
            <ul className="text-sm text-coal space-y-1.5 list-disc pl-4">
              <li><strong>Không giải bài hộ:</strong> Đáp án bị khóa mặc định; bạn phải khóa dữ kiện và nhập suy luận thử trước khi mở phân tích.</li>
              <li><strong>Không thay thế giáo viên hay bác sĩ:</strong> Mọi khuyến nghị sinh học chỉ mang tính giáo dục.</li>
              <li><strong>Không thu thập định danh nhạy cảm:</strong> Không hỏi SĐT, địa chỉ nhà hay CCCD.</li>
            </ul>
          </div>
        </section>

        <section className="border border-rule p-5 space-y-4">
          <h2 className="text-base font-bold">Chính sách dữ liệu (Privacy-First) & Độ tuổi</h2>
          <p className="text-sm text-coal">
            Toàn bộ hồ sơ và bài làm được lưu <strong>100% cục bộ trên trình duyệt của bạn</strong> (<code className="text-xs bg-mist px-1 py-0.5">localStorage</code>). MindOS không bán dữ liệu và không thu thập bài làm học sinh để huấn luyện mô hình trái phép. Bạn có thể Xuất (.json), Nhập (.json) hoặc Xóa vĩnh viễn toàn bộ dữ liệu bất cứ lúc nào. Nếu bật tùy chọn API AI cá nhân sau này, hệ thống chỉ gửi nội dung bài tập đã ẩn danh.
          </p>
          <HealthSafetyNotice />

          <fieldset className="pt-2 space-y-2">
            <legend className="text-sm font-semibold text-ink">Xác nhận độ tuổi (khuyến nghị từ 13 tuổi trở lên):</legend>
            <div className="grid sm:grid-cols-3 gap-2">
              {(
                [
                  ['13-15', '13 – 15 tuổi (cần phụ huynh/GV đồng hành)'],
                  ['16-17', '16 – 17 tuổi (THPT)'],
                  ['18+', '18 tuổi trở lên'],
                ] as const
              ).map(([val, lbl]) => (
                <label
                  key={val}
                  className={`flex items-start gap-2 p-3 border cursor-pointer text-sm ${
                    ageBand === val ? 'border-cobalt bg-cobalt-soft font-semibold' : 'border-rule hover:border-ink'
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
            <label className="flex items-start gap-2.5 text-sm p-3 bg-warn-soft border border-warn cursor-pointer">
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

          <label className="flex items-start gap-2.5 text-sm cursor-pointer">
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

          <div className="flex flex-wrap items-center gap-3 pt-2">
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
              className="btn-primary"
            >
              Đồng ý và bắt đầu chẩn đoán
            </button>

            <label className="btn-ghost cursor-pointer">
              Nhập hồ sơ cũ (.json)
              <input type="file" accept="application/json,.json" onChange={handleFile} className="sr-only" />
            </label>
          </div>
          {importErr && <p className="text-sm text-bad font-semibold">{importErr}</p>}
        </section>
      </div>
    </main>
  );
}
