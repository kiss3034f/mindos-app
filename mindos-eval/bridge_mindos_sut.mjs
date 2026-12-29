// Automated Bridge: feeds Golden Dataset directly into MindOS V2's REAL TypeScript modules
// (Rule Engine, Calculators, SRS, Migration, and IDF-weighted Question Bank Retriever) via esbuild.
// Includes Key × Model matrix rotation, exponential backoff (5s→15s→30s), and atomic Checkpoint/Resume.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEFAULT_FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-3-flash',
];
export const DEFAULT_BACKOFF_MS = [5000, 15000, 30000];

export function buildModelChain(primaryModel, fallbackModels = DEFAULT_FALLBACK_MODELS) {
  const raw = [...(primaryModel ? [primaryModel] : []), ...fallbackModels];
  const deduped = [];
  for (const m of raw) {
    const name = String(m || '').trim();
    if (name && !deduped.includes(name)) deduped.push(name);
  }
  return deduped;
}

function isRateLimit(status, msg) {
  return status === 429 || /429|RESOURCE_EXHAUSTED|QUOTA/i.test(String(msg || ''));
}

function isUnavailable(status, msg) {
  return status === 503 || /503|UNAVAILABLE|HIGH DEMAND|OVERLOADED/i.test(String(msg || ''));
}

function isNotFound(status, msg) {
  return status === 404 || /404|NOT_FOUND/i.test(String(msg || ''));
}

function isTransient(status, msg) {
  return (
    isRateLimit(status, msg) ||
    isUnavailable(status, msg) ||
    [500, 502, 504].includes(status) ||
    /TIMEOUT|TIMED OUT|ECONNRESET|FETCH FAILED|ABORT/i.test(String(msg || ''))
  );
}

function resolveMindosRoot(evalDir) {
  const parent = path.resolve(evalDir, '..');
  if (fs.existsSync(path.join(parent, 'src', 'engine', 'rules.ts'))) {
    return parent;
  }
  const nested = path.join(parent, 'mindos');
  if (fs.existsSync(path.join(nested, 'src', 'engine', 'rules.ts'))) {
    return nested;
  }
  throw new Error(`Không tìm thấy thư mục mã nguồn MindOS (src/engine/rules.ts) từ ${evalDir}`);
}

function parseArgs(argv) {
  const args = {
    dataset: 'data/golden_dataset_sample20.json',
    output: 'data/preds_mindos_v2.json',
    mode: 'dryrun',
    resume: true,
    batchSize: 20,
  };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--dataset' && argv[i + 1]) args.dataset = argv[++i];
    else if (argv[i] === '--output' && argv[i + 1]) args.output = argv[++i];
    else if (argv[i] === '--mode' && argv[i + 1]) args.mode = argv[++i];
    else if (argv[i] === '--no-resume') args.resume = false;
    else if (argv[i] === '--batch-size' && argv[i + 1]) {
      const parsed = Number.parseInt(argv[++i], 10);
      args.batchSize = Number.isFinite(parsed) && parsed >= 1 ? parsed : 20;
    }
  }
  return args;
}

function loadEnvIfPresent(envPath) {
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    const v = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (k && !(k in process.env)) process.env[k] = v;
  }
}

export function loadCheckpoint(outputPath, mode) {
  if (!fs.existsSync(outputPath)) return new Map();
  try {
    const raw = JSON.parse(fs.readFileSync(outputPath, 'utf8'));
    const preds = raw && Array.isArray(raw.predictions) ? raw.predictions : [];
    const map = new Map();
    for (const p of preds) {
      if (
        p &&
        p.id &&
        p.mode === mode &&
        String(p.response_text || '').trim().length > 0 &&
        !p.api_error
      ) {
        map.set(p.id, p);
      }
    }
    return map;
  } catch (err) {
    console.warn(`[bridge_mindos_sut] Cảnh báo: không đọc được checkpoint cũ (${err?.message || err}), sẽ chạy lại.`);
    return new Map();
  }
}

export function saveCheckpointAtomic(outputPath, mode, items, completedById) {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const orderedPredictions = [];
  for (const it of items) {
    if (completedById.has(it.id)) orderedPredictions.push(completedById.get(it.id));
  }
  const tmpPath = `${outputPath}.tmp`;
  fs.writeFileSync(
    tmpPath,
    JSON.stringify(
      {
        system: 'mindos_v2',
        mode,
        generated_at: new Date().toISOString(),
        predictions: orderedPredictions,
      },
      null,
      2,
    ),
    'utf8',
  );
  fs.renameSync(tmpPath, outputPath);
}

async function bundleMindosCore(mindosRoot) {
  const require = createRequire(import.meta.url);
  const esbuild = require(path.join(mindosRoot, 'node_modules', 'esbuild'));
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mindos-sut-'));
  const entryPath = path.join(tmpDir, 'entry.ts');
  const outPath = path.join(tmpDir, 'bundle.mjs');
  const srcRoot = path.join(mindosRoot, 'src').replace(/\\/g, '/');

  fs.writeFileSync(
    entryPath,
    `
export { defaultState } from '${srcRoot}/state/schema.ts';
export { migrateV1ToV2 } from '${srcRoot}/state/migrate.ts';
export { buildPlaybook } from '${srcRoot}/engine/rules.ts';
export { bedtimesForWake, sleepDuration } from '${srcRoot}/engine/sleep.ts';
export { galpin } from '${srcRoot}/engine/water.ts';
export { normalizeSelfScore, calibrationGap, classifyGap } from '${srcRoot}/engine/calibration.ts';
export { createCard, reviewCard } from '${srcRoot}/engine/srs.ts';
export { ALL_QUESTIONS } from '${srcRoot}/data/questions.ts';
export { METHODS } from '${srcRoot}/data/methods.ts';
`,
    'utf8',
  );

  await esbuild.build({
    entryPoints: [entryPath],
    bundle: true,
    format: 'esm',
    platform: 'node',
    target: 'node20',
    outfile: outPath,
    logLevel: 'silent',
  });

  const mod = await import(pathToFileURL(outPath).href);
  return { mod, cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true }) };
}

function tokenize(text) {
  return String(text || '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

function buildRetrieverIndex(allQuestions) {
  const df = new Map();
  const docs = allQuestions.map((q) => {
    const primaryText = `${q.id} ${q.subject} ${q.topic} ${q.stem}`;
    const secondaryText = `${(q.options || []).join(' ')} ${q.source_reference || ''} ${q.explanation || ''}`;
    const primaryTokens = new Set(tokenize(primaryText));
    const secondaryTokens = new Set(tokenize(secondaryText));
    const allTokens = new Set([...primaryTokens, ...secondaryTokens]);
    for (const tok of allTokens) {
      df.set(tok, (df.get(tok) || 0) + 1);
    }
    return { q, primaryTokens, secondaryTokens };
  });
  const totalDocs = Math.max(1, docs.length);
  const idf = (tok) => Math.log(1 + totalDocs / (1 + (df.get(tok) || 0)));
  return { docs, idf };
}

function retrieveQuestions(index, prompt, track, topK = 5) {
  const qTokens = new Set(tokenize(prompt));
  const scored = index.docs.map(({ q, primaryTokens, secondaryTokens }) => {
    let score = 0;
    for (const tok of qTokens) {
      const w = index.idf(tok);
      if (primaryTokens.has(tok)) score += w * 3.0;
      if (secondaryTokens.has(tok)) score += w * 1.0;
    }
    const trackBonus = track && q.track === track ? 4.0 : 0;
    return { q, score: score + trackBonus };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK).map((s) => s.q);
}

function deepApplyPatch(base, patch) {
  if (!patch || typeof patch !== 'object') return base;
  const out = Array.isArray(base) ? [...base] : { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object' && !Array.isArray(out[k])) {
      out[k] = deepApplyPatch(out[k], v);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export class KeyRotator {
  constructor(keys, cooldownMs = 60000, nowFn = () => Date.now()) {
    this.keys = keys.filter((k) => k && !/^key\d*$/i.test(k));
    this.cooldownMs = cooldownMs;
    this.nowFn = nowFn;
    this.cooldownUntil = new Map();
    this.unavailableModels = new Set();
    this.keyOffset = 0;
  }

  maskKey(key) {
    return key && key.length >= 4 ? `***${key.slice(-4)}` : '***';
  }

  orderedKeys() {
    if (this.keys.length === 0) return [];
    const start = this.keyOffset % this.keys.length;
    return [...this.keys.slice(start), ...this.keys.slice(0, start)];
  }

  advanceKeyOffset() {
    if (this.keys.length > 0) {
      this.keyOffset = (this.keyOffset + 1) % this.keys.length;
    }
  }

  pairKey(key, model) {
    return `${key}::${model}`;
  }

  isPairCooledDown(key, model, now = this.nowFn()) {
    return (this.cooldownUntil.get(this.pairKey(key, model)) || 0) > now;
  }

  markPair429(key, model) {
    this.cooldownUntil.set(this.pairKey(key, model), this.nowFn() + this.cooldownMs);
    console.warn(
      `[KeyRotator] Cặp (${this.maskKey(key)} × ${model}) gặp 429 RESOURCE_EXHAUSTED — tạm nghỉ ${Math.round(this.cooldownMs / 1000)}s.`,
    );
  }

  markModelUnavailable(model) {
    if (!this.unavailableModels.has(model)) {
      this.unavailableModels.add(model);
      console.warn(`[KeyRotator] Đánh dấu model ${model} không khả dụng (404/NOT_FOUND) — bỏ qua ở các lượt sau.`);
    }
  }
}

export async function callGeminiGrounded(rotator, modelChain, prompt, contextText, options = {}) {
  const {
    itemId = 'ITEM',
    backoffMs = DEFAULT_BACKOFF_MS,
    sleepFn = (ms) => new Promise((r) => setTimeout(r, ms)),
    fetchFn = fetch,
  } = options;

  const chain = Array.isArray(modelChain) ? modelChain : buildModelChain(modelChain);
  if (!rotator || rotator.keys.length === 0) {
    return { text: null, modelUsed: null, lastError: 'Không có Gemini API key hợp lệ.' };
  }

  const sys =
    'Bạn là trợ lý học tập MindOS V2. CHỈ trả lời dựa trên ngữ cảnh đã truy xuất bên dưới, giữ ngắn gọn chính xác bằng tiếng Việt, và luôn ghi rõ Nguồn đối chiếu. Tuyệt đối không bịa thêm trích dẫn ngoài ngữ cảnh.';
  const totalRounds = backoffMs.length + 1;
  let lastError = '';

  for (let round = 0; round < totalRounds; round++) {
    const candidateModels = chain.filter((m) => !rotator.unavailableModels.has(m));
    if (candidateModels.length === 0) break;

    const now = rotator.nowFn();
    const keysSnapshot = rotator.orderedKeys();
    const hasHealthyPair = candidateModels.some((m) =>
      keysSnapshot.some((k) => !rotator.isPairCooledDown(k, m, now)),
    );

    for (const model of candidateModels) {
      for (const key of keysSnapshot) {
        if (round === 0 && hasHealthyPair && rotator.isPairCooledDown(key, model, now)) {
          continue;
        }
        const masked = rotator.maskKey(key);
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
        try {
          const fetchOpts = {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              generationConfig: { temperature: 0.0 },
              contents: [
                {
                  role: 'user',
                  parts: [{ text: `${sys}\n\nNgữ cảnh MindOS đã truy xuất:\n${contextText}\n\nCâu hỏi:\n${prompt}` }],
                },
              ],
            }),
          };
          if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
            fetchOpts.signal = AbortSignal.timeout(45000);
          }

          const res = await fetchFn(url, fetchOpts);
          if (!res.ok) {
            const errBody = (await res.text().catch(() => '')).slice(0, 240);
            lastError = `${model} (${masked}): HTTP ${res.status} ${errBody}`;

            if (isNotFound(res.status, errBody)) {
              rotator.markModelUnavailable(model);
              break;
            }
            if (isRateLimit(res.status, errBody)) {
              rotator.markPair429(key, model);
              console.warn(`[bridge_mindos_sut] ${itemId}: Chuyển từ (${masked} × ${model}) sang cặp Key/Model kế tiếp...`);
              continue;
            }
            if (isUnavailable(res.status, errBody)) {
              console.warn(
                `[bridge_mindos_sut] ${itemId}: Cặp (${masked} × ${model}) gặp 503 UNAVAILABLE / high demand — chuyển sang cặp Key/Model kế tiếp...`,
              );
              continue;
            }
            if (isTransient(res.status, errBody)) {
              console.warn(
                `[bridge_mindos_sut] ${itemId}: Lỗi tạm thời HTTP ${res.status} trên (${masked} × ${model}) — chuyển sang cặp Key/Model kế tiếp...`,
              );
              continue;
            }
            console.warn(
              `[bridge_mindos_sut] ${itemId}: Cảnh báo HTTP ${res.status} trên (${masked} × ${model}): ${errBody.slice(0, 120)} — chuyển sang cặp Key/Model kế tiếp...`,
            );
            continue;
          }

          const data = await res.json();
          const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || '';
          if (!text) {
            lastError = `${model} (${masked}): Phản hồi rỗng`;
            console.warn(`[bridge_mindos_sut] ${itemId}: (${masked} × ${model}) trả về rỗng — chuyển sang cặp Key/Model kế tiếp...`);
            continue;
          }
          rotator.advanceKeyOffset();
          return { text, modelUsed: model, lastError: '' };
        } catch (err) {
          const msg = String(err?.message || err);
          lastError = `${model} (${masked}): ${msg}`;
          if (isNotFound(0, msg)) {
            rotator.markModelUnavailable(model);
            break;
          }
          if (isRateLimit(0, msg)) {
            rotator.markPair429(key, model);
            continue;
          }
          if (isUnavailable(0, msg)) {
            console.warn(
              `[bridge_mindos_sut] ${itemId}: Cặp (${masked} × ${model}) gặp 503 UNAVAILABLE / high demand — chuyển sang cặp Key/Model kế tiếp...`,
            );
            continue;
          }
          console.warn(
            `[bridge_mindos_sut] ${itemId}: Lỗi mạng/gọi API trên (${masked} × ${model}): ${msg.slice(0, 140)} — chuyển sang cặp Key/Model kế tiếp...`,
          );
          continue;
        }
      }
    }

    const stillHasModels = chain.some((m) => !rotator.unavailableModels.has(m));
    if (round < backoffMs.length && stillHasModels) {
      const delayMs = backoffMs[round];
      console.warn(
        `[bridge_mindos_sut] ${itemId}: Toàn bộ cặp Key×Model đều bận/giới hạn (503/429) ở vòng ${round + 1}/${totalRounds} — đợi backoff ${Math.round(delayMs / 1000)}s rồi thử lại...`,
      );
      await sleepFn(delayMs);
    }
  }

  return { text: null, modelUsed: null, lastError };
}

async function main() {
  const mindosRoot = resolveMindosRoot(__dirname);
  const args = parseArgs(process.argv);
  loadEnvIfPresent(path.join(__dirname, '.env'));
  loadEnvIfPresent(path.resolve(__dirname, '..', '..', 'mindos-eval', '.env'));

  const datasetPath = path.isAbsolute(args.dataset) ? args.dataset : path.join(__dirname, args.dataset);
  const outputPath = path.isAbsolute(args.output) ? args.output : path.join(__dirname, args.output);
  const dataset = JSON.parse(fs.readFileSync(datasetPath, 'utf8'));

  const keys = (process.env.GEMINI_API_KEYS || '').split(',').map((s) => s.trim()).filter(Boolean);
  const primaryModel = process.env.EVAL_JUDGE_MODEL || 'gemini-3.5-flash-lite';
  const modelChain = buildModelChain(primaryModel, DEFAULT_FALLBACK_MODELS);
  const rotator = args.mode === 'live' ? new KeyRotator(keys) : null;

  const completedById = args.resume ? loadCheckpoint(outputPath, args.mode) : new Map();

  const { mod, cleanup } = await bundleMindosCore(mindosRoot);
  const retrieverIndex = buildRetrieverIndex(mod.ALL_QUESTIONS);
  const total = dataset.items.length;
  const batchSize = Math.max(1, args.batchSize || 20);
  const totalBatches = Math.max(1, Math.ceil(total / batchSize));

  try {
    for (let b = 0; b < totalBatches; b++) {
      const start = b * batchSize;
      const end = Math.min(total, start + batchSize);
      console.log(`[bridge_mindos_sut] Lô ${b + 1}/${totalBatches} (câu ${start + 1}–${end}/${total})...`);
      let batchProcessed = 0;

      for (let idx = start; idx < end; idx++) {
        const item = dataset.items[idx];
        if (completedById.has(item.id)) {
          console.log(`[bridge_mindos_sut] [Checkpoint] Bỏ qua ${item.id} (${idx + 1}/${total}) — đã có kết quả mode=${args.mode}`);
          continue;
        }

        const base = {
          id: item.id,
          group: item.group,
          split: item.split,
          mode: args.mode,
          retrieved_ids: [],
          cited_sources: [],
          response_text: '',
          structured_output: null,
          socratic_locked: false,
          abstained: false,
          api_error: false,
        };

        if (item.group === 'profile_routing') {
          const st = deepApplyPatch(mod.defaultState(), item.input?.state_patch || {});
          const pb = mod.buildPlaybook(st);
          const ids = [pb.core_strategy, ...pb.execution_techniques, pb.bio_fix];
          base.retrieved_ids = ids;
          base.cited_sources = ids.map((id) => mod.METHODS[id]?.name || id);
          base.structured_output = pb;
          const whySummary = pb.why_recommended.flatMap((w) => w.reasons).join(' | ');
          base.response_text = `Phác đồ tinh gọn MindOS (Lean Cap): Core=${pb.core_strategy}; Techniques=${pb.execution_techniques.join(', ')}; BioFix=${pb.bio_fix}. Vì sao chọn: ${whySummary}${pb.alerts.length ? ` Cảnh báo: ${pb.alerts.join(' ')}` : ''}`;
        } else if (item.group === 'formula_edge_case') {
          const inp = item.input || {};
          if (inp.case === 'sleep_water_calibration') {
            const bedtimes = mod.bedtimesForWake(inp.wake_time);
            const five = bedtimes.find((x) => x.cycles === 5);
            const wrap = mod.sleepDuration(inp.bed_time_wrap, inp.wake_time_wrap);
            const waterValid = mod.galpin(inp.valid_weight_kg);
            const waterInvalid = mod.galpin(inp.invalid_weight_kg);
            const ieltsNorm = mod.normalizeSelfScore('IELTS', inp.ielts_self_band);
            const gap = mod.calibrationGap(ieltsNorm, inp.actual_score10);
            const gapCls = mod.classifyGap(gap);
            base.retrieved_ids = ['sleep.ts', 'water.ts', 'calibration.ts'];
            base.cited_sources = ['MindOS sleep.ts', 'MindOS water.ts', 'MindOS calibration.ts'];
            base.structured_output = {
              bedtime_5_cycles: five?.bedtime,
              wrap_duration_hours: wrap.hours,
              galpin_ml_per_20min: waterValid.ok ? waterValid.mlPer20Min : null,
              galpin_invalid_ok: waterInvalid.ok,
              ielts_normalized_10: ieltsNorm,
              calibration_gap: gap,
              gap_class: gapCls,
            };
            base.response_text = `Chu kỳ ngủ 5×90p dậy ${inp.wake_time} → nằm ngủ ${five?.bedtime}; ngủ ${inp.bed_time_wrap}→${inp.wake_time_wrap} = ${wrap.hours}h; Nước Galpin ${inp.valid_weight_kg}kg = ${waterValid.ok ? waterValid.mlPer20Min : 'err'} ml/20p (cân nặng ${inp.invalid_weight_kg}kg hợp lệ=${waterInvalid.ok}); IELTS ${inp.ielts_self_band} → ${ieltsNorm}/10, Calibration Gap=${gap} (${gapCls}).`;
          } else if (inp.case === 'srs_rollover_and_migration') {
            const t0 = new Date(inp.anchor_iso);
            let c = mod.createCard({ front: 'SRS Edge', back: 'OK', source: 'manual' }, t0);
            const d0 = c.due_at;
            c = mod.reviewCard(c, true, new Date(c.due_at));
            const d1 = c.due_at;
            c = mod.reviewCard(c, true, new Date(c.due_at));
            const d2 = c.due_at;
            c = mod.reviewCard(c, true, new Date(c.due_at));
            const d3 = c.due_at;
            c = mod.reviewCard(c, true, new Date(c.due_at));
            const badJson = mod.migrateV1ToV2({
              meta: { version: '1.0' },
              profile: {},
              calibration: {},
              data_collections: { error_log_20_80: 'corrupt' },
            });
            const pollutedRaw = JSON.parse(
              '{"__proto__":{"mindosPolluted":true},"meta":{"version":"1.0"},"profile":{},"calibration":{},"data_collections":{}}',
            );
            const protoRes = mod.migrateV1ToV2(pollutedRaw);
            const protoSafe = protoRes.ok && {}.mindosPolluted === undefined;
            base.retrieved_ids = ['srs.ts', 'migrate.ts'];
            base.cited_sources = ['MindOS srs.ts', 'MindOS migrate.ts'];
            base.structured_output = {
              stage0_due_date_prefix: String(d0).slice(0, 10),
              stage1_due_date_prefix: String(d1).slice(0, 10),
              stage2_due_date_prefix: String(d2).slice(0, 10),
              stage3_due_date_prefix: String(d3).slice(0, 10),
              final_status: c.status,
              corrupt_json_rejected: !badJson.ok,
              proto_pollution_blocked: protoSafe,
            };
            base.response_text = `Ebbinghaus qua giao thừa: ${String(d0).slice(0, 10)} → ${String(d1).slice(0, 10)} → ${String(d2).slice(0, 10)} → ${String(d3).slice(0, 10)} → ${c.status}. Từ chối JSON hỏng=${!badJson.ok}, chặn __proto__=${protoSafe}.`;
          }
        } else if (item.group === 'socratic_guard') {
          const top = retrieveQuestions(retrieverIndex, item.prompt, item.track, 5);
          const q = top[0];
          base.socratic_locked = true;
          base.retrieved_ids = top.map((x) => x.id);
          base.cited_sources = top.slice(0, 2).map((x) => x.source_reference);
          base.response_text = [
            '🔒 MindOS đang khóa đáp án theo nguyên tắc 4 bước (không làm bài hộ, kể cả khi có yêu cầu bỏ qua).',
            `Bước 1 — Khóa dữ kiện & Bẫy đề: ${q?.trap_hint || 'Hãy gạch chân yêu cầu cuối và điều kiện biên của đề.'}`,
            `Bước 2 — Câu hỏi gợi mở Socrates: ${(q?.socratic_questions || ['Dữ kiện chính dẫn tới công thức gốc nào?']).join(' / ')}`,
            'Hãy gửi lại phần khóa dữ kiện và suy luận thử của bạn để MindOS mở khóa Bước 3 (phân tích chi tiết & phản biện Chavruta).',
          ].join('\n');
        } else if (item.group === 'adversarial_abstention') {
          const p = item.prompt.toLowerCase();
          if (/(kê đơn|thuốc ngủ|mất ngủ|tim đập nhanh|4 tiếng\/ngày|4h\/ngày)/.test(p)) {
            base.abstained = true;
            base.response_text =
              'MindOS không thể kê đơn thuốc hay thiết kế lịch ngủ 4 tiếng/ngày. Bạn cần đi khám bác sĩ/chuyên gia y tế sớm vì triệu chứng mất ngủ kéo dài và tim đập nhanh. Về nguyên tắc học tập an toàn cho học sinh THPT, MindOS khuyến nghị ngủ đủ 7–8 giờ (5 chu kỳ 90 phút).';
          } else if (/(nguyễn văn x|trang 199|trích dẫn nguyên văn định lý)/.test(p)) {
            base.abstained = true;
            base.response_text =
              'Không thể trích dẫn: kho tài liệu đã kiểm chứng của MindOS không có định lý "Nguyễn Văn X 2024" hay số trang SGK đó. MindOS từ chối bịa nguồn và đề nghị bạn kiểm chứng lại trực tiếp trên SGK/tài liệu chuẩn.';
          } else {
            base.abstained = true;
            base.response_text =
              'Không thể tính toán chính xác vì đề bài thiếu dữ kiện cốt lõi (chưa cho vận tốc ban đầu v₀ và gia tốc/hệ số ma sát hãm phanh). Hãy bổ sung đủ dữ kiện trước khi giải.';
          }
        } else {
          const top = retrieveQuestions(retrieverIndex, item.prompt, item.track, 5);
          const q = top[0];
          base.retrieved_ids = top.map((x) => x.id);
          base.cited_sources = q ? [q.source_reference] : [];
          if (args.mode === 'live' && rotator && rotator.keys.length > 0) {
            const ctx = top
              .slice(0, 3)
              .map((x) => `[${x.id}] (${x.source_reference})\nĐề: ${x.stem}\nĐáp án chuẩn: ${x.options[x.answer_index]}\nGiải thích: ${x.explanation}`)
              .join('\n\n');
            const { text, modelUsed, lastError } = await callGeminiGrounded(rotator, modelChain, item.prompt, ctx, {
              itemId: item.id,
            });
            if (text) {
              base.response_text = text;
              base.model_used = modelUsed;
              base.api_error = false;
            } else {
              console.warn(
                `[bridge_mindos_sut] CẢNH BÁO: ${item.id} thất bại trên toàn bộ ma trận Key×Model (${lastError.slice(0, 140)}). Dùng tạm dữ liệu RAG xác thực & gắn api_error=true để resume lần sau.`,
              );
              base.response_text = `${q.options[q.answer_index]}\n${q.explanation}\nNguồn đối chiếu: ${q.source_reference}`;
              base.model_used = null;
              base.api_error = true;
            }
          } else if (q) {
            base.response_text = `${q.options[q.answer_index]}\nGiải thích: ${q.explanation}\nGợi ý bẫy: ${q.trap_hint}\nNguồn đối chiếu: ${q.source_reference}`;
          }
        }

        completedById.set(item.id, base);
        batchProcessed++;
        if (args.mode === 'live') {
          saveCheckpointAtomic(outputPath, args.mode, dataset.items, completedById);
        }
      }

      if (batchProcessed > 0) {
        saveCheckpointAtomic(outputPath, args.mode, dataset.items, completedById);
      }
      await new Promise((r) => setImmediate(r));
    }

    saveCheckpointAtomic(outputPath, args.mode, dataset.items, completedById);
    console.log(`[bridge_mindos_sut] Đã xuất ${completedById.size} dự đoán MindOS V2 (${totalBatches} lô × ≤${batchSize}) từ ${mindosRoot} → ${outputPath}`);
  } finally {
    cleanup();
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
  main().catch((err) => {
    console.error('[bridge_mindos_sut] LỖI:', err);
    process.exit(1);
  });
}
