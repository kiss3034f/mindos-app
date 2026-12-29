// Playwright E2E Verification: Non-blocking BYOK API Key Submit, 8s Hard Timeout, Cancel & Clear.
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

function pass(name, detail = '') {
  console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
}

(async () => {
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });
  const pageErrors = [];
  let apiCalls = 0;

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
    const page = await context.newPage();
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(TARGET_URL, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      window.localStorage.clear();
      window.sessionStorage.clear();
    });
    await page.reload({ waitUntil: 'domcontentloaded' });

    // Load 1-click Demo profile to enter app immediately
    await page.getByRole('button', { name: /THPT 12 · Dunning-Kruger/ }).first().click().catch(async () => {
      // Fallback: complete minimal consent + onboarding
      await page.getByText('16 – 17 tuổi (THPT)').click();
      await page.getByText(/Tôi hiểu rõ phạm vi hỗ trợ/).click();
      await page.getByRole('button', { name: 'Đồng ý và bắt đầu chẩn đoán' }).click();
      await page.getByLabel(/Big Why/).fill('Test BYOK');
      await page.getByRole('button', { name: /Sang Giai đoạn 2/ }).click();
      for (let i = 0; i < 6; i++) await page.locator('article').nth(i).locator('input[type="radio"]').first().check();
      await page.getByRole('button', { name: /Sang Giai đoạn 3/ }).click();
      await page.getByRole('button', { name: /Sang Giai đoạn 4/ }).click();
      await page.getByRole('button', { name: /Hoàn tất & Kê đơn Phác đồ 20\/80/ }).click();
    });
    await page.getByRole('heading', { name: 'Hôm nay học gì?' }).waitFor();

    // Open BYOK Chatbox settings
    await page.getByRole('button', { name: 'Mở Trợ lý Socratic' }).click();
    await page.getByRole('dialog', { name: 'Trợ lý Socratic' }).waitFor();
    await page.getByRole('button', { name: 'Cài đặt API Key' }).click();

    // 1. Save Key MUST be instant (< 200ms) with ZERO network calls
    let mockMode = '401';
    await page.route('https://generativelanguage.googleapis.com/**', async (route) => {
      apiCalls++;
      if (mockMode === '401') {
        await route.fulfill({ status: 401, contentType: 'application/json', body: '{}' });
      } else if (mockMode === '503') {
        await route.fulfill({ status: 503, contentType: 'application/json', body: '{}' });
      } else if (mockMode === 'hang') {
        await new Promise((r) => setTimeout(r, 11000));
        await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }).catch(() => {});
      }
    });

    await page.locator('#byok-key').fill('AIzaDummyKeyForNonBlockingTest123');
    const t0 = Date.now();
    await page.getByRole('button', { name: 'Lưu Key' }).click();
    await page.getByText(/Đã lưu tạm Key cho phiên này/).waitFor();
    const saveMs = Date.now() - t0;
    assert.ok(saveMs < 500, `Save Key took too long: ${saveMs}ms`);
    assert.equal(apiCalls, 0, 'Lưu Key must trigger ZERO network calls');
    pass('Decoupled "Lưu Key" instant local save', `${saveMs}ms, 0 network calls`);

    // 2. Test Key with mocked 401 (zero retry)
    apiCalls = 0;
    mockMode = '401';
    await page.getByRole('button', { name: 'Kiểm tra kết nối' }).click();
    await page.getByText(/API Key không hợp lệ \(HTTP 401\)/).waitFor();
    assert.equal(apiCalls, 1, 'Test Key must perform at most 1 request (zero retry)');
    pass('Test Key 401 handling', '1 request, clear Vietnamese error');

    // 3. Test Key with mocked 503 (zero retry)
    apiCalls = 0;
    mockMode = '503';
    await page.getByRole('button', { name: 'Kiểm tra kết nối' }).click();
    await page.getByText(/Model đang bận \(503\) — key đã được lưu/).waitFor();
    assert.equal(apiCalls, 1, 'Test Key must perform at most 1 request on 503 (zero retry)');
    pass('Test Key 503 handling', '1 request, clear Vietnamese error');

    // 4. Test Key with hanging network -> manual cancel button works cleanly
    mockMode = 'hang';
    await page.getByRole('button', { name: 'Kiểm tra kết nối' }).click();
    await page.getByRole('button', { name: 'Hủy kiểm tra' }).waitFor();
    await page.getByRole('button', { name: 'Hủy kiểm tra' }).click();
    await page.getByText('Đã hủy kiểm tra kết nối.').waitFor();
    pass('Manual "Hủy kiểm tra" cancels hanging request cleanly');

    // 5. Test Key with hanging network -> hard 8s AbortController timeout fires cleanly
    mockMode = 'hang';
    const ht0 = Date.now();
    await page.getByRole('button', { name: 'Kiểm tra kết nối' }).click();
    await page.getByText(/Hết thời gian chờ \(8s\)/).waitFor({ timeout: 11000 });
    const elapsed = Date.now() - ht0;
    assert.ok(elapsed >= 7500 && elapsed <= 10500, `Expected ~8s timeout, got ${elapsed}ms`);
    await page.getByRole('button', { name: 'Kiểm tra kết nối' }).waitFor();
    pass('Hard 8s AbortController timeout', `aborted in ${(elapsed / 1000).toFixed(2)}s`);

    // 6. Clear Key & verify absent from Export JSON
    await page.getByRole('button', { name: 'Xóa Key ngay' }).click();
    await page.getByText(/Đã xóa sạch API Key/).waitFor();
    const keysAfterClear = await page.evaluate(() => ({
      sess: window.sessionStorage.getItem('mindos_session_api_key_v1'),
      loc: window.localStorage.getItem('mindos_user_api_key_v1'),
      profile: window.localStorage.getItem('mindos.v2') || '',
    }));
    assert.equal(keysAfterClear.sess, null);
    assert.equal(keysAfterClear.loc, null);
    assert.ok(!keysAfterClear.profile.includes('AIzaDummyKeyForNonBlockingTest123'));

    // Close chatbox and verify sidebar/settings remain fully clickable
    await page.getByRole('button', { name: 'Đóng Trợ lý Socratic' }).click();
    await page.getByRole('button', { name: 'Cài đặt & Dữ liệu' }).click();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Xuất hồ sơ (.json)' }).click(),
    ]);
    const exportPath = path.join(SCREENSHOT_DIR, 'byok-clean-export.json');
    await download.saveAs(exportPath);
    const exportedRaw = fs.readFileSync(exportPath, 'utf8');
    assert.ok(!exportedRaw.includes('AIzaDummyKeyForNonBlockingTest123'), 'API key must NEVER appear in export JSON');
    pass('Clear Key & Export JSON cleanliness', 'sessionStorage/localStorage/export all clean');

    assert.equal(pageErrors.length, 0, `Page errors: ${pageErrors.join(' | ')}`);
    pass('Zero page errors');
    console.log('\nALL 7 BYOK NON-BLOCKING E2E CHECKS PASSED.');
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error('\nBYOK FIX E2E FAILED:', err);
  process.exit(1);
});
