import { describe, expect, it } from 'vitest';
import { parseMathSegments, renderKatexSafe } from './MathText';

describe('MathText KaTeX parser & safe renderer', () => {
  it('parses inline $...$ and display $$...$$ LaTeX segments accurately', () => {
    const segs = parseMathSegments('Xét $x^2 + 1 = 0$ và công thức: $$E = mc^2$$ xong.');
    expect(segs).toEqual([
      { type: 'text', value: 'Xét ' },
      { type: 'inline', value: 'x^2 + 1 = 0' },
      { type: 'text', value: ' và công thức: ' },
      { type: 'display', value: 'E = mc^2' },
      { type: 'text', value: ' xong.' },
    ]);
  });

  it('ignores unmatched dollar signs and plain currency text', () => {
    const segs = parseMathSegments('Giá sách là $100 và bạn còn $50.');
    expect(segs.every((s) => s.type === 'text')).toBe(true);
  });

  it('handles malformed LaTeX gracefully without throwing', () => {
    const html = renderKatexSafe('\\frac{1}{', false);
    expect(typeof html).toBe('string');
    expect(html.length).toBeGreaterThan(0);
  });

  it('renders valid KaTeX markup and disables unsafe trust commands', () => {
    const html = renderKatexSafe('\\sqrt{x^2 + 1}', false);
    expect(html).toContain('katex');

    const unsafe = renderKatexSafe('\\href{javascript:alert(1)}{click}', false);
    expect(unsafe).not.toContain('href="javascript:');
  });
});
