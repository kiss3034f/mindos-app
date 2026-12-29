// Automated End-to-End Browser Verification for MindOS V2 (Desktop 1280x800 + Mobile 390x844).
// Uses playwright-core + installed system Chrome (or Edge fallback).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const pwDir = process.env.PW_RUNNER_DIR || path.join(os.tmpdir(), 'pw-runner', 'node_modules', 'playwright-core');
const { chromium } = require(pwDir);

const TARGET_URL = process.env.TARGET_URL || 'http://127.0.0.1:4174/';
const SCREENSHOT_DIR =
  process.env.SCREENSHOT_DIR ||
  'C:\\Users\\Admin\\.gemini\\antigravity\\brain\\fe97e671-4d22-4f47-9df3-37754054ab78\\scratch';

const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
];
const executablePath = CHROME_CANDIDATES.find((p) => fs.existsSync(p));
if (!executablePath) throw new Error('No system Chrome or Edge executable found.');

fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const results = [];
function pass(name, detail = '') {
  results.push({ name, ok: true, detail });
  console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
}

const sampleV1State = {
  meta: {
    version: '1.0',
    consent_accepted: true,
    age_confirmed_13plus: true,
    guardian_ack_under16: true,
    onboarding_done: true,
    created_at: '2026-12-01T08:00:00.000Z',
    last_updated: '2026-12-10T08:00:00.000Z',
  },
  settings: { font_scale: 1, reduce_motion: false, ai_enabled: false, ai_provider: 'gemini', ai_api_key: '' },
  profile: {
    track: 'THPT_TLH',
    grade_or_context: 'Lớp 12 A00',
    subject_combo: '',
    ielts_skill: '',
    self_score: 7,
    target_score: 9,
    prophetic_enabled: false,
    prophetic_goal: '',
    deadline: '2027-06-25',
    big_why: 'Đậu ngành CNTT',
    age_band: '16-17',
  },
  calibration: {
    level1_pct: 50,
    level2_pct: 50,
    level3_pct: 50,
    actual_score10: 5,
    self_score10: 7,
    calibration_gap: 2,
    detected_biases: ['dunning'],
    diagnostic_answers: [],
    taken_at: '2026-12-01T08:10:00.000Z',
  },
  cognitive_audit: { class_absorption: 3, encoding_active: 2, thinking_style: 'LOGIC', question_reverse_eng: 2 },
  environment_and_bio: {
    fixed_schedule: [{ id: 'f1', start: '07:00', end: '11:30', label: 'Trường' }],
    free_long_slots: [{ id: 'l1', start: '19:30', end: '21:30', label: 'Tối' }],
    free_micro_slots: [{ id: 'm1', start: '06:30', end: '06:50', label: 'Sáng' }],
    study_space_quality: 4,
    has_peer_partner: true,
    weight_kg: 55,
    bed_time: '23:00',
    wake_time: '06:30',
    sleep_hours: 7.5,
    siesta_enabled: false,
    post_meal_fatigue: false,
    exercise_freq: 3,
    water_liters: 2,
    screen_time_hours: 2,
    study_hours_per_day: 3,
    progress_feeling: 3,
    distraction_triggers: ['procrastination'],
  },
  active_playbook: {
    domino_goal: 'Hàm số bậc hai V1',
    core_strategy: 'foundation_recall',
    execution_techniques: ['holdout_error_checklist', 'anti_procrastination'],
    bio_fix: 'bio_maintain',
    daily_input_kpi: 'KPI ngày',
    weekly_output_kpi: 'KPI tuần',
    zanshin_ritual: ['Dọn bàn'],
    loss_aversion_pledge: '2 phiên mỗi ngày',
    pledge_partner: 'Minh',
    pledge_penalty: '50k',
    why_recommended: [{ target: 'foundation_recall', reasons: ['L1 = 50%'] }],
    alerts: ['Cảnh báo Dunning-Kruger mẫu'],
    weights: {},
    generated_at: '2026-12-01T08:10:00.000Z',
    cycle_start: '2026-12-01',
    sabbath_day: 0,
    sprint_days: [1, 2],
  },
  data_collections: {
    error_log_20_80: [
      {
        id: 'e1',
        key: 'ham so v1',
        text: 'Sai dấu Δ V1',
        topic: 'Hàm số V1',
        track: 'THPT_TLH',
        root_cause: 'reasoning',
        origin: 'diagnostic',
        unsure: false,
        note: 'Kiểm tra dấu',
        occurrences: 2,
        created_at: '2026-12-01T08:15:00.000Z',
        last_seen_at: '2026-12-05T08:15:00.000Z',
        resolved: false,
      },
    ],
    spaced_repetition_queue: [],
    two_column_notes: [
      {
        id: 'n1',
        title: 'Ghi chú V1 bảo toàn',
        left: 'Ý chính V1',
        right: 'Ví dụ V1',
        created_at: '2026-12-02T00:00:00.000Z',
        updated_at: '2026-12-02T00:00:00.000Z',
      },
    ],
    mnemonics_cards: [],
    sticky_monkey_inbox: [],
    seinfeld_streak_dates: ['2026-12-27', '2026-12-28'],
    holdout_test_history: [],
    content_reports: [],
    practice_history: [],
    focus_sessions: [],
    weekly_reviews: [],
    kumon_goals: [],
    checklists: {},
    bias_scan: {},
    screen_time_log: [],
    skill_debt: [],
    pareto_wizard: {},
    jewish_lab: {},
    visualization_log: [],
  },
};

(async () => {
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  const consoleErrors = [];
  const pageErrors = [];

  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      acceptDownloads: true,
    });
    const page = await context.newPage();
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. V1 -> V2 LocalStorage Migration
    await page.goto(TARGET_URL, { waitUntil: 'domcontentloaded' });
    await page.evaluate((v1) => {
      window.localStorage.clear();
      window.localStorage.setItem('mindos.v1', JSON.stringify(v1));
    }, sampleV1State);
    await page.reload({ waitUntil: 'domcontentloaded' });

    await page.getByRole('heading', { name: 'Hồ sơ & Phác đồ 20/80' }).waitFor();
    const migrated = await page.evaluate(() => JSON.parse(window.localStorage.getItem('mindos.v2') || 'null'));
    assert.ok(migrated, 'mindos.v2 should be saved after migration');
    assert.equal(migrated.meta.version, '2.0');
    assert.equal(migrated.active_playbook.domino_goal, 'Hàm số bậc hai V1');
    assert.equal(migrated.data_collections.two_column_notes[0].title, 'Ghi chú V1 bảo toàn');
    assert.equal(migrated.data_collections.error_log_20_80[0].topic, 'Hàm số V1');
    assert.deepEqual(migrated.data_collections.seinfeld_streak_dates, ['2026-12-27', '2026-12-28']);
    pass('V1 -> V2 LocalStorage migration', 'mindos.v2 created with version 2.0 & all V1 records intact');

    // 2. Fresh Full Flow (Consent + 4-stage Onboarding -> Tab 1 Lean System Cap)
    await page.evaluate(() => window.localStorage.clear());
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText('Những gì MindOS KHÔNG làm').waitFor();
    await page.getByText('16 – 17 tuổi (THPT)').click();
    await page.getByText(/Tôi hiểu rõ phạm vi hỗ trợ/).click();
    await page.getByRole('button', { name: 'Đồng ý và bắt đầu chẩn đoán' }).click();

    // Stage 1
    await page.getByLabel(/Big Why/).fill('Đậu ngành Khoa học Máy tính để tự chủ nghề nghiệp');
    await page.getByRole('button', { name: /Sang Giai đoạn 2/ }).click();

    // Stage 2 (6 diagnostic items)
    for (let i = 0; i < 6; i++) {
      await page.locator('article').nth(i).locator('input[type="radio"]').first().check();
    }
    await page.getByRole('button', { name: /Sang Giai đoạn 3/ }).click();

    // Stage 3
    await page.getByRole('button', { name: /Sang Giai đoạn 4/ }).click();

    // Stage 4
    await page.getByRole('button', { name: /Hoàn tất & Kê đơn Phác đồ 20\/80/ }).click();
    await page.getByRole('heading', { name: 'Hồ sơ & Phác đồ 20/80' }).waitFor();
    await page.getByText('Tổng quan hành động hôm nay').waitFor().catch(() => {});
    await page.getByLabel('Tổng quan hành động hôm nay').waitFor();
    await page.getByText('Vì sao hệ thống chọn phương pháp này cho bạn?').first().waitFor();

    const freshState = await page.evaluate(() => JSON.parse(window.localStorage.getItem('mindos.v2') || 'null'));
    assert.ok(freshState.active_playbook.core_strategy);
    assert.ok(freshState.active_playbook.execution_techniques.length <= 2, 'Lean System Cap violated');
    assert.ok(freshState.active_playbook.bio_fix);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'v2-desktop-tab1.png'), fullPage: true });
    pass(
      'Onboarding -> Tab 1 Lean System Cap',
      `core=${freshState.active_playbook.core_strategy}, tech=${freshState.active_playbook.execution_techniques.length}, bio=${freshState.active_playbook.bio_fix}`,
    );

    // 3. Tab 2 Focus & Persisted Water-Filter + Interoception + Sticky Monkey + Seinfeld
    await page.getByRole('button', { name: '2. Trạm Tập trung' }).click();
    await page.getByRole('button', { name: 'Bắt đầu', exact: true }).click();
    await page.getByText(/bắt buộc bạn nhập 1 đầu việc siêu cụ thể/).waitFor();
    await page.getByLabel(/Đầu việc siêu cụ thể/).fill('Giải 3 câu Hàm số');
    await page.getByRole('button', { name: 'Ghi nhận xong' }).click();
    await page.getByPlaceholder('Ghi nhanh ý nghĩ vặt...').fill('Mua bút bi đen');
    await page.getByRole('button', { name: 'Xả', exact: true }).click();
    await page.getByText('Mua bút bi đen').waitFor();
    await page.getByRole('button', { name: 'Giảm stress / Bình tĩnh' }).click();
    await page.getByText('Hít vào nhẹ qua mũi').waitFor();
    await page.getByRole('button', { name: '3. Phòng 4 bước' }).click();
    await page.getByRole('button', { name: '2. Trạm Tập trung' }).click();
    const afterSwitch = await page.evaluate(() => JSON.parse(window.localStorage.getItem('mindos.v2') || 'null'));
    assert.ok(afterSwitch.environment_and_bio.continuous_study_min > 0, 'Water-Filter should persist across tab switch');
    pass('Tab 2 Focus, Water-Filter persistence, Interoception, Monkey Inbox', `continuous_study_min=${afterSwitch.environment_and_bio.continuous_study_min}`);

    // 4. Tab 3 4-Step Answer Lock & Balanced Pre-Test 80/20
    await page.getByRole('button', { name: '3. Phòng 4 bước' }).click();
    assert.equal(await page.getByText('Câu hỏi phản biện ngược (Chavruta):').count(), 0, 'Explanation must stay locked in Step 1');
    await page.getByPlaceholder(/Đề hỏi vận tốc/).fill('Tìm yêu cầu cuối và dữ kiện chính');
    await page.getByRole('button', { name: /Đã khóa dữ kiện/ }).click();

    const unlockBtn = page.getByRole('button', { name: /Chốt suy luận & Mở khóa phân tích/ });
    assert.equal(await unlockBtn.isDisabled(), true, 'Unlock button must be disabled before option & reasoning');
    await page.locator('input[name="trial_opt"]').first().check();
    await page.getByPlaceholder(/Trình bày ngắn bước suy luận/).fill('Áp dụng công thức cơ bản từ dữ kiện đề bài');
    assert.equal(await unlockBtn.isDisabled(), false);
    await unlockBtn.click();

    await page.getByText('Câu hỏi phản biện ngược (Chavruta):').waitFor();
    await page.getByRole('button', { name: /Sang Bước 4/ }).click();
    const srsBeforeVariant = (await page.evaluate(() => JSON.parse(window.localStorage.getItem('mindos.v2')).data_collections.spaced_repetition_queue.length));
    await page.getByPlaceholder(/Nếu đề đổi chiều/).fill('Nếu đổi dấu hệ số a thì đỉnh parabol đổi thế nào?');
    await page.getByPlaceholder(/Tóm tắt cách giải/).fill('Đổi dấu a làm parabol quay ngược bề lõm.');
    await page.getByRole('button', { name: 'Lưu vào Active Recall & Ebbinghaus' }).click();
    const srsAfterVariant = (await page.evaluate(() => JSON.parse(window.localStorage.getItem('mindos.v2')).data_collections.spaced_repetition_queue.length));
    assert.equal(srsAfterVariant, srsBeforeVariant + 1, 'Variant question must add +1 SRS card');

    // Check balanced Pre-Test 80/20
    await page.getByRole('button', { name: /Pre-Test 80\/20/ }).click();
    const preText = await page.locator('main').innerText();
    assert.ok(preText.includes('Cấp 1') && preText.includes('Cấp 2') && preText.includes('Cấp 3'), 'Pre-Test must span Bloom L1, L2, L3');
    pass('Tab 3 4-Step Lock & Balanced Pre-Test 80/20', `SRS cards: ${srsBeforeVariant} -> ${srsAfterVariant}`);

    // 5. Tab 4 Memory Studio (Active Recall Diff + Editable 2-Column Note)
    await page.getByRole('button', { name: '4. Xưởng Ghi nhớ' }).click();
    await page.getByRole('button', { name: 'Active Recall Giấy Trắng' }).click();
    await page.getByPlaceholder(/Dán đoạn định nghĩa/).fill('Định luật Newton hai nói gia tốc tỷ lệ thuận với lực tác dụng');
    await page.getByRole('button', { name: /Ẩn tài liệu/ }).click();
    await page.getByPlaceholder(/Viết tự do/).fill('Định luật Newton hai nói gia tốc');
    await page.getByRole('button', { name: /So sánh đối chiếu/ }).click();
    await page.getByText(/Độ phủ từ khóa:/).waitFor();
    await page.getByRole('button', { name: 'Lưu thành thẻ Ebbinghaus' }).click();
    await page.getByText(/hàng đợi Ebbinghaus/).waitFor();

    await page.getByRole('button', { name: 'Ghi chú 2 Cột Hẹp' }).click();
    await page.getByPlaceholder(/Động lực học chất điểm/).fill('Động học V2');
    await page.getByPlaceholder(/Mỗi ý 1 dòng ngắn/).fill('v = v0 + at');
    await page.getByPlaceholder(/Viết gọn đối xứng/).fill('Đổi km/h sang m/s');
    await page.getByRole('button', { name: 'Lưu trang ghi chú 2 cột hẹp' }).click();
    await page.getByRole('button', { name: 'Sửa', exact: true }).click();
    await page.getByPlaceholder(/Động lực học chất điểm/).fill('Động học V2 (đã sửa)');
    await page.getByRole('button', { name: 'Cập nhật ghi chú' }).click();
    await page.getByText('Động học V2 (đã sửa)').waitFor();
    pass('Tab 4 Active Recall diff & editable 2-Column Notes');

    // 6. Tab 5 Error Log & Holdout 20% Isolation + Closed-Loop +24h SRS
    await page.getByRole('button', { name: '5. Sổ Lỗi & Holdout' }).click();
    await page.getByRole('button', { name: /Làm bài Kiểm chứng độc lập Holdout/ }).click();
    const holdoutArticles = page.locator('section').filter({ hasText: 'Tập Kiểm chứng độc lập (Holdout 20%)' }).locator('article');
    const hCount = await holdoutArticles.count();
    assert.equal(hCount, 6, 'Holdout test must contain 6 questions');
    const srsBeforeHoldout = await page.evaluate(() => JSON.parse(window.localStorage.getItem('mindos.v2')).data_collections.spaced_repetition_queue.length);
    for (let i = 0; i < 6; i++) {
      // Pick options and mark unsure on all 6 so every item creates a closed-loop Error + SRS card check
      await holdoutArticles.nth(i).locator('input[type="radio"]').first().check();
      await holdoutArticles.nth(i).getByLabel(/Chưa chắc chắn/).check();
    }
    await page.getByRole('button', { name: /Nộp bài Kiểm chứng Holdout/ }).click();
    await page.getByText(/Kết quả Kiểm chứng Holdout 20%:/).waitFor();
    const afterHoldout = await page.evaluate(() => JSON.parse(window.localStorage.getItem('mindos.v2')));
    assert.ok(afterHoldout.data_collections.holdout_test_history.length === 1);
    assert.ok(afterHoldout.data_collections.spaced_repetition_queue.length > srsBeforeHoldout, 'Holdout errors/unsure must add +24h SRS cards');
    const newestCard = afterHoldout.data_collections.spaced_repetition_queue[afterHoldout.data_collections.spaced_repetition_queue.length - 1];
    const diffHours = (new Date(newestCard.due_at).getTime() - new Date(newestCard.created_at).getTime()) / 3600000;
    assert.ok(diffHours >= 23.9 && diffHours <= 24.1, `Expected +24h due_at, got ${diffHours}h`);
    // Verify 0% overlap between holdout IDs and diagnostic (practice) IDs
    const diagIds = new Set(afterHoldout.calibration.diagnostic_answers.map((a) => a.question_id));
    const hoIds = afterHoldout.data_collections.holdout_test_history[0].answers.map((a) => a.question_id);
    assert.equal(hoIds.filter((id) => diagIds.has(id)).length, 0, 'Holdout must have 0% overlap with diagnostic/practice IDs');
    pass('Tab 5 Holdout 20% isolation & +24h closed-loop SRS', `SRS: ${srsBeforeHoldout} -> ${afterHoldout.data_collections.spaced_repetition_queue.length}, first due=${diffHours.toFixed(1)}h`);

    // 7. Tab 6 Bio-Mind Lab (Teen guardrail, Galpin 55kg->110ml, Socrates 5-Whys Detox, Opportunity Cost)
    await page.getByRole('button', { name: '6. Bio-Mind Lab' }).click();
    await page.getByText(/Lưu ý lứa tuổi THPT/).waitFor();
    await page.getByRole('button', { name: 'Nước Galpin & Glucose' }).click();
    await page.getByText('110 ml').waitFor();
    await page.getByRole('button', { name: 'Quét 13 Bẫy tâm lý' }).click();
    const detoxBtns = page.getByRole('button', { name: /Giải độc:/ });
    assert.equal(await detoxBtns.count(), 13, 'Must render all 13 cognitive biases');
    await detoxBtns.first().click();
    await page.getByPlaceholder('Trả lời lần 1...').fill('Vì muốn theo kịp bạn bè');
    await page.getByRole('button', { name: /Lưu nhật ký 5 lần/ }).click();
    await page.getByText(/Đã lưu nhật ký giải độc/).waitFor();
    await page.getByRole('button', { name: 'Chi phí cơ hội & Hình dung' }).click();
    await page.getByText(/đ\/năm/).waitFor();
    pass('Tab 6 Bio-Mind Lab', 'Teen guardrail, Galpin 110ml, 13 Biases + Socrates 5-Whys, Opportunity Cost');

    // 8. Privacy Round-Trip (Settings Escape close -> Export -> Wipe -> Re-import -> Exact restore)
    await page.getByRole('button', { name: 'Cài đặt & Dữ liệu' }).click();
    await page.getByRole('dialog').waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await page.getByRole('dialog').count(), 0, 'Modal should close on Escape');

    await page.getByRole('button', { name: 'Cài đặt & Dữ liệu' }).click();
    await page.getByText('90').first().waitFor();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Xuất hồ sơ (.json)' }).click(),
    ]);
    const exportPath = path.join(SCREENSHOT_DIR, 'exported-mindos-v2.json');
    await download.saveAs(exportPath);
    const exportedObj = JSON.parse(fs.readFileSync(exportPath, 'utf8'));
    assert.equal(exportedObj.settings.ai_api_key, '', 'API key must be stripped from export');

    await page.getByRole('button', { name: 'Xóa vĩnh viễn toàn bộ dữ liệu' }).click();
    await page.getByRole('button', { name: 'Xác nhận xóa' }).click();
    await page.getByText('Những gì MindOS KHÔNG làm').waitFor();

    // Re-import from Consent Gate
    await page.locator('input[type="file"]').setInputFiles(exportPath);
    await page.getByRole('heading', { name: 'Hồ sơ & Phác đồ 20/80' }).waitFor();
    const restored = await page.evaluate(() => JSON.parse(window.localStorage.getItem('mindos.v2')));
    assert.equal(restored.data_collections.two_column_notes[0].title, 'Động học V2 (đã sửa)');
    assert.equal(restored.data_collections.detox_journal.length, 1);
    assert.equal(restored.data_collections.holdout_test_history.length, 1);
    pass('Privacy Round-Trip & Modal Escape', 'Export -> Wipe -> Re-import restored notes, detox journal, holdout history');

    // 9. Mobile 390x844 Zero Horizontal Overflow across all 6 tabs
    await page.setViewportSize({ width: 390, height: 844 });
    const tabNames = [
      '1. Hồ sơ & 20/80',
      '2. Trạm Tập trung',
      '3. Phòng 4 bước',
      '4. Xưởng Ghi nhớ',
      '5. Sổ Lỗi & Holdout',
      '6. Bio-Mind Lab',
    ];
    for (const t of tabNames) {
      await page.getByRole('button', { name: t }).click();
      await page.waitForTimeout(100);
      const dims = await page.evaluate(() => ({
        scrollW: document.documentElement.scrollWidth,
        innerW: window.innerWidth,
      }));
      assert.ok(dims.scrollW <= dims.innerW + 1, `Horizontal overflow on mobile tab "${t}": ${dims.scrollW} > ${dims.innerW}`);
      if (t === '2. Trạm Tập trung') {
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'v2-mobile-tab2.png'), fullPage: true });
      }
    }
    pass('Mobile 390x844 responsive check', '0 horizontal overflow on all 6 tabs');

    assert.equal(consoleErrors.length, 0, `Console errors: ${consoleErrors.join(' | ')}`);
    assert.equal(pageErrors.length, 0, `Page errors: ${pageErrors.join(' | ')}`);
    pass('Runtime cleanliness', '0 console errors, 0 page errors');

    console.log(`\nALL ${results.length} E2E CHECKS PASSED.`);
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error('\nE2E FAILED:', err);
  process.exit(1);
});
