// Client-side IndexedDB storage for MindOS Custom Source Studio (mindos_custom_sources_db).
// Anti-freeze design: raw document text stays in IndexedDB, NEVER dumped into localStorage mindos.v2.
import type { CustomSourceItem, CustomSourceMeta } from '../state/schema';
import { uid } from '../engine/time';
import {
  chunkDocument,
  countWords,
  type StoredCustomSource,
} from './sourceRetrieval';

export const IDB_NAME = 'mindos_custom_sources_db';
export const IDB_VERSION = 1;
export const IDB_STORE = 'sources';

// Safe in-memory fallback when IndexedDB is unavailable (e.g., restricted incognito / Node unit tests)
const memoryFallback = new Map<string, StoredCustomSource>();

function hasIndexedDb(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined' && window.indexedDB !== null;
  } catch {
    return false;
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Không mở được IndexedDB'));
  });
}

function runTx<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, mode);
        const store = tx.objectStore(IDB_STORE);
        const req = fn(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('Lỗi giao dịch IndexedDB'));
        tx.oncomplete = () => db.close();
        tx.onerror = () => db.close();
      }),
  );
}

export async function listCustomSources(): Promise<StoredCustomSource[]> {
  if (!hasIndexedDb()) {
    return Array.from(memoryFallback.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  try {
    const rows = await runTx<StoredCustomSource[]>('readonly', (store) => store.getAll());
    return (rows ?? []).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return Array.from(memoryFallback.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
}

export async function addCustomSource(input: {
  id?: string;
  title: string;
  subjectTag: string;
  kind: StoredCustomSource['kind'];
  sourceFormat?: StoredCustomSource['sourceFormat'];
  fileName?: string;
  rawText: string;
  enabled?: boolean;
  createdAt?: string;
}): Promise<StoredCustomSource> {
  const id = input.id || uid('src');
  const title = input.title.trim() || 'Nguồn không tiêu đề';
  const subjectTag = input.subjectTag.trim() || 'Khác';
  const rawText = input.rawText.trim();
  const chunks = chunkDocument({ sourceId: id, sourceTitle: title, subjectTag, rawText });
  const record: StoredCustomSource = {
    id,
    title,
    subjectTag,
    kind: input.kind,
    sourceFormat: input.sourceFormat,
    fileName: input.fileName,
    rawText,
    wordCount: countWords(rawText),
    chunks,
    enabled: input.enabled ?? true,
    createdAt: input.createdAt || new Date().toISOString(),
  };

  if (!hasIndexedDb()) {
    memoryFallback.set(record.id, record);
    return record;
  }
  try {
    await runTx('readwrite', (store) => store.put(record));
  } catch {
    memoryFallback.set(record.id, record);
  }
  return record;
}

export async function setCustomSourceEnabled(id: string, enabled: boolean): Promise<StoredCustomSource | null> {
  const all = await listCustomSources();
  const found = all.find((s) => s.id === id);
  if (!found) return null;
  const updated: StoredCustomSource = { ...found, enabled };
  if (!hasIndexedDb()) {
    memoryFallback.set(id, updated);
    return updated;
  }
  try {
    await runTx('readwrite', (store) => store.put(updated));
  } catch {
    memoryFallback.set(id, updated);
  }
  return updated;
}

export async function deleteCustomSource(id: string): Promise<void> {
  memoryFallback.delete(id);
  if (!hasIndexedDb()) return;
  try {
    await runTx('readwrite', (store) => store.delete(id));
  } catch {
    // ignore
  }
}

export async function clearAllCustomSources(): Promise<void> {
  memoryFallback.clear();
  if (!hasIndexedDb()) return;
  try {
    await runTx('readwrite', (store) => store.clear());
  } catch {
    // ignore
  }
}

export async function migrateLegacyLocalSources(legacy: CustomSourceItem[]): Promise<StoredCustomSource[]> {
  if (!legacy || legacy.length === 0) return listCustomSources();
  const existing = await listCustomSources();
  const existingIds = new Set(existing.map((e) => e.id));
  for (const item of legacy) {
    if (existingIds.has(item.id) || !item.content?.trim()) continue;
    await addCustomSource({
      id: item.id,
      title: item.title,
      subjectTag: item.subject || 'Khác',
      kind: item.kind || 'note',
      rawText: item.content,
      enabled: true,
      createdAt: item.created_at,
    });
  }
  return listCustomSources();
}

export function toCustomSourceMeta(src: StoredCustomSource): CustomSourceMeta {
  return {
    id: src.id,
    title: src.title,
    subjectTag: src.subjectTag,
    kind: src.kind,
    sourceFormat: src.sourceFormat,
    wordCount: src.wordCount,
    chunkCount: src.chunks.length,
    enabled: src.enabled,
    createdAt: src.createdAt,
  };
}

export function computeSourcesStorageStats(sources: StoredCustomSource[]): {
  totalBytes: number;
  formatted: string;
  totalWords: number;
  totalChunks: number;
  enabledCount: number;
} {
  let totalBytes = 0;
  let totalWords = 0;
  let totalChunks = 0;
  let enabledCount = 0;

  for (const s of sources) {
    totalBytes += new TextEncoder().encode(s.rawText).length;
    totalWords += s.wordCount;
    totalChunks += s.chunks.length;
    if (s.enabled) enabledCount++;
  }

  const formatted =
    totalBytes < 1024
      ? `${totalBytes} B`
      : totalBytes < 1024 * 1024
      ? `${(totalBytes / 1024).toFixed(1)} KB`
      : `${(totalBytes / (1024 * 1024)).toFixed(2)} MB`;

  return { totalBytes, formatted, totalWords, totalChunks, enabledCount };
}

export function exportSourcesJson(sources: StoredCustomSource[]): string {
  return JSON.stringify(
    {
      format: 'mindos_custom_sources_v1',
      exported_at: new Date().toISOString(),
      sources: sources.map((s) => ({
        id: s.id,
        title: s.title,
        subjectTag: s.subjectTag,
        kind: s.kind,
        sourceFormat: s.sourceFormat,
        fileName: s.fileName,
        rawText: s.rawText,
        enabled: s.enabled,
        createdAt: s.createdAt,
      })),
    },
    null,
    2,
  );
}

export async function importSourcesJson(raw: string): Promise<StoredCustomSource[]> {
  const parsed = JSON.parse(raw) as { sources?: Partial<StoredCustomSource>[] } | Partial<StoredCustomSource>[];
  const arr = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.sources) ? parsed.sources : null;
  if (!arr) throw new Error('Định dạng tệp kho nguồn không hợp lệ.');

  for (const item of arr) {
    if (!item || typeof item.rawText !== 'string' || item.rawText.trim().length < 5) continue;
    await addCustomSource({
      id: typeof item.id === 'string' ? item.id : undefined,
      title: typeof item.title === 'string' ? item.title : 'Nguồn nhập khẩu',
      subjectTag: typeof item.subjectTag === 'string' ? item.subjectTag : 'Khác',
      kind: item.kind === 'problem' || item.kind === 'summary' || item.kind === 'file' ? item.kind : 'note',
      sourceFormat:
        item.sourceFormat === 'pdf' ||
        item.sourceFormat === 'docx' ||
        item.sourceFormat === 'image' ||
        item.sourceFormat === 'text'
          ? item.sourceFormat
          : undefined,
      fileName: typeof item.fileName === 'string' ? item.fileName : undefined,
      rawText: item.rawText,
      enabled: typeof item.enabled === 'boolean' ? item.enabled : true,
      createdAt: typeof item.createdAt === 'string' ? item.createdAt : undefined,
    });
  }
  return listCustomSources();
}
