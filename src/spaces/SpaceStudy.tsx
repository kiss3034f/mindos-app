// Space 2 — Phòng Học (Unified Practice Workspace with 4 segmented sub-tabs respecting the user's Level).
import { useState } from 'react';
import type { Question } from '../data/types';
import type { ContentReport, MindState } from '../state/schema';
import type { StudySubTab } from '../data/methods';
import type { MasteryLevel } from '../engine/progression';
import type { ActiveQuestionContext } from '../services/byokChatService';
import type { SourceStudyAction, StoredCustomSource } from '../services/sourceRetrieval';
import { Tab2Focus, type TimerMode } from '../tabs/Tab2Focus';
import { Tab3Practice } from '../tabs/Tab3Practice';
import { Tab4Memory, type MemTool } from '../tabs/Tab4Memory';
import { CustomSourceStudio } from './CustomSourceStudio';
import { MiniMockExam } from '../components/MiniMockExam';

const SUB_TABS: { id: StudySubTab; label: string; minLevel: MasteryLevel }[] = [
  { id: 'focus', label: 'Tập trung (Timer)', minLevel: 1 },
  { id: 'practice', label: 'Luyện đề 4 bước', minLevel: 2 },
  { id: 'mock', label: 'Kiểm tra áp lực thật', minLevel: 1 },
  { id: 'memory', label: 'Ghi nhớ & Ôn tập', minLevel: 1 },
  { id: 'sources', label: 'Kho Nguồn cá nhân', minLevel: 2 },
];

export function SpaceStudy({
  state,
  practicePool,
  activeSubTab,
  onChangeSubTab,
  effectiveLevel,
  previewAllLevels,
  focusPreset,
  focusDistractionFree,
  focusOpenZanshin,
  memoryTool,
  practiceMode,
  launchNonce,
  sources,
  includeMindosKb,
  onAddSource,
  onToggleSource,
  onDeleteSource,
  onToggleMindosKb,
  onExportSources,
  onImportSources,
  onRunStudyAction,
  onOpenByokSettings,
  onUpdateState,
  onReportError,
  onActiveQuestionChange,
  onExamActiveChange,
  onEnablePreviewAll,
  onNotify,
}: {
  state: MindState;
  practicePool: Question[];
  activeSubTab: StudySubTab;
  onChangeSubTab: (tab: StudySubTab) => void;
  effectiveLevel: MasteryLevel;
  previewAllLevels: boolean;
  focusPreset?: TimerMode;
  focusDistractionFree?: boolean;
  focusOpenZanshin?: boolean;
  memoryTool?: MemTool;
  practiceMode?: 'room4' | 'pretest' | 'custom';
  launchNonce: number;
  sources: StoredCustomSource[];
  includeMindosKb: boolean;
  onAddSource: (input: {
    title: string;
    subjectTag: string;
    kind: StoredCustomSource['kind'];
    sourceFormat?: StoredCustomSource['sourceFormat'];
    fileName?: string;
    rawText: string;
  }) => Promise<void>;
  onToggleSource: (id: string, enabled: boolean) => Promise<void>;
  onDeleteSource: (id: string) => Promise<void>;
  onToggleMindosKb: (enabled: boolean) => void;
  onExportSources: () => void;
  onImportSources: (raw: string) => Promise<void>;
  onRunStudyAction: (action: SourceStudyAction) => void;
  onOpenByokSettings?: () => void;
  onUpdateState: (updater: (prev: MindState) => MindState, immediate?: boolean) => void;
  onReportError: (r: ContentReport) => void;
  onActiveQuestionChange: (ctx: ActiveQuestionContext | null) => void;
  onExamActiveChange?: (active: boolean) => void;
  onEnablePreviewAll: () => void;
  onNotify?: (msg: string, tone?: 'ok' | 'info' | 'warn') => void;
}) {
  const [prefillRecall, setPrefillRecall] = useState<{ text: string; nonce: number } | null>(null);
  const [prefillCustom, setPrefillCustom] = useState<{ topic: string; stem: string; nonce: number } | null>(null);

  const handleSendToRecall = (text: string) => {
    setPrefillRecall({ text, nonce: Date.now() });
    onChangeSubTab('memory');
    onNotify?.('Đã nạp nội dung vào Khung Giấy Trắng (Active Recall).', 'info');
  };

  const handleSendToPractice = (topic: string, stem: string) => {
    setPrefillCustom({ topic, stem, nonce: Date.now() });
    onChangeSubTab('practice');
    onNotify?.('Đã chuyển đề bài sang Phòng 4 bước (chế độ Tự dán).', 'info');
  };

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-heading tracking-tight">Phòng Học</h1>
            <p className="text-sm text-muted mt-0.5">
              Một không gian duy nhất cho Tập trung, Luyện đề 4 bước, Ghi nhớ và Kho Nguồn riêng của bạn.
            </p>
          </div>
          <span
            className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${
              effectiveLevel === 3
                ? 'bg-violet-ui-soft text-violet-ui'
                : effectiveLevel === 2
                ? 'bg-brand-soft text-brand'
                : 'bg-ok-soft text-ok'
            }`}
          >
            Gợi ý theo Cấp {effectiveLevel}
          </span>
        </div>

        {/* Clean 4-item Segmented Sub-Tab Bar */}
        <div
          role="tablist"
          aria-label="Phân khu Phòng Học"
          className="inline-flex flex-wrap gap-1 p-1 rounded-xl bg-subtle border border-rule w-full sm:w-auto"
        >
          {SUB_TABS.map((t) => {
            const active = activeSubTab === t.id;
            const recommended = t.minLevel <= effectiveLevel;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangeSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                  active ? 'bg-card text-brand shadow-card' : 'text-body hover:text-heading'
                }`}
              >
                <span>{t.label}</span>
                {recommended && !active && (
                  <span className="w-1.5 h-1.5 rounded-full bg-ok shrink-0" title={`Phù hợp từ Cấp ${t.minLevel}`} />
                )}
              </button>
            );
          })}
        </div>
      </header>

      {activeSubTab === 'focus' && (
        <Tab2Focus
          state={state}
          onUpdateState={onUpdateState}
          initialMode={focusPreset}
          initialDistractionFree={focusDistractionFree}
          initialZanshinOpen={focusOpenZanshin}
          launchNonce={launchNonce}
          embedded
        />
      )}

      {activeSubTab === 'practice' && (
        <Tab3Practice
          state={state}
          practicePool={practicePool}
          onUpdateState={onUpdateState}
          onReportError={onReportError}
          onActiveQuestionChange={onActiveQuestionChange}
          onOpenSources={() => onChangeSubTab('sources')}
          initialSubMode={practiceMode}
          launchNonce={launchNonce}
          prefillCustom={prefillCustom}
          embedded
        />
      )}

      {activeSubTab === 'memory' && (
        <Tab4Memory
          state={state}
          onUpdateState={onUpdateState}
          initialTool={memoryTool}
          launchNonce={launchNonce}
          effectiveLevel={effectiveLevel}
          previewAllLevels={previewAllLevels}
          prefillRecall={prefillRecall}
          onOpenSources={() => onChangeSubTab('sources')}
          onEnablePreviewAll={onEnablePreviewAll}
          embedded
        />
      )}

      {activeSubTab === 'mock' && (
        <MiniMockExam
          state={state}
          onUpdateState={onUpdateState}
          onExamActiveChange={onExamActiveChange}
          onNotify={onNotify}
        />
      )}

      {activeSubTab === 'sources' && (
        <CustomSourceStudio
          sources={sources}
          selectedSubjects={state.profile.selected_subjects ?? []}
          includeMindosKb={includeMindosKb}
          onAddSource={onAddSource}
          onToggleSource={onToggleSource}
          onDeleteSource={onDeleteSource}
          onToggleMindosKb={onToggleMindosKb}
          onExportSources={onExportSources}
          onImportSources={onImportSources}
          onSendToRecall={handleSendToRecall}
          onSendToPractice={handleSendToPractice}
          onRunStudyAction={onRunStudyAction}
          onOpenByokSettings={onOpenByokSettings}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
