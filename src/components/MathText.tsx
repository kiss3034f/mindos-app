// Safe KaTeX formula renderer supporting $$display$$, $inline$, and clean plain chemistry/power fallbacks.
// Never throws on malformed LaTeX; XSS-safe (plain text stays React nodes; KaTeX runs with trust: false).
import React, { useMemo } from 'react';
import katex from 'katex';

export type MathSegment =
  | { type: 'text'; value: string }
  | { type: 'inline'; value: string }
  | { type: 'display'; value: string };

/**
 * Parse $$display$$ and $inline$ LaTeX segments without misinterpreting currency like "$100 " or unmatched "$".
 */
export function parseMathSegments(input: string): MathSegment[] {
  if (!input) return [];
  const segments: MathSegment[] = [];
  let i = 0;
  let buf = '';

  const flushText = () => {
    if (buf) {
      segments.push({ type: 'text', value: buf });
      buf = '';
    }
  };

  while (i < input.length) {
    // Escaped dollar \$
    if (input[i] === '\\' && input[i + 1] === '$') {
      buf += '$';
      i += 2;
      continue;
    }

    // Display math $$...$$
    if (input[i] === '$' && input[i + 1] === '$') {
      const endIdx = input.indexOf('$$', i + 2);
      if (endIdx !== -1 && endIdx > i + 2) {
        const expr = input.slice(i + 2, endIdx).trim();
        if (expr) {
          flushText();
          segments.push({ type: 'display', value: expr });
          i = endIdx + 2;
          continue;
        }
      }
      buf += '$$';
      i += 2;
      continue;
    }

    // Inline math $...$ (single line, no leading/trailing space right inside delimiters)
    if (input[i] === '$') {
      const next = input[i + 1];
      if (next && !/\s/.test(next) && next !== '\n') {
        let j = i + 1;
        let found = -1;
        while (j < input.length) {
          if (input[j] === '\n') break;
          if (input[j] === '\\' && j + 1 < input.length) {
            j += 2;
            continue;
          }
          if (input[j] === '$') {
            // Avoid trailing space inside delimiter ($expr $) and avoid $$
            if (j > i + 1 && !/\s/.test(input[j - 1]) && input[j + 1] !== '$') {
              found = j;
            }
            break;
          }
          j++;
        }
        if (found !== -1) {
          const expr = input.slice(i + 1, found);
          // Skip obvious currency range like "$100-$200" (digits only with comma/dot and no math operators)
          const looksLikeCurrencyOnly = /^\d+([.,]\d+)?$/.test(expr) && /[a-zA-Z]/.test(input[found + 1] ?? '') === false && expr.length <= 6 && !/[\\^_=+\-*/()]/.test(expr) && input[found + 1] !== undefined && /\d/.test(input[found + 1]);
          if (expr && !looksLikeCurrencyOnly) {
            flushText();
            segments.push({ type: 'inline', value: expr });
            i = found + 1;
            continue;
          }
        }
      }
    }

    buf += input[i];
    i++;
  }

  flushText();
  return segments;
}

export function renderKatexSafe(expr: string, displayMode: boolean): string {
  try {
    return katex.renderToString(expr, {
      displayMode,
      throwOnError: false,
      strict: 'ignore',
      trust: false,
    });
  } catch {
    return '';
  }
}

// Known chemical elements (for safe plain-text subscript detection, e.g., H2SO4, CH3COOC2H5, Ca(OH)2, KMnO4).
const CHEM_TOKEN_RE = /\b((?:(?:[A-Z][a-z]?|\([A-Z][a-zA-Z0-9]*\))\d*){2,})\b/g;
const CHEM_HAS_SUB_RE = /\d/;
const CHEM_ELEMENTS = new Set([
  'H', 'He', 'Li', 'Be', 'B', 'C', 'N', 'O', 'F', 'Ne', 'Na', 'Mg', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar',
  'K', 'Ca', 'Sc', 'Ti', 'V', 'Cr', 'Mn', 'Fe', 'Co', 'Ni', 'Cu', 'Zn', 'Ga', 'Ge', 'As', 'Se', 'Br',
  'Kr', 'Rb', 'Sr', 'Y', 'Zr', 'Nb', 'Mo', 'Ag', 'Cd', 'In', 'Sn', 'Sb', 'Te', 'I', 'Xe', 'Cs', 'Ba',
  'Pt', 'Au', 'Hg', 'Pb', 'Bi', 'Rn', 'Ra', 'U',
]);

function isLikelyChemicalFormula(token: string): boolean {
  if (!CHEM_HAS_SUB_RE.test(token)) return false;
  // Exclude IDs or plain uppercase codes with digits like "L1", "C2", "B12" unless >= 2 valid elements
  const cleaned = token.replace(/[()]/g, '');
  const parts = cleaned.match(/[A-Z][a-z]?\d*/g);
  if (!parts || parts.join('') !== cleaned) return false;
  if (parts.length < 2) return false;
  let elementCount = 0;
  for (const part of parts) {
    const sym = part.replace(/\d+$/, '');
    if (!CHEM_ELEMENTS.has(sym)) return false;
    elementCount++;
  }
  return elementCount >= 2;
}

const POWER_RE = /([A-Za-z0-9)\]])\^(-?\d+|[a-zA-Z])/g;

function renderPlainChemistryAndPowers(text: string, keyPrefix: string): React.ReactNode[] {
  // First split out chemical formulas, then format simple powers in remaining fragments.
  const out: React.ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  CHEM_TOKEN_RE.lastIndex = 0;

  const pushWithPowers = (chunk: string, pfx: string) => {
    let pLast = 0;
    let pm: RegExpExecArray | null;
    POWER_RE.lastIndex = 0;
    while ((pm = POWER_RE.exec(chunk)) !== null) {
      if (pm.index > pLast) {
        out.push(chunk.slice(pLast, pm.index));
      }
      out.push(
        <React.Fragment key={`${pfx}-pow-${pm.index}`}>
          {pm[1]}
          <sup className="text-[0.75em] leading-none">{pm[2]}</sup>
        </React.Fragment>,
      );
      pLast = pm.index + pm[0].length;
    }
    if (pLast < chunk.length) {
      out.push(chunk.slice(pLast));
    }
  };

  while ((match = CHEM_TOKEN_RE.exec(text)) !== null) {
    const token = match[1];
    if (!isLikelyChemicalFormula(token)) continue;
    if (match.index > lastIdx) {
      pushWithPowers(text.slice(lastIdx, match.index), `${keyPrefix}-${lastIdx}`);
    }
    const pieceNodes: React.ReactNode[] = [];
    const digitParts = token.split(/(\d+)/);
    digitParts.forEach((p, idx) => {
      if (!p) return;
      if (/^\d+$/.test(p)) {
        pieceNodes.push(
          <sub key={`${keyPrefix}-sub-${match!.index}-${idx}`} className="text-[0.75em] leading-none">
            {p}
          </sub>,
        );
      } else {
        pieceNodes.push(<React.Fragment key={`${keyPrefix}-el-${match!.index}-${idx}`}>{p}</React.Fragment>);
      }
    });
    out.push(<span key={`${keyPrefix}-chem-${match.index}`}>{pieceNodes}</span>);
    lastIdx = match.index + token.length;
  }

  if (lastIdx < text.length) {
    pushWithPowers(text.slice(lastIdx), `${keyPrefix}-tail`);
  }
  return out;
}

export function MathText({ text, className }: { text: string; className?: string }) {
  const segments = useMemo(() => parseMathSegments(text), [text]);

  if (!text) return null;

  const nodes = segments.map((seg, idx) => {
    if (seg.type === 'display') {
      const html = renderKatexSafe(seg.value, true);
      if (!html) return <span key={idx}>{`$$${seg.value}$$`}</span>;
      return (
        <span
          key={idx}
          className="block my-2 overflow-x-auto max-w-full"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
    }
    if (seg.type === 'inline') {
      const html = renderKatexSafe(seg.value, false);
      if (!html) return <span key={idx}>{`$${seg.value}$`}</span>;
      return <span key={idx} dangerouslySetInnerHTML={{ __html: html }} />;
    }
    return (
      <React.Fragment key={idx}>
        {renderPlainChemistryAndPowers(seg.value, `t${idx}`)}
      </React.Fragment>
    );
  });

  return className ? <span className={className}>{nodes}</span> : <>{nodes}</>;
}
