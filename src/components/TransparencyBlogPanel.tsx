// Nhật kí Minh bạch AI — Public-ready accuracy audit log & version-over-version error post-mortem reader.
import { useEffect, useMemo, useState } from 'react';
import { IconArrowRight, IconChevronDown, IconInfo, IconShield } from './Icons';

export type BlogCategory = 'accuracy' | 'grounding' | 'performance' | 'user_feedback';

export interface BlogMetricPair {
  before: number;
  after: number;
  total?: number;
}

export interface ErrorPostmortem {
  case_summary: string;
  root_cause: string;
  fix_applied: string;
}

export interface TransparencyBlogEntry {
  id: string;
  version: string;
  date: string;
  category: BlogCategory;
  title: string;
  summary: string;
  metrics_before_after: {
    pass_count: BlogMetricPair;
    citation_validity_pct: BlogMetricPair;
    socratic_compliance_pct: BlogMetricPair;
  };
  error_postmortems: ErrorPostmortem[];
  human_audit_note: string;
  known_limitations: string;
}

interface BlogFeed {
  updated_at: string;
  entries: TransparencyBlogEntry[];
}

const CATEGORY_FILTERS: { id: 'all' | BlogCategory; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'accuracy', label: 'Độ chính xác' },
  { id: 'grounding', label: 'Chống bịa nguồn' },
  { id: 'performance', label: 'Tối ưu tốc độ' },
  { id: 'user_feedback', label: 'Từ góp ý người dùng' },
];

const CATEGORY_BADGE: Record<BlogCategory, { label: string; cls: string }> = {
  accuracy: { label: 'Độ chính xác', cls: 'bg-brand-soft text-brand' },
  grounding: { label: 'Chống bịa nguồn', cls: 'bg-ok-soft text-ok' },
  performance: { label: 'Tối ưu tốc độ', cls: 'bg-violet-ui-soft text-violet-ui' },
  user_feedback: { label: 'Từ góp ý người dùng', cls: 'bg-warn-soft text-warn' },
};

function TrendMiniChart({ entries }: { entries: TransparencyBlogEntry[] }) {
  if (entries.length === 0) return null;
  // Chronological order (oldest -> newest)
  const ordered = [...entries].sort((a, b) => a.date.localeCompare(b.date));
  const W = 420;
  const H = 128;
  const padX = 36;
  const padY = 20;
  const innerW = W - padX * 2;
  const innerH = H - padY * 2;

  const toX = (idx: number) =>
    ordered.length === 1 ? W / 2 : padX + (idx / (ordered.length - 1)) * innerW;
  const toY = (pct: number) => padY + (1 - Math.max(0, Math.min(100, pct)) / 100) * innerH;

  const passPts = ordered.map((e, i) => {
    const t = e.metrics_before_after.pass_count.total || 30;
    const pct = Math.round((e.metrics_before_after.pass_count.after / t) * 100);
    return { x: toX(i), y: toY(pct), pct, ver: e.version };
  });
  const citePts = ordered.map((e, i) => {
    const pct = e.metrics_before_after.citation_validity_pct.after;
    return { x: toX(i), y: toY(pct), pct };
  });
  const socPts = ordered.map((e, i) => {
    const pct = e.metrics_before_after.socratic_compliance_pct.after;
    return { x: toX(i), y: toY(pct), pct };
  });

  const pathOf = (pts: { x: number; y: number }[]) =>
    pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  return (
    <div className="rounded-xl border border-rule bg-subtle p-4 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <strong className="text-heading">Xu hướng chất lượng qua các phiên bản</strong>
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium">
          <span className="inline-flex items-center gap-1 text-heading">
            <span className="w-2.5 h-2.5 rounded-full bg-brand" />
            Đạt chuẩn (%)
          </span>
          <span className="inline-flex items-center gap-1 text-heading">
            <span className="w-2.5 h-2.5 rounded-full bg-ok" />
            Trích dẫn đúng (%)
          </span>
          <span className="inline-flex items-center gap-1 text-heading">
            <span className="w-2.5 h-2.5 rounded-full bg-violet-ui" />
            Giữ luật Socratic (%)
          </span>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Biểu đồ xu hướng độ chính xác và chống bịa nguồn qua các phiên bản"
        className="w-full h-auto max-h-36 overflow-visible"
      >
        {[50, 75, 100].map((v) => {
          const y = toY(v);
          return (
            <g key={v}>
              <line x1={padX} y1={y} x2={W - padX} y2={y} stroke="var(--border-subtle)" strokeDasharray="3 3" strokeWidth="1" />
              <text x={padX - 6} y={y + 4} textAnchor="end" fontSize="9" fill="var(--text-muted)">
                {v}%
              </text>
            </g>
          );
        })}

        <path d={pathOf(socPts)} fill="none" stroke="var(--accent-violet)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d={pathOf(citePts)} fill="none" stroke="var(--accent-emerald)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d={pathOf(passPts)} fill="none" stroke="var(--accent-primary)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

        {passPts.map((p) => (
          <g key={p.ver}>
            <circle cx={p.x} cy={p.y} r="4" fill="var(--accent-primary)" />
            <text x={p.x} y={H - 2} textAnchor="middle" fontSize="10" fontWeight="600" fill="var(--text-heading)">
              {p.ver}
            </text>
          </g>
        ))}
        {citePts.map((p, i) => (
          <circle key={`c-${i}`} cx={p.x} cy={p.y} r="3" fill="var(--accent-emerald)" />
        ))}
        {socPts.map((p, i) => (
          <circle key={`s-${i}`} cx={p.x} cy={p.y} r="3" fill="var(--accent-violet)" />
        ))}
      </svg>
    </div>
  );
}

export function TransparencyBlogPanel({
  onOpenModelCard,
}: {
  onOpenModelCard?: () => void;
}) {
  const [feed, setFeed] = useState<BlogFeed | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filterCat, setFilterCat] = useState<'all' | BlogCategory>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [scienceOpen, setScienceOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch('/transparency_blog.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<BlogFeed>;
      })
      .then((data) => {
        if (!alive) return;
        setFeed(data);
        if (data.entries[data.entries.length - 1]) {
          // Open newest entry by default
          setExpandedIds({ [data.entries[data.entries.length - 1].id]: true });
        }
      })
      .catch(() => {
        if (!alive) return;
        setError('Không tải được tệp nhật kí minh bạch cục bộ. Bạn vẫn có thể xem báo cáo trực tiếp tại mục Model Card.');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const filteredEntries = useMemo(() => {
    const list = feed?.entries ?? [];
    const sorted = [...list].sort((a, b) => b.date.localeCompare(a.date));
    if (filterCat === 'all') return sorted;
    return sorted.filter((e) => e.category === filterCat);
  }, [feed, filterCat]);

  const toggleCard = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section className="space-y-5">
      <div className="card p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-xl bg-brand-soft text-brand flex items-center justify-center shrink-0">
              <IconShield className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-heading">Nhật kí Minh bạch AI</h2>
              <p className="text-xs text-muted mt-0.5 max-w-2xl">
                Ghi chép trung thực từng đợt kiểm tra, lỗi thật đã gặp và cách đã sửa — giúp bạn hiểu rõ giới hạn của Trợ lý AI trước khi tin dùng.
              </p>
            </div>
          </div>
          {onOpenModelCard && (
            <button
              type="button"
              onClick={onOpenModelCard}
              className="btn-secondary text-xs min-h-[36px] px-3 shrink-0"
            >
              Xem Model Card trực tiếp
              <IconArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Collapsible scientific explanation */}
        <div className="rounded-xl border border-rule bg-subtle text-xs overflow-hidden">
          <button
            type="button"
            aria-expanded={scienceOpen}
            onClick={() => setScienceOpen((v) => !v)}
            className="w-full px-3.5 py-2 flex items-center justify-between gap-2 font-semibold text-heading cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <IconInfo className="w-3.5 h-3.5 text-brand" />
              Cơ sở khoa học của nhật kí kiểm tra
            </span>
            <IconChevronDown className={`w-4 h-4 text-muted transition-transform ${scienceOpen ? 'rotate-180' : ''}`} />
          </button>
          {scienceOpen && (
            <div className="px-3.5 pb-3 pt-1 border-t border-rule text-body space-y-1 leading-relaxed">
              <p>• <strong>Post-mortem (Phân tích sau sự cố):</strong> Mỗi lỗi thật đều được ghi lại nguyên nhân gốc và bản vá thay vì giấu nhẹm.</p>
              <p>• <strong>Confidence Heuristic (Ước lượng độ tin cậy):</strong> Nhãn Tin cậy cao / Trung bình / Cần kiểm chứng chạy ngay trên máy bạn dựa trên độ khớp tài liệu và kiểm tra trích dẫn.</p>
              <p>• <strong>BM25 Threshold (Ngưỡng lọc tài liệu):</strong> Mức điểm tối thiểu để chỉ nạp những đoạn nguồn thật sự liên quan, giảm tự suy diễn.</p>
            </div>
          )}
        </div>

        {loading && <p className="text-xs text-muted">Đang tải nhật kí kiểm định...</p>}
        {error && <div className="callout-warn text-xs">{error}</div>}

        {feed && feed.entries.length > 0 && (
          <TrendMiniChart entries={feed.entries} />
        )}

        {/* Category Filter Pills */}
        <div className="flex flex-wrap gap-1.5 text-xs" role="group" aria-label="Lọc nhật kí minh bạch">
          {CATEGORY_FILTERS.map((cat) => {
            const active = filterCat === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilterCat(cat.id)}
                className={`px-3 py-1.5 rounded-full border font-semibold cursor-pointer transition-colors ${
                  active
                    ? 'bg-brand text-white border-brand'
                    : 'bg-card border-rule text-body hover:border-brand hover:text-heading'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Expandable Blog Cards */}
      <div className="space-y-3">
        {filteredEntries.length === 0 && !loading && (
          <div className="card p-6 text-center text-xs text-muted">
            Chưa có bản ghi nào trong nhóm lọc này.
          </div>
        )}
        {filteredEntries.map((entry) => {
          const isOpen = Boolean(expandedIds[entry.id]);
          const badge = CATEGORY_BADGE[entry.category];
          const m = entry.metrics_before_after;
          const total = m.pass_count.total || 30;
          return (
            <article key={entry.id} className="card overflow-hidden">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => toggleCard(entry.id)}
                className="w-full p-5 text-left flex flex-wrap items-start justify-between gap-3 cursor-pointer hover:bg-subtle/50 transition-colors"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="px-2 py-0.5 rounded-full bg-brand text-white font-bold">
                      {entry.version}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full font-semibold ${badge.cls}`}>
                      {badge.label}
                    </span>
                    <span className="text-muted tabular-nums">{entry.date}</span>
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-heading leading-snug">{entry.title}</h3>
                  <p className="text-xs text-body leading-relaxed">{entry.summary}</p>
                  <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
                    <span className="px-2.5 py-0.5 rounded-full bg-subtle border border-rule text-heading tabular-nums">
                      Đạt chuẩn: <strong>{m.pass_count.before}/{total} → {m.pass_count.after}/{total}</strong>
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-ok-soft text-ok tabular-nums font-semibold">
                      Trích dẫn đúng: {m.citation_validity_pct.before}% → {m.citation_validity_pct.after}%
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-violet-ui-soft text-violet-ui tabular-nums font-semibold">
                      Luật Socratic: {m.socratic_compliance_pct.before}% → {m.socratic_compliance_pct.after}%
                    </span>
                  </div>
                </div>
                <IconChevronDown className={`w-5 h-5 text-muted shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
              </button>

              {isOpen && (
                <div className="px-5 pb-5 pt-3 border-t border-rule space-y-4 text-xs">
                  <div className="space-y-2">
                    <div className="font-bold text-heading">Phân tích lỗi thật &amp; Cách đã sửa ({entry.error_postmortems.length})</div>
                    {entry.error_postmortems.map((pm, idx) => (
                      <div key={idx} className="rounded-xl border border-rule bg-subtle p-3.5 space-y-1.5">
                        <div>
                          <strong className="text-bad">Tình huống lỗi #{idx + 1}:</strong>{' '}
                          <span className="text-heading">{pm.case_summary}</span>
                        </div>
                        <div>
                          <strong className="text-warn">Nguyên nhân:</strong>{' '}
                          <span className="text-body">{pm.root_cause}</span>
                        </div>
                        <div>
                          <strong className="text-ok">Đã khắc phục:</strong>{' '}
                          <span className="text-heading">{pm.fix_applied}</span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <div className="rounded-xl bg-brand-soft/60 border border-brand/25 p-3 space-y-1">
                      <div className="font-bold text-brand">Ghi chú kiểm tra thủ công</div>
                      <p className="text-heading leading-relaxed">{entry.human_audit_note}</p>
                    </div>
                    <div className="rounded-xl bg-warn-soft border border-warn/30 p-3 space-y-1">
                      <div className="font-bold text-warn">Giới hạn hiện tại (trung thực)</div>
                      <p className="text-heading leading-relaxed">{entry.known_limitations}</p>
                    </div>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
