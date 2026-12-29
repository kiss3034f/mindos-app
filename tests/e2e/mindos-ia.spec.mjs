// Automated Playwright E2E Verification for MindOS 4-Space IA + 3-Level Progression + Intent Launcher.
// Checks BOTH Desktop (1280x800) and Mobile (390x844).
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
  'C:\\Users\\Admin\\.gemini\\antigravity\\brain\\fac06452-61af-4e76-bf7a-ec5011a0b0fe\\scratch';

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

    // 1. V1 -> V2 Migration lands on Hôm nay
    await page.goto(TARGET_URL, { waitUntil: 'domcontentloaded' });
    await page.evaluate((v1) => {
      window.localStorage.clear();
      window.localStorage.setItem('mindos.v1', JSON.stringify(v1));
    }, sampleV1State);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Hôm nay học gì?' }).waitFor();
    const migrated = await page.evaluate(() => JSON.parse(window.localStorage.getItem('mindos.v2') || 'null'));
    assert.equal(migrated.meta.version, '2.0');
    assert.equal(migrated.active_playbook.domino_goal, 'Hàm số bậc hai V1');
    assert.equal(migrated.data_collections.two_column_notes[0].title, 'Ghi chú V1 bảo toàn');
    assert.ok(Array.isArray(migrated.data_collections.custom_sources));
    pass('V1 -> V2 migration & Hôm nay landing', 'All V1 records preserved + custom_sources defaulted');

    // 2. Fresh Consent + 4-stage Onboarding -> Quick-start mini-guide + 4-Item Sidebar
    await page.evaluate(() => window.localStorage.clear());
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText('16 – 17 tuổi (THPT)').click();
    await page.getByText(/Tôi hiểu rõ phạm vi hỗ trợ/).click();
    await page.getByRole('button', { name: 'Đồng ý và bắt đầu chẩn đoán' }).click();

    await page.getByLabel(/Big Why/).fill('Đậu ngành Khoa học Máy tính');
    await page.getByRole('button', { name: /Sang Giai đoạn 2/ }).click();
    for (let i = 0; i < 6; i++) {
      await page.locator('article').nth(i).locator('input[type="radio"]').first().check();
    }
    await page.getByRole('button', { name: /Sang Giai đoạn 3/ }).click();
    await page.getByRole('button', { name: /Sang Giai đoạn 4/ }).click();
    await page.getByRole('button', { name: /Hoàn tất & Kê đơn Phác đồ 20\/80/ }).click();

    await page.getByRole('heading', { name: 'Hôm nay học gì?' }).waitFor();
    await page.getByRole('heading', { name: 'Bắt đầu từ đâu trong 30 giây?' }).waitFor();

    // Verify strictly 4 items in desktop sidebar
    const sidebarButtons = page.locator('aside nav[aria-label="4 không gian làm việc"] button');
    assert.equal(await sidebarButtons.count(), 4, 'Desktop sidebar must have strictly 4 nav items');
    const sidebarLabels = await sidebarButtons.allInnerTexts();
    assert.deepEqual(
      sidebarLabels.map((s) => s.trim()),
      ['Hôm nay', 'Phòng Học', 'Tiến độ & Lỗi sai', 'Kho Phương pháp'],
    );
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'ia-desktop-today.png'), fullPage: true });

    // Dismiss quick-start mini-guide persistently
    await page.getByRole('button', { name: 'Đã hiểu, ẩn hướng dẫn' }).click();
    assert.equal(await page.getByRole('heading', { name: 'Bắt đầu từ đâu trong 30 giây?' }).count(), 0);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: 'Hôm nay học gì?' }).waitFor();
    assert.equal(await page.getByRole('heading', { name: 'Bắt đầu từ đâu trong 30 giây?' }).count(), 0, 'Mini-guide dismissal must persist');
    pass('4-item Sidebar & dismissible 30s mini-guide', sidebarLabels.join(' | '));

    // 3. Progressive Level Banner & Preview All Levels toggle
    await page.getByText('Cấp 1: Vào guồng', { exact: true }).waitFor();
    const previewBtn = page.getByRole('button', { name: /Xem trước mọi cấp độ/ });
    assert.equal(await previewBtn.getAttribute('aria-pressed'), 'false');
    await previewBtn.click();
    await page.getByRole('button', { name: /Đang xem trước mọi cấp độ/ }).waitFor();
    // Turn back off so we test Level 1 collapsed drawer behavior next
    await page.getByRole('button', { name: /Đang xem trước mọi cấp độ/ }).click();
    await page.getByRole('button', { name: 'Xem trước mọi cấp độ' }).waitFor();
    pass('Progressive Level Banner & Preview toggle');

    // 4. Intent Launcher Card #1: Đang lười / Khó tập trung -> Focus Timer (Zen mode + Zanshin + Kaizen 6p)
    await page.getByRole('button', { name: /Đang lười \/ Khó tập trung/ }).click();
    await page.getByRole('heading', { name: 'Phòng Học' }).waitFor();
    await page.getByRole('button', { name: /Đang bật: Không xao nhãng/ }).waitFor();
    await page.getByRole('button', { name: 'Kaizen 6p' }).waitFor();
    await page.getByText('Nghi thức Zanshin trước khi bấm chạy').waitFor();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'ia-desktop-focus-zen.png'), fullPage: true });
    pass('Intent #1 -> Focus Timer (Parkinson 20p / Kaizen 6p / Zanshin / Zen)');

    // 5. Intent Launcher Card #2: Học bài mới / Nhớ lý thuyết -> Active Recall + SRS + Level 3 Drawer + Custom Source Studio
    await page.locator('aside nav[aria-label="4 không gian làm việc"]').getByRole('button', { name: 'Hôm nay' }).click();
    await page.getByRole('button', { name: /Học bài mới \/ Nhớ lý thuyết/ }).click();
    await page.getByRole('tab', { name: 'Ghi nhớ & Ôn tập' }).waitFor();
    await page.getByText(/Khung Giấy Trắng \(Active Recall\)/).waitFor();

    // Verify Level 3 drawer collapsed by default for Level 1 user
    const advDrawer = page.getByRole('button', { name: /Kỹ thuật nâng cao \(Cấp 3\)/ });
    assert.equal(await advDrawer.getAttribute('aria-expanded'), 'false', 'Level 3 drawer must be collapsed by default for Level 1');
    await advDrawer.click();
    await page.getByRole('button', { name: /Ghi chú 2 Cột Hẹp/ }).click();
    await page.getByPlaceholder(/Động lực học chất điểm/).fill('Ghi chú Cấp 3 IA');
    await page.getByPlaceholder(/Mỗi ý 1 dòng ngắn/).fill('Ý trái IA');
    await page.getByPlaceholder(/Viết gọn đối xứng/).fill('Ý phải IA');
    await page.getByRole('button', { name: 'Lưu trang ghi chú 2 cột hẹp' }).click();
    await page.getByText('Ghi chú Cấp 3 IA').waitFor();

    // Open Custom Source Studio from Memory tab link
    await page.getByRole('button', { name: /Mở Kho Nguồn cá nhân/ }).click();
    await page.getByRole('heading', { name: /Kho Nguồn cá nhân/ }).waitFor();
    await page.getByLabel(/Tiêu đề nguồn/).fill('Đề cương Dao động');
    await page.getByLabel(/Nội dung tài liệu/).fill('Chu kỳ con lắc đơn T = 2pi * sqrt(l / g), cần đổi cm sang m trước khi tính.');
    await page.getByRole('button', { name: 'Lưu vào Kho Nguồn cá nhân' }).click();
    await page.getByText('Đề cương Dao động').waitFor();
    await page.getByRole('button', { name: '+ Thẻ Ebbinghaus' }).click();
    pass('Intent #2 -> Active Recall, Level 3 drawer, Custom Source Studio');

    // 6. Intent Launcher Card #3: Luyện đề / Gỡ lỗi sai nhảm -> 4-Step Lab + Multi-Subject Picker + 4-Step Answer Lock
    await page.locator('aside nav[aria-label="4 không gian làm việc"]').getByRole('button', { name: 'Hôm nay' }).click();
    await page.getByRole('button', { name: /Luyện đề \/ Gỡ lỗi sai nhảm/ }).click();
    await page.getByText('Môn luyện đề:').waitFor();
    await page.getByRole('button', { name: 'Toán', exact: true }).click();
    const afterSubj = await page.evaluate(() => JSON.parse(window.localStorage.getItem('mindos.v2')));
    assert.ok((afterSubj.profile.selected_subjects || []).includes('Toán'), 'Multi-Subject Picker must persist selected_subjects');
    assert.equal(await page.getByText('Câu hỏi phản biện ngược (Chavruta):').count(), 0, '4-Step Answer Lock must stay locked in Step 1');
    await page.getByPlaceholder(/Đề hỏi vận tốc/).fill('Khóa dữ kiện kiểm thử IA');
    await page.getByRole('button', { name: /Đã khóa dữ kiện/ }).click();
    const unlockBtn = page.getByRole('button', { name: /Chốt suy luận & Mở khóa phân tích/ });
    assert.equal(await unlockBtn.isDisabled(), true, 'Step 2 unlock must remain disabled until choice + reasoning');
    pass('Intent #3 -> 4-Step Lab + Multi-Subject Picker + Answer Lock');

    // 7. Intent Launcher Card #4: Mệt mỏi / Mất phương hướng -> Vault Recovery + Sleep/Water/Bias
    await page.locator('aside nav[aria-label="4 không gian làm việc"]').getByRole('button', { name: 'Hôm nay' }).click();
    await page.getByRole('button', { name: /Mệt mỏi \/ Mất phương hướng/ }).click();
    await page.getByRole('heading', { name: 'Kho Phương pháp' }).waitFor();
    await page.getByRole('heading', { name: /Kiểm tra phục hồi nhanh & Phác đồ 20\/80/ }).waitFor();

    // Test Level Filter & Purpose Filter inside Kho Phương pháp
    const totalCards = await page.locator('main article').count();
    assert.ok(totalCards >= 15, `Expected full method vault catalog, got ${totalCards}`);
    await page.getByRole('button', { name: 'Cấp 3', exact: true }).click();
    const lv3Cards = await page.locator('main article').count();
    assert.ok(lv3Cards > 0 && lv3Cards < totalCards, `Level 3 filter should narrow cards (${lv3Cards}/${totalCards})`);
    await page.getByRole('button', { name: 'Ghi nhớ lâu', exact: true }).click();
    const lv3MemCards = await page.locator('main article').count();
    assert.equal(lv3MemCards, 2, `Level 3 + Ghi nhớ lâu should show exactly 2 cards, got ${lv3MemCards}`);
    const firstCardText = await page.locator('main article').first().innerText();
    assert.ok(firstCardText.includes('Cấp 3') && firstCardText.includes('Ghi nhớ lâu') && firstCardText.includes('Dùng khi nào:'));
    await page.getByRole('button', { name: 'Đặt lại bộ lọc' }).click();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'ia-desktop-vault.png'), fullPage: true });

    // Open Bio-Mind Lab 13 Biases tool from Vault
    await page.getByRole('button', { name: /Mở Quét 13 Bẫy/ }).click();
    await page.getByRole('button', { name: /Giải độc:/ }).first().waitFor();
    assert.equal(await page.getByRole('button', { name: /Giải độc:/ }).count(), 13);
    pass('Intent #4 -> Recovery panel, Vault Level/Purpose filters, 13 Biases', `total=${totalCards}, C3=${lv3Cards}, C3+Mem=${lv3MemCards}`);

    // 8. Progress Space: all 5 sub-tabs intact
    await page.locator('aside nav[aria-label="4 không gian làm việc"]').getByRole('button', { name: 'Tiến độ & Lỗi sai' }).click();
    await page.getByRole('heading', { name: 'Năng lực 3 cấp độ Bloom' }).waitFor();
    await page.getByRole('button', { name: 'Sổ Lỗi Sai 20/80' }).click();
    await page.getByText('Top 20% Nút thắt cổ chai').waitFor();
    await page.getByRole('button', { name: 'Holdout 20%' }).click();
    await page.getByRole('button', { name: /Làm bài Kiểm chứng độc lập Holdout/ }).waitFor();
    await page.getByRole('button', { name: 'Chuỗi Seinfeld 30 ngày' }).click();
    await page.getByRole('heading', { name: 'Lưới Seinfeld 30 ngày' }).waitFor();
    await page.getByRole('button', { name: 'Minh bạch & Model Card' }).click();
    await page.getByText('8 tiêu chí EdTech an toàn & minh bạch').waitFor();
    pass('Progress space 5 sub-tabs', 'Bloom, Errors, Holdout, Seinfeld, Model Card + 8 EdTech criteria');

    // 9. BYOK Socratic Chatbox & Export/Import JSON round-trip
    await page.getByRole('button', { name: 'Mở Trợ lý Socratic' }).click();
    await page.getByRole('dialog', { name: 'Trợ lý Socratic' }).waitFor();
    await page.getByPlaceholder(/Gõ suy luận thử/).fill('Hỏi ngược giúp tôi bóc tách mục tiêu');
    await page.getByRole('button', { name: 'Gửi tin nhắn' }).click();
    await page.getByText('Trợ lý Cục bộ').first().waitFor();
    await page.getByRole('button', { name: 'Đóng Trợ lý Socratic' }).click();

    await page.getByRole('button', { name: 'Cài đặt & Dữ liệu' }).click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Xuất hồ sơ (.json)' }).click(),
    ]);
    const exportPath = path.join(SCREENSHOT_DIR, 'ia-exported.json');
    await download.saveAs(exportPath);
    const exported = JSON.parse(fs.readFileSync(exportPath, 'utf8'));
    assert.equal(exported.settings.ai_api_key, '');
    await page.getByRole('button', { name: 'Xóa vĩnh viễn toàn bộ dữ liệu' }).click();
    await page.getByRole('button', { name: 'Xác nhận xóa' }).click();
    await page.locator('input[type="file"]').setInputFiles(exportPath);
    await page.getByRole('heading', { name: 'Hôm nay học gì?' }).waitFor();
    const restored = await page.evaluate(() => JSON.parse(window.localStorage.getItem('mindos.v2')));
    assert.equal(restored.data_collections.custom_sources[0].title, 'Đề cương Dao động');
    assert.ok((restored.profile.selected_subjects || []).includes('Toán'));
    pass('BYOK Chatbox & Export/Import JSON round-trip');

    // 10. Mobile 390x844: 4 bottom bar items & zero horizontal overflow across all 4 spaces
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileNavBtns = page.locator('nav[aria-label="Điều hướng chính trên di động"] button');
    assert.equal(await mobileNavBtns.count(), 4, 'Mobile bottom bar must have strictly 4 items');
    for (const label of ['Hôm nay', 'Phòng Học', 'Tiến độ & Lỗi sai', 'Kho Phương pháp']) {
      await mobileNavBtns.filter({ hasText: label === 'Tiến độ & Lỗi sai' ? 'Tiến độ' : label === 'Kho Phương pháp' ? 'Phương pháp' : label }).click();
      await page.waitForTimeout(120);
      const dims = await page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth }));
      assert.ok(dims.scrollW <= dims.innerW + 1, `Horizontal overflow on mobile "${label}": ${dims.scrollW} > ${dims.innerW}`);
      if (label === 'Hôm nay') {
        await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'ia-mobile-today.png'), fullPage: true });
      }
    }
    pass('Mobile 390x844 bottom bar & zero overflow', 'All 4 spaces clean');

    assert.equal(consoleErrors.length, 0, `Console errors: ${consoleErrors.join(' | ')}`);
    assert.equal(pageErrors.length, 0, `Page errors: ${pageErrors.join(' | ')}`);
    pass('Zero console/page errors');

    console.log(`\nALL ${results.length} IA E2E CHECKS PASSED.`);
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error('\nIA E2E FAILED:', err);
  process.exit(1);
});
