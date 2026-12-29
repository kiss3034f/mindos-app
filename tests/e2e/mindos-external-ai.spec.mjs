// Playwright E2E Verification: 3-Mode Flexible External AI, Optional Web Search Grounding, Light/Dark Badges.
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
  const consoleErrors = [];
  const pageErrors = [];

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    page.on('console', (msg) => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(TARGET_URL, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      window.localStorage.clear();
      window.sessionStorage.clear();
      try { window.indexedDB.deleteDatabase('mindos_custom_sources_db'); } catch {}
    });
    await page.reload({ waitUntil: 'domcontentloaded' });

    // Enter via Demo button
    await page.getByRole('button', { name: /THPT 12 · Dunning-Kruger/ }).first().click().catch(async () => {
      await page.getByText('16 – 17 tuổi (THPT)').click();
      await page.getByText(/Tôi hiểu rõ phạm vi hỗ trợ/).click();
      await page.getByRole('button', { name: 'Đồng ý và bắt đầu chẩn đoán' }).click();
      await page.getByLabel(/Big Why/).fill('Test AI modes');
      await page.getByRole('button', { name: /Sang Giai đoạn 2/ }).click();
      for (let i = 0; i < 6; i++) await page.locator('article').nth(i).locator('input[type="radio"]').first().check();
      await page.getByRole('button', { name: /Sang Giai đoạn 3/ }).click();
      await page.getByRole('button', { name: /Sang Giai đoạn 4/ }).click();
      await page.getByRole('button', { name: /Hoàn tất & Kê đơn Phác đồ 20\/80/ }).click();
    });
    await page.getByRole('heading', { name: 'Hôm nay học gì?' }).waitFor();

    // 1. Verify Transparency / Model Card note for Mode 1 & 2 vs Mode 3
    await page.locator('aside nav').getByRole('button', { name: 'Tiến độ & Lỗi sai' }).click();
    await page.getByRole('button', { name: 'Minh bạch & Model Card' }).click();
    await page.getByText(/Phạm vi đo lường:/).waitFor();
    await page.getByText(/AI ngoài tự do/).first().waitFor();
    pass('Model Card transparency note for grounded vs open AI modes');

    // 2. Open Chatbox with ZERO custom sources & switch across all 3 modes
    await page.getByRole('button', { name: 'Mở Trợ lý Socratic' }).click();
    const dialog = page.getByRole('dialog', { name: 'Trợ lý Socratic' });
    await dialog.waitFor();

    await dialog.getByRole('button', { name: 'Chỉ theo tài liệu' }).click();
    await dialog.getByText(/chưa có nguồn nào được bật/).waitFor();
    await dialog.getByRole('button', { name: 'Kết hợp & AI ngoài' }).click();
    await dialog.getByRole('button', { name: 'AI ngoài tự do' }).click();
    await dialog.getByText(/không cần tải nguồn vẫn trò chuyện được/).waitFor();

    // Offline fallback in Mode 3 prompts for BYOK key gracefully
    await dialog.getByPlaceholder(/Gõ suy luận thử/).fill('Giải thích định luật Newton là gì');
    await dialog.getByRole('button', { name: 'Gửi tin nhắn' }).click();
    await dialog.getByText(/Đang ở chế độ AI ngoài tự do nhưng chưa có API Key/).waitFor();
    pass('All 3 modes switch cleanly with zero custom sources (offline fallback)');

    // 3. Configure mock BYOK key + Web Search Grounding toggle (OFF by default)
    let webMockMode = 'with_links';
    await page.route('https://generativelanguage.googleapis.com/**', async (route) => {
      const body = JSON.parse(route.request().postData() || '{}');
      const hasTools = Array.isArray(body.tools) && body.tools.length > 0;
      if (webMockMode === 'with_links') {
        assert.equal(hasTools, true, 'Expected tools: [{ google_search: {} }] when toggle is ON');
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            candidates: [
              {
                content: { parts: [{ text: 'Theo nguồn mở, hãy tự nêu mối liên hệ giữa lực và gia tốc trước nhé.' }] },
                groundingMetadata: {
                  groundingChunks: [
                    { web: { title: 'Wikipedia Tiếng Việt', uri: 'https://vi.wikipedia.org/wiki/Newton' } },
                  ],
                },
              },
            ],
          }),
        });
      } else {
        if (hasTools) {
          await route.fulfill({ status: 400, contentType: 'application/json', body: '{}' });
        } else {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              candidates: [{ content: { parts: [{ text: 'Trả lời từ kiến thức AI sẵn có sau khi tắt tìm web.' }] } }],
            }),
          });
        }
      }
    });

    await dialog.getByRole('button', { name: 'Cài đặt API Key' }).click();
    const webToggle = dialog.getByLabel(/Cho phép AI tra cứu thêm trên web/);
    assert.equal(await webToggle.isChecked(), false, 'Web search toggle MUST be OFF by default');
    await webToggle.check();
    await dialog.locator('#byok-key').fill('AIzaMockKeyExternalAI');
    await dialog.getByRole('button', { name: 'Lưu Key' }).click();
    await dialog.getByRole('button', { name: 'Thu gọn' }).click();

    // Send in Mode 3 with Web Search ON -> clickable web pill + Amber badge
    await dialog.getByPlaceholder(/Gõ suy luận thử/).fill('Tra cứu định luật II Newton');
    await dialog.getByRole('button', { name: 'Gửi tin nhắn' }).click();
    await dialog.getByText('AI bổ sung — nên đối chiếu SGK').first().waitFor();
    await dialog.getByRole('link', { name: 'Nguồn web: Wikipedia Tiếng Việt' }).waitFor();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'ext-ai-light.png') });
    pass('Mode 3 BYOK + Web Search grounding renders Amber & Web source pills (Light)');

    // 4. Web Search fallback when model returns 400 for search tool
    webMockMode = 'unsupported';
    await dialog.getByPlaceholder(/Gõ suy luận thử/).fill('Hỏi thêm về dao động tắt dần');
    await dialog.getByRole('button', { name: 'Gửi tin nhắn' }).click();
    await dialog.getByText('Key/model hiện tại chưa hỗ trợ tra cứu web — đang trả lời bằng kiến thức AI sẵn có.').waitFor();
    pass('Automatic web-search fallback with friendly Vietnamese notice');

    // 5. Dark mode legibility screenshot
    await dialog.getByRole('button', { name: 'Đóng Trợ lý Socratic' }).click();
    await page.getByRole('button', { name: 'Tối', exact: true }).click();
    await page.getByRole('button', { name: 'Mở Trợ lý Socratic' }).click();
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'ext-ai-dark.png') });
    pass('Dark theme screenshot captured for visual contrast inspection');

    // 6. Mobile 390x844 overflow check
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(150);
    const dims = await page.evaluate(() => ({ scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth }));
    assert.ok(dims.scrollW <= dims.innerW + 1, `Mobile overflow: ${dims.scrollW} > ${dims.innerW}`);
    pass('Mobile 390x844 zero horizontal overflow');

    assert.equal(pageErrors.length, 0, `Page errors: ${pageErrors.join(' | ')}`);
    assert.equal(consoleErrors.filter((e) => !e.includes('400')).length, 0, `Unexpected console errors: ${consoleErrors.join(' | ')}`);
    pass('Zero unexpected console/page errors');
    console.log('\nALL 7 EXTERNAL AI E2E CHECKS PASSED.');
  } finally {
    await browser.close();
  }
})().catch((err) => {
  console.error('\nEXTERNAL AI E2E FAILED:', err);
  process.exit(1);
});
