// Reusable Multi-Select Subject & Custom Skill Chip Picker with Quick Preset Combos and Smart Multi-Token Input.
import React, { useState } from 'react';
import {
  INDIVIDUAL_SUBJECT_CHIPS,
  parseSubjectInput,
  SUBJECT_PRESETS,
  type SubjectPreset,
} from '../engine/subjects';
import { IconPlus, IconX } from './Icons';

export function SubjectPicker({
  selected,
  onChange,
  onSelectPreset,
  compact = false,
  inputId = 'subject-multi-input',
}: {
  selected: string[];
  onChange: (next: string[]) => void;
  onSelectPreset?: (preset: SubjectPreset) => void;
  compact?: boolean;
  inputId?: string;
}) {
  const [draft, setDraft] = useState('');
  const [lastParsedMsg, setLastParsedMsg] = useState('');

  const normEq = (a: string, b: string) => a.toLowerCase().trim() === b.toLowerCase().trim();

  const toggleChip = (subj: string) => {
    const exists = selected.some((s) => normEq(s, subj));
    onChange(exists ? selected.filter((s) => !normEq(s, subj)) : [...selected, subj]);
    setLastParsedMsg('');
  };

  const applyPreset = (preset: SubjectPreset) => {
    onChange([...preset.subjects]);
    onSelectPreset?.(preset);
    setLastParsedMsg(`Đã chọn tổ hợp "${preset.label}" (${preset.subjects.length} môn).`);
  };

  const addFromDraft = () => {
    const parsed = parseSubjectInput(draft);
    if (parsed.length === 0) return;
    const next = [...selected];
    let addedCount = 0;
    for (const item of parsed) {
      if (!next.some((x) => normEq(x, item))) {
        next.push(item);
        addedCount++;
      }
    }
    onChange(next);
    setDraft('');
    setLastParsedMsg(
      addedCount > 0
        ? `Đã tách & thêm ${addedCount} môn/kỹ năng: ${parsed.join(', ')}.`
        : 'Các môn/kỹ năng bạn nhập đã có trong danh sách.',
    );
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addFromDraft();
    }
  };

  return (
    <div className={compact ? 'space-y-3' : 'space-y-4'}>
      {/* 1. Selected Chips */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-bold text-heading">
            Môn / Kỹ năng đang chọn ({selected.length})
          </span>
          {selected.length > 0 && (
            <button
              type="button"
              onClick={() => { onChange([]); setLastParsedMsg(''); }}
              className="text-muted hover:text-bad underline cursor-pointer"
            >
              Xóa hết
            </button>
          )}
        </div>
        {selected.length === 0 ? (
          <p className="text-xs text-muted rounded-xl border border-dashed border-rule bg-subtle px-3 py-2">
            Chưa chọn môn nào. Chọn nhanh tổ hợp bên dưới hoặc gõ nhiều môn cách nhau bởi khoảng trắng/dấu phẩy (VD: <strong>toán lý hóa</strong>).
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5" aria-label="Danh sách môn đã chọn">
            {selected.map((s) => (
              <span
                key={s}
                className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1 rounded-full bg-brand text-white text-xs font-semibold shadow-sm"
              >
                <span>{s}</span>
                <button
                  type="button"
                  onClick={() => toggleChip(s)}
                  aria-label={`Bỏ chọn ${s}`}
                  className="w-4 h-4 rounded-full bg-white/20 hover:bg-white/35 flex items-center justify-center cursor-pointer"
                >
                  <IconX className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* 2. Smart Multi-Token Custom Input */}
      <div className="space-y-1.5">
        <label htmlFor={inputId} className="block text-xs font-semibold text-heading">
          Nhập nhanh nhiều môn hoặc kỹ năng tự chọn
        </label>
        <div className="flex gap-2">
          <input
            id={inputId}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="VD: toán lý hóa · toan, li, anh · IELTS Writing, Python..."
            className="input text-xs min-h-[40px] flex-1"
          />
          <button
            type="button"
            disabled={!draft.trim()}
            onClick={addFromDraft}
            className="btn-primary text-xs min-h-[40px] px-4 shrink-0"
          >
            <IconPlus className="w-3.5 h-3.5" />
            Thêm
          </button>
        </div>
        {lastParsedMsg && <p className="text-[11px] font-semibold text-ok">{lastParsedMsg}</p>}
      </div>

      {/* 3. Quick Preset Combos */}
      <div className="space-y-1.5">
        <div className="text-xs font-semibold text-muted">Tổ hợp chọn nhanh (1 chạm)</div>
        <div className="flex flex-wrap gap-1.5">
          {SUBJECT_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset)}
              className="px-2.5 py-1.5 rounded-xl border border-rule bg-subtle hover:border-brand hover:bg-brand-soft text-xs font-semibold text-heading transition-colors cursor-pointer"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4. Individual Toggleable Chips */}
      <div className="space-y-1.5">
        <div className="text-xs font-semibold text-muted">Chọn lẻ từng môn / kỹ năng (bật / tắt tự do)</div>
        <div className="flex flex-wrap gap-1.5">
          {INDIVIDUAL_SUBJECT_CHIPS.map((subj) => {
            const active = selected.some((s) => normEq(s, subj));
            return (
              <button
                key={subj}
                type="button"
                aria-pressed={active}
                onClick={() => toggleChip(subj)}
                className={`px-2.5 py-1 rounded-full border text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'border-brand bg-brand-soft text-brand'
                    : 'border-rule bg-card text-body hover:border-brand hover:text-heading'
                }`}
              >
                {active ? `✓ ${subj}` : `+ ${subj}`}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
