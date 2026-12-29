// 1-Click Demo Preset Profiles (built strictly through MindOS V2's real Rule Engine & schema).
import { defaultState, type MindState } from '../state/schema';
import { buildPlaybook } from '../engine/rules';
import { createCard } from '../engine/srs';
import { addDaysISO, todayISO, uid } from '../engine/time';

export type DemoPresetId = 'thpt_dunning' | 'ielts_procrastinator';

export interface DemoPresetMeta {
  id: DemoPresetId;
  title: string;
  badge: string;
  badgeTone: 'bad' | 'warn';
  subtitle: string;
  highlights: string[];
}

export const DEMO_PROFILES: DemoPresetMeta[] = [
  {
    id: 'thpt_dunning',
    title: 'THPT 12 · Dunning-Kruger',
    badge: 'Gap +3.5',
    badgeTone: 'bad',
    subtitle: 'Tự đánh giá 8.5 nhưng chẩn đoán thực tế 5.0/10 — lộ rõ điểm mù Cấp 3.',
    highlights: ['Khối A00 (Toán – Lí – Hóa)', '5 lỗi sai mẫu + 4 thẻ SRS đến hạn', '1 lần kiểm chứng Holdout 20%'],
  },
  {
    id: 'ielts_procrastinator',
    title: 'IELTS · Trì hoãn & Screen Time',
    badge: '4.5h lướt/ngày',
    badgeTone: 'warn',
    subtitle: 'Ngủ 6.0h, hay trì hoãn & mất tập trung — kích hoạt chống trì hoãn + sửa giấc ngủ.',
    highlights: ['Mục tiêu Band 7.5 (tự khai 6.0)', '4 lỗi Reading/Writing + 4 thẻ SRS', 'Sổ Dopamine 7 ngày + Cam kết ×2'],
  },
];

function pastDueIso(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString();
}

export function buildDemoState(presetId: DemoPresetId): MindState {
  const today = todayISO();
  const base = defaultState();
  base.meta.consent_accepted = true;
  base.meta.age_confirmed_13plus = true;
  base.meta.guardian_ack_under16 = true;
  base.meta.onboarding_done = true;

  if (presetId === 'thpt_dunning') {
    base.profile = {
      track: 'THPT_TLH',
      grade_or_context: 'Lớp 12 · Tổ hợp A00 (Toán - Lí - Hóa)',
      subject_combo: 'A00',
      ielts_skill: '',
      selected_subjects: ['Toán', 'Vật lí', 'Hóa học'],
      self_score: 8.5,
      target_score: 9.0,
      prophetic_enabled: true,
      prophetic_goal: 'Top 5% khối A00 kỳ thi thử cấp tỉnh',
      deadline: addDaysISO(today, 120),
      big_why: 'Đậu ngành Khoa học Máy tính để tự chủ nghề nghiệp.',
      age_band: '16-17',
    };
    base.calibration = {
      level1_pct: 100,
      level2_pct: 50,
      level3_pct: 0,
      actual_score10: 5.0,
      self_score10: 8.5,
      calibration_gap: 3.5,
      detected_biases: [],
      diagnostic_answers: [],
      taken_at: new Date().toISOString(),
    };
    base.cognitive_audit = {
      class_absorption: 4,
      encoding_active: 2,
      thinking_style: 'LOGIC',
      question_reverse_eng: 2,
    };
    base.environment_and_bio = {
      fixed_schedule: [{ id: uid('f'), start: '07:00', end: '11:30', label: 'Học chính khóa' }],
      free_long_slots: [{ id: uid('l'), start: '19:30', end: '21:30', label: 'Tự học tối' }],
      free_micro_slots: [{ id: uid('m'), start: '06:30', end: '06:50', label: 'Ôn thẻ sáng' }],
      study_space_quality: 4,
      has_peer_partner: true,
      weight_kg: 58,
      bed_time: '23:00',
      wake_time: '06:30',
      sleep_hours: 7.5,
      siesta_enabled: false,
      post_meal_fatigue: false,
      exercise_freq: 3,
      water_liters: 2.0,
      screen_time_hours: 2.0,
      study_hours_per_day: 3.5,
      progress_feeling: 3,
      distraction_triggers: ['fear_compare', 'no_retention'],
      continuous_study_min: 25,
      last_break_at: '',
    };
    const pb = buildPlaybook(base);
    base.calibration.detected_biases = pb.detected_biases;
    base.active_playbook = {
      ...base.active_playbook,
      domino_goal: 'Làm chủ toàn bộ chuyên đề Hàm số & Khảo sát (Toán 12) trong 6 tuần',
      core_strategy: pb.core_strategy,
      execution_techniques: pb.execution_techniques,
      bio_fix: pb.bio_fix,
      daily_input_kpi: pb.daily_input_kpi,
      weekly_output_kpi: pb.weekly_output_kpi,
      why_recommended: pb.why_recommended,
      alerts: pb.alerts,
      loss_aversion_pledge: '2 phiên sâu mỗi ngày trước 22h',
      pledge_partner: 'Minh (bạn cùng lớp)',
      pledge_penalty: 'Góp 50.000đ vào quỹ lớp',
      generated_at: new Date().toISOString(),
      cycle_start: today,
      sabbath_day: 0,
      sprint_days: [1, 2, 3, 4, 5],
    };

    const srsSeeds = [
      ['Điều kiện để hàm bậc 3 có 2 cực trị?', "y' = 0 có 2 nghiệm phân biệt (Δ' > 0)."],
      ['Bẫy khi bỏ cơ số bất phương trình logarit?', 'Nếu 0 < a < 1 phải đảo chiều bất đẳng thức & đặt điều kiện biểu thức > 0.'],
      ['Chu kỳ con lắc đơn tỉ lệ với đại lượng nào?', 'T = 2π√(l/g) — tỉ lệ căn bậc hai chiều dài l (hệ SI: mét).'],
      ['Dấu hiệu nhận biết hiệu ứng Dunning-Kruger?', 'Tự đánh giá cao hơn kết quả kiểm tra độc lập ≥ +1.5 điểm.'],
    ];
    base.data_collections.spaced_repetition_queue = srsSeeds.map(([front, back]) => {
      const c = createCard({ front, back, source: 'error' }, new Date(pastDueIso(2)));
      return { ...c, due_at: pastDueIso(1) };
    });

    base.data_collections.error_log_20_80 = [
      {
        id: uid('err'), key: 'demo_thpt_1', topic: 'Logarit & Hàm mũ', track: 'THPT_TLH',
        text: 'Quên đổi chiều bất phương trình khi cơ số 0 < a < 1',
        root_cause: 'misread', origin: 'practice', unsure: true,
        note: 'Luôn kiểm tra miền xác định và độ lớn cơ số trước khi bỏ log.',
        occurrences: 4, created_at: pastDueIso(5), last_seen_at: pastDueIso(1), resolved: false,
      },
      {
        id: uid('err'), key: 'demo_thpt_2', topic: 'Dao động điều hòa', track: 'THPT_TLH',
        text: 'Chưa đổi cm sang m khi tính chu kỳ con lắc đơn',
        root_cause: 'foundation', origin: 'diagnostic', unsure: false,
        note: 'Chuẩn hóa toàn bộ dữ kiện về hệ SI ngay ở Bước 1.',
        occurrences: 3, created_at: pastDueIso(6), last_seen_at: pastDueIso(2), resolved: false,
      },
      {
        id: uid('err'), key: 'demo_thpt_3', topic: 'Hàm số bậc ba', track: 'THPT_TLH',
        text: 'Nhầm điểm cực trị (x) với giá trị cực trị (y)',
        root_cause: 'misread', origin: 'practice', unsure: false,
        note: 'Gạch chân cụm từ cuối đề trước khi bấm máy.',
        occurrences: 2, created_at: pastDueIso(4), last_seen_at: pastDueIso(1), resolved: false,
      },
      {
        id: uid('err'), key: 'demo_thpt_4', topic: 'Phản ứng oxi hóa khử', track: 'THPT_TLH',
        text: 'Quên cân bằng hệ số electron khi có môi trường axit',
        root_cause: 'reasoning', origin: 'manual', unsure: true,
        note: 'Viết tách 2 bán phản ứng trước khi cộng vế.',
        occurrences: 2, created_at: pastDueIso(3), last_seen_at: pastDueIso(1), resolved: false,
      },
      {
        id: uid('err'), key: 'demo_thpt_5', topic: 'Tâm lý phòng thi', track: 'THPT_TLH',
        text: 'Chủ quan câu dễ, không rà lại dấu trừ trước khi nộp',
        root_cause: 'bias', origin: 'holdout', unsure: false,
        note: 'Dành 3 phút cuối kiểm tra Checklist lỗi sai.',
        occurrences: 1, created_at: pastDueIso(2), last_seen_at: pastDueIso(2), resolved: false,
      },
    ];
    base.data_collections.two_column_notes = [
      {
        id: uid('nt'),
        title: 'Khảo sát Hàm số bậc hai & bậc ba',
        left: 'Đỉnh parabol: x = -b / (2a)\nCực trị bậc 3: y\' = 0 có 2 nghiệm',
        right: 'Bẫy dấu trừ khi a < 0\nPhân biệt điểm cực trị (x) vs giá trị (y)',
        created_at: pastDueIso(3), updated_at: pastDueIso(1),
      },
      {
        id: uid('nt'),
        title: 'Động lực học & Dao động',
        left: 'F = m·a\nT = 2π√(l/g)',
        right: 'Đổi cm → m trước khi tính\nLuôn vẽ lực ma sát ngược chiều chuyển động',
        created_at: pastDueIso(2), updated_at: pastDueIso(2),
      },
    ];
    base.data_collections.sticky_monkey_inbox = [
      { id: uid('mk'), text: 'In đề kiểm tra thử Sở 2026', done: false, created_at: pastDueIso(0) },
      { id: uid('mk'), text: 'Mua thêm bút highlight xanh', done: false, created_at: pastDueIso(0) },
    ];
    base.data_collections.seinfeld_streak_dates = [0, -1, -2, -3, -4, -5].map((d) => addDaysISO(today, d));
    base.data_collections.holdout_test_history = [
      { id: uid('ho'), track: 'THPT_TLH', taken_at: pastDueIso(3), answers: [], level1_pct: 100, level2_pct: 50, level3_pct: 50, score10: 6.7 },
    ];
    base.data_collections.focus_sessions = [
      { id: uid('fs'), mode: 'parkinson20', task: 'Giải 3 câu cực trị hàm số', minutes: 20, started_at: new Date().toISOString(), completed: true },
    ];
    base.data_collections.bias_scan = { dunning: 4, herd: 3, confirmation: 4 };
    base.data_collections.screen_time_log = [-3, -2, -1, 0].map((d, i) => ({
      date: addDaysISO(today, d),
      hours: [3.0, 2.5, 2.0, 1.5][i],
    }));
    return base;
  }

  // Preset 2: IELTS Procrastinator
  base.profile = {
    track: 'IELTS',
    grade_or_context: 'IELTS Academic · Ưu tiên Reading & Writing',
    subject_combo: '',
    ielts_skill: 'Reading & Writing',
    selected_subjects: ['IELTS Reading', 'IELTS Writing', 'IELTS Listening', 'IELTS Speaking'],
    self_score: 6.0,
    target_score: 7.5,
    prophetic_enabled: true,
    prophetic_goal: 'Đạt IELTS 7.5+ để tự tin nộp học bổng du học',
    deadline: addDaysISO(today, 90),
    big_why: 'Mở cánh cửa học bổng và làm việc trong môi trường quốc tế.',
    age_band: '18+',
  };
  base.calibration = {
    level1_pct: 100,
    level2_pct: 50,
    level3_pct: 50,
    actual_score10: 5.5,
    self_score10: 6.7,
    calibration_gap: 1.2,
    detected_biases: [],
    diagnostic_answers: [],
    taken_at: new Date().toISOString(),
  };
  base.cognitive_audit = {
    class_absorption: 3,
    encoding_active: 2,
    thinking_style: 'VISUAL',
    question_reverse_eng: 3,
  };
  base.environment_and_bio = {
    fixed_schedule: [{ id: uid('f'), start: '08:00', end: '17:00', label: 'Học / Làm việc ban ngày' }],
    free_long_slots: [{ id: uid('l'), start: '20:00', end: '22:00', label: 'Tự học IELTS buổi tối' }],
    free_micro_slots: [{ id: uid('m'), start: '12:40', end: '13:00', label: 'Active Recall từ vựng' }],
    study_space_quality: 2,
    has_peer_partner: false,
    weight_kg: 62,
    bed_time: '00:30',
    wake_time: '06:30',
    sleep_hours: 6.0,
    siesta_enabled: false,
    post_meal_fatigue: true,
    exercise_freq: 1,
    water_liters: 1.2,
    screen_time_hours: 4.5,
    study_hours_per_day: 1.5,
    progress_feeling: 2,
    distraction_triggers: ['procrastination', 'distraction', 'cow'],
    continuous_study_min: 10,
    last_break_at: '',
  };
  const pb = buildPlaybook(base);
  base.calibration.detected_biases = pb.detected_biases;
  base.active_playbook = {
    ...base.active_playbook,
    domino_goal: 'Cắt 2h Screen Time/ngày & đạt Reading 7.5 ổn định trong 8 tuần',
    core_strategy: pb.core_strategy,
    execution_techniques: pb.execution_techniques,
    bio_fix: pb.bio_fix,
    daily_input_kpi: pb.daily_input_kpi,
    weekly_output_kpi: pb.weekly_output_kpi,
    why_recommended: pb.why_recommended,
    alerts: pb.alerts,
    loss_aversion_pledge: 'Mở app làm 1 phiên Parkinson 20p trước khi chạm mạng xã hội',
    pledge_partner: 'Lan (study buddy)',
    pledge_penalty: 'Tự chuyển 100.000đ vào quỹ học tập',
    generated_at: new Date().toISOString(),
    cycle_start: today,
    sabbath_day: 0,
    sprint_days: [1, 2, 4, 5],
  };

  const ieltsSrs = [
    ['Phân biệt FALSE vs NOT GIVEN trong IELTS Reading?', 'FALSE mâu thuẫn trực tiếp với bài đọc; NOT GIVEN không có đủ thông tin khẳng định hay phủ định.'],
    ['Tự sửa lỗi khi nói IELTS Speaking có bị trừ nặng không?', 'Không — tự sửa tự nhiên ít lần thậm chí tốt cho độ chính xác hơn là nói sai kéo dài.'],
    ['Paraphrase chuẩn tránh lỗi gì?', 'Tránh đổi từ đồng nghĩa máy móc sai sắc thái ngữ cảnh; ưu tiên đổi cấu trúc câu.'],
    ['Chiến thuật bắt đầu khi quá lười học?', 'Quy tắc Kaizen 6 phút: chỉ cam kết làm đúng 1 đoạn ngắn để vượt lực ma sát ban đầu.'],
  ];
  base.data_collections.spaced_repetition_queue = ieltsSrs.map(([front, back]) => {
    const c = createCard({ front, back, source: 'error' }, new Date(pastDueIso(2)));
    return { ...c, due_at: pastDueIso(1) };
  });

  base.data_collections.error_log_20_80 = [
    {
      id: uid('err'), key: 'demo_ielts_1', topic: 'True / False / Not Given', track: 'IELTS',
      text: 'Suy diễn quá mức khiến chọn FALSE thay vì NOT GIVEN',
      root_cause: 'bias', origin: 'practice', unsure: true,
      note: 'Chỉ đối chiếu đúng mệnh đề trong bài đọc, không dùng kiến thức ngoài.',
      occurrences: 4, created_at: pastDueIso(5), last_seen_at: pastDueIso(1), resolved: false,
    },
    {
      id: uid('err'), key: 'demo_ielts_2', topic: 'Writing Task 2', track: 'IELTS',
      text: 'Dành 30 phút tìm ý "hoàn hảo" nhưng trễ giờ viết Body 2',
      root_cause: 'bias', origin: 'manual', unsure: false,
      note: 'Giới hạn 5 phút lập dàn ý (luật Parkinson).',
      occurrences: 3, created_at: pastDueIso(4), last_seen_at: pastDueIso(1), resolved: false,
    },
    {
      id: uid('err'), key: 'demo_ielts_3', topic: 'Listening Section 3', track: 'IELTS',
      text: 'Bỏ lỡ đáp án vì mải sửa lại câu trước (switching cost)',
      root_cause: 'misread', origin: 'practice', unsure: true,
      note: 'Chấp nhận bỏ qua câu đã lỡ để không mất dây chuyền.',
      occurrences: 2, created_at: pastDueIso(3), last_seen_at: pastDueIso(1), resolved: false,
    },
    {
      id: uid('err'), key: 'demo_ielts_4', topic: 'Collocations', track: 'IELTS',
      text: 'Học từ vựng rời rạc không theo ngữ cảnh câu mẫu',
      root_cause: 'foundation', origin: 'manual', unsure: false,
      note: 'Nén vào Ghi chú 2 Cột Hẹp + ôn Ebbinghaus.',
      occurrences: 2, created_at: pastDueIso(2), last_seen_at: pastDueIso(1), resolved: false,
    },
  ];
  base.data_collections.two_column_notes = [
    {
      id: uid('nt'),
      title: 'IELTS Reading · Bẫy TFNG',
      left: 'FALSE\nNOT GIVEN',
      right: 'Ngược nghĩa hoàn toàn với bài đọc\nBài không đề cập / không đủ căn cứ suy ra',
      created_at: pastDueIso(2), updated_at: pastDueIso(1),
    },
  ];
  base.data_collections.sticky_monkey_inbox = [
    { id: uid('mk'), text: 'Tắt thông báo TikTok & YouTube Shorts', done: false, created_at: pastDueIso(0) },
  ];
  base.data_collections.seinfeld_streak_dates = [0, -1, -2, -3].map((d) => addDaysISO(today, d));
  base.data_collections.focus_sessions = [
    { id: uid('fs'), mode: 'parkinson20', task: 'Đọc Passage 1 (bấm giờ 20p)', minutes: 20, started_at: new Date().toISOString(), completed: true },
  ];
  base.data_collections.bias_scan = { present: 5, herd: 4, sunk: 3, procrastination: 5 };
  base.data_collections.screen_time_log = [-4, -3, -2, -1, 0].map((d, i) => ({
    date: addDaysISO(today, d),
    hours: [5.5, 5.0, 4.5, 4.5, 3.5][i],
  }));
  return base;
}
