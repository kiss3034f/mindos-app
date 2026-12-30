import { describe, expect, it } from 'vitest';
import {
  convertDocxHtmlToMarkdown,
  isLikelyScannedPdf,
  MAX_DOC_SIZE_BYTES,
  MAX_IMAGE_SIZE_BYTES,
  parsePageRange,
  validateUploadFile,
} from './fileExtractor';
import { computeScaledDimensions } from './imageUtils';

describe('fileExtractor & image compression helpers', () => {
  it('converts DOCX HTML headings, lists, and tables cleanly into Markdown', () => {
    const html = `
      <h1>Chương 1: Dao động cơ</h1>
      <h2>1. Con lắc đơn</h2>
      <p>Công thức chu kỳ <strong>quan trọng</strong>.</p>
      <ul><li>Đổi đơn vị cm sang m</li><li>Lấy g = 9,8 m/s²</li></ul>
      <table>
        <tr><th>Đại lượng</th><th>Đơn vị</th></tr>
        <tr><td>Chiều dài l</td><td>m</td></tr>
        <tr><td>Chu kỳ T</td><td>s</td></tr>
      </table>
    `;
    const md = convertDocxHtmlToMarkdown(html);
    expect(md).toContain('# Chương 1: Dao động cơ');
    expect(md).toContain('## 1. Con lắc đơn');
    expect(md).toContain('**quan trọng**');
    expect(md).toContain('- Đổi đơn vị cm sang m');
    expect(md).toContain('| Đại lượng | Đơn vị |');
    expect(md).toContain('| --- | --- |');
    expect(md).toContain('| Chiều dài l | m |');
  });

  it('detects scanned PDFs accurately when average text is < 20 chars/page', () => {
    expect(isLikelyScannedPdf(['', '   ', '1'])).toBe(true);
    expect(isLikelyScannedPdf(['Trang 1', '1234567890'])).toBe(true);
    expect(
      isLikelyScannedPdf([
        'Chu kỳ dao động điều hòa của con lắc đơn là T = 2pi căn(l/g).',
        'Trong đó l là chiều dài dây treo tính bằng mét.',
      ]),
    ).toBe(false);
  });

  it('returns clear Vietnamese errors for legacy .doc and oversized files', () => {
    const docRes = validateUploadFile({ name: 'tai-lieu-cu.doc', size: 1024 });
    expect(docRes.ok).toBe(false);
    if (!docRes.ok) expect(docRes.error).toContain('.docx');

    const bigPdf = validateUploadFile({ name: 'sach-nang.pdf', size: MAX_DOC_SIZE_BYTES + 1 });
    expect(bigPdf.ok).toBe(false);
    if (!bigPdf.ok) expect(bigPdf.error).toContain('15 MB');

    const bigDocx = validateUploadFile({ name: 'de-cuong.docx', size: MAX_DOC_SIZE_BYTES + 10 });
    expect(bigDocx.ok).toBe(false);
    if (!bigDocx.ok) expect(bigDocx.error).toContain('15 MB');

    const bigImg = validateUploadFile({ name: 'photo.png', size: MAX_IMAGE_SIZE_BYTES + 1, type: 'image/png' });
    expect(bigImg.ok).toBe(false);
    if (!bigImg.ok) expect(bigImg.error).toContain('10 MB');

    expect(validateUploadFile({ name: 'de.pdf', size: 2048 })).toEqual({ ok: true, kind: 'pdf' });
    expect(validateUploadFile({ name: 'note.docx', size: 2048 })).toEqual({ ok: true, kind: 'docx' });
    expect(validateUploadFile({ name: 'img.webp', size: 2048, type: 'image/webp' })).toEqual({ ok: true, kind: 'image' });
    expect(validateUploadFile({ name: 'notes.md', size: 100 })).toEqual({ ok: true, kind: 'text' });
  });

  it('parses PDF page ranges safely within document bounds', () => {
    expect(parsePageRange('1-20', 80)).toEqual({ startPage: 1, endPage: 20 });
    expect(parsePageRange('5', 10)).toEqual({ startPage: 5, endPage: 5 });
    expect(parsePageRange('99-150', 40)).toEqual({ startPage: 40, endPage: 40 });
    expect(parsePageRange('12-3', 40)).toEqual({ startPage: 3, endPage: 12 });
    expect(parsePageRange('invalid', 15)).toEqual({ startPage: 1, endPage: 15 });
  });

  it('scales image dimensions proportionally to <= 1280px longest edge', () => {
    const landscape = computeScaledDimensions(2560, 1280, 1280);
    expect(landscape).toEqual({ width: 1280, height: 640 });

    const portrait = computeScaledDimensions(1000, 2000, 1280);
    expect(portrait).toEqual({ width: 640, height: 1280 });

    const small = computeScaledDimensions(800, 600, 1280);
    expect(small).toEqual({ width: 800, height: 600 });
  });
});
