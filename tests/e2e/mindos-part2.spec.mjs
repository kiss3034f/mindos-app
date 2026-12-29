// Playwright E2E Verification for Part 1 (Multi-Subject Picker) & Part 2 (IndexedDB Custom Source Studio + Strict Grounding).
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

(async () => {
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const consoleErrors = [];
  const pageErrors = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
    const page = await context.newPage();
    page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(TARGET_URL, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      window.localStorage.clear();
      try { window.indexedDB.deleteDatabase('mindos_custom_sources_db'); } catch {}
    });
    await page.reload({ waitUntil: 'domcontentloaded' });

    // Consent
    await page.getByText('16 – 17 tuổi (THPT)').click();
    await page.getByText(/Tôi hiểu rõ phạm vi hỗ trợ/).click();
    await page.getByRole('button', { name: 'Đồng ý và bắt đầu chẩn đoán' }).click();

    // 1. Onboarding Step 1: Clear default chips, type "toán lý hóa" -> 3 separate removable chips
    await page.getByRole('button', { name: 'Xóa hết' }).click();
    await page.locator('#onboarding-subject-input').fill('toán lý hóa');
    await page.getByRole('button', { name: 'Thêm', exact: true }).click();
    await page.getByText('Đã tách & thêm 3 môn/kỹ năng: Toán, Vật lí, Hóa học.').waitFor();
    const chipGroup = page.getByLabel('Danh sách môn đã chọn');
    await chipGroup.getByText('Toán', { exact: true }).waitFor();
    await chipGroup.getByText('Vật lí', { exact: true }).waitFor();
    await chipGroup.getByText('Hóa học', { exact: true }).waitFor();
    await page.getByLabel(/Big Why/).fill('Đạt điểm cao tổ hợp A00');
    await page.getByRole('button', { name: /Sang Giai đoạn 2/ }).click();

    // 2. Onboarding Step 2: Diagnostic spans Toán, Vật lí, Hóa học
    const diagText = await page.locator('main').innerText();
    assert.ok(diagText.includes('Toán') && diagText.includes('Vật lí') && diagText.includes('Hóa học'), 'Diagnostic must show all 3 subjects');
    for (let i = 0; i < 6; i++) {
      await page.locator('article').nth(i).locator('input[type="radio"]').first().check();
    }
    await page.getByRole('button', { name: /Sang Giai đoạn 3/ }).click();
    await page.getByRole('button', { name: /Sang Giai đoạn 4/ }).click();
    await page.getByRole('button', { name: /Hoàn tất & Kê đơn Phác đồ 20\/80/ }).click();
    await page.getByRole('heading', { name: 'Hôm nay học gì?' }).waitFor();
    pass('Multi-Subject Picker ("toán lý hóa" -> 3 chips) & balanced Diagnostic');

    // 3. Tab 3 horizontal Subject Filter Pill Bar switches cleanly between Toán, Vật lí, Hóa học
    await page.getByRole('button', { name: /Luyện đề \/ Gỡ lỗi sai nhảm/ }).click();
    const subjBar = page.getByRole('group', { name: 'Lọc môn luyện đề' });
    await subjBar.getByRole('button', { name: 'Vật lí', exact: true }).click();
    let paperText = await page.locator('article.paper-reading').first().innerText();
    assert.ok(paperText.includes('Vật lí'), `Expected Vật lí question, got: ${paperText.slice(0, 80)}`);

    await subjBar.getByRole('button', { name: 'Hóa học', exact: true }).click();
    paperText = await page.locator('article.paper-reading').first().innerText();
    assert.ok(paperText.includes('Hóa học'), `Expected Hóa học question, got: ${paperText.slice(0, 80)}`);

    await subjBar.getByRole('button', { name: 'Toán', exact: true }).click();
    paperText = await page.locator('article.paper-reading').first().innerText();
    assert.ok(paperText.includes('Toán'), `Expected Toán question, got: ${paperText.slice(0, 80)}`);
    pass('Tab 3 horizontal Subject Filter Pill Bar switches Toán / Vật lí / Hóa học');

    // 4. Tab 5 Sổ Lỗi Sai Subject Filter Pill Bar
    await page.locator('aside nav').getByRole('button', { name: 'Tiến độ & Lỗi sai' }).click();
    await page.getByRole('button', { name: 'Sổ Lỗi Sai 20/80' }).click();
    await page.getByRole('group', { name: 'Lọc lỗi theo môn học' }).getByRole('button', { name: 'Vật lí', exact: true }).click();
    pass('Tab 5 Sổ Lỗi Sai Subject Filter Pill Bar');

    // 5. Add custom source in Kho Nguồn cá nhân (IndexedDB, NOT raw text in localStorage)
    await page.locator('aside nav').getByRole('button', { name: 'Kho Nguồn cá nhân' }).click();
    await page.getByRole('heading', { name: /Kho Nguồn Cá Nhân/ }).waitFor();
    const uniqueText =
      'Hằng số thực nghiệm Helios-742 của phòng thí nghiệm lớp 12A là 42.7 đơn vị nhiệt năng. ' +
      'Khi nhiệt độ tăng gấp đôi thì áp suất của bình kín giữ nguyên thể tích cũng tăng gấp đôi theo định luật Charles.';
    await page.getByLabel(/Tiêu đề nguồn/).fill('Ghi chú Phòng thí nghiệm 12A');
    await page.getByLabel(/Nội dung tài liệu/).fill(uniqueText);
    await page.getByRole('button', { name: 'Lưu vào Kho Nguồn cá nhân' }).click();
    await page.getByRole('heading', { name: 'Ghi chú Phòng thí nghiệm 12A' }).waitFor();

    // Verify raw text is NOT dumped inside localStorage mindos.v2
    const rawLocal = await page.evaluate(() => window.localStorage.getItem('mindos.v2') || '');
    assert.ok(!rawLocal.includes('Helios-742'), 'Raw custom source text must NOT be stored inside localStorage mindos.v2!');
    // Verify it IS stored inside IndexedDB
    const idbCount = await page.evaluate(async () => {
      return await new Promise((resolve) => {
        const req = window.indexedDB.open('mindos_custom_sources_db', 1);
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction('sources', 'readonly');
          const all = tx.objectStore('sources').getAll();
          all.onsuccess = () => { db.close(); resolve(all.result.length); };
          all.onerror = () => { db.close(); resolve(0); };
        };
        req.onerror = () => resolve(0);
      });
    });
    assert.equal(idbCount, 1, 'Expected 1 source stored inside IndexedDB');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'part2-source-studio.png'), fullPage: true });
    pass('Custom Source Studio stored in IndexedDB (not localStorage)', `idbCount=${idbCount}`);

    // 6. Strict Grounding Mode inside BYOK Socratic Chatbox (Offline Zero-Key mode!)
    await page.getByRole('button', { name: 'Mở Trợ lý Socratic' }).click();
    await page.getByRole('dialog', { name: 'Trợ lý Socratic' }).waitFor();
    await page.getByRole('button', { name: 'Chỉ nguồn tôi chọn' }).click();

    // 6a. In-source fact query -> MUST return exact excerpt citation
    await page.getByPlaceholder(/Hỏi điều gì có trong nguồn/).fill('Hằng số Helios-742 là bao nhiêu?');
    await page.getByRole('button', { name: 'Gửi tin nhắn' }).click();
    await page.waitForTimeout(400);
    const chatBodyAfterIn = await page.getByRole('dialog', { name: 'Trợ lý Socratic' }).innerText();
    console.log('CHAT IN-SOURCE:', chatBodyAfterIn.slice(-380));
    assert.ok(chatBodyAfterIn.includes('Ghi chú Phòng thí nghiệm 12A') && chatBodyAfterIn.includes('Đoạn #1'), 'Must cite [Nguồn: Ghi chú Phòng thí nghiệm 12A • Đoạn #1]');
    assert.ok(chatBodyAfterIn.includes('42.7'), 'In-source answer must contain 42.7 excerpt');

    // 6b. Out-of-source fact query -> MUST return exact strict not-found notice
    await page.getByPlaceholder(/Hỏi điều gì có trong nguồn/).fill('Thủ đô nước Pháp và hiệu ứng Dunning-Kruger là gì?');
    await page.getByRole('button', { name: 'Gửi tin nhắn' }).click();
    await page.getByText('Không tìm thấy thông tin này trong các nguồn bạn đã chọn.').waitFor();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'part2-chatbox-strict.png') });
    pass('Strict Grounding Mode ("Chỉ dùng nguồn tôi chọn")', 'In-source cited + Out-of-source refused');

    // 7. Quick Study Pill -> Create 3 Active Recall cards & save to Tab 4 SRS
    const srsBefore = await page.evaluate(() => JSON.parse(window.localStorage.getItem('mindos.v2')).data_collections.spaced_repetition_queue.length);
    await page.getByRole('button', { name: 'Tạo 3 câu hỏi Active Recall từ nguồn' }).last().click();
    await page.getByRole('button', { name: /Lưu \d+ thẻ vào Ebbinghaus/ }).click();
    await page.getByText(/Đã lưu \d+ thẻ vào hàng đợi Ebbinghaus/).waitFor();
    const srsAfter = await page.evaluate(() => JSON.parse(window.localStorage.getItem('mindos.v2')).data_collections.spaced_repetition_queue.length);
    assert.ok(srsAfter > srsBefore, `Expected SRS cards to grow (${srsBefore} -> ${srsAfter})`);
    pass('NotebookLM Quick Study Pill -> Active Recall cards saved to SRS', `SRS: ${srsBefore} -> ${srsAfter}`);

    await page.getByRole('button', { name: 'Đóng Trợ lý Socratic' }).click();

    // 8. Mobile 390x844 responsive check
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(150);
    const dims = await page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth }));
    assert.ok(dims.scrollW <= dims.innerW + 1, `Horizontal overflow on mobile Source Studio: ${dims.scrollW} > ${dims.innerW}`);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'part2-mobile-sources.png'), fullPage: true });
    pass('Mobile 390x844 zero horizontal overflow');

    assert.equal(consoleErrors.length, 0, `Console errors: ${consoleErrors.join(' | ')}`);
    assert.equal(pageErrors.length, 0, `Page errors: ${pageErrors.join(' | ')}`);
    pass('Zero console/page errors');

    console.log(`\nALL ${results.length} PART 2 E2E CHECKS PASSED.`);
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error('\nPART 2 E2E FAILED:', err);
  process.exit(1);
});
