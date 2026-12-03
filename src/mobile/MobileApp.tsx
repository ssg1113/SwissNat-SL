import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { MobileHeader } from './components/MobileHeader';
import { MobileBottomNav, type MobileTab } from './components/MobileBottomNav';
import { MobileImportView } from './components/MobileImportView';
import { MobilePlayerList } from './components/MobilePlayerList';
import { MobileExportView } from './components/MobileExportView';
import { MobileHelpView } from './components/MobileHelpView';
import { InstallModal } from '../shared/components/InstallModal';
import type {
  NatRecord,
  RawPlayerRow,
  ColumnMapping,
  SplitMode,
  TournamentType,
  AgeGroupPreset,
  CustomAgeCategory,
  TournamentConfig,
} from '../core/types';

export interface MobileAppProps {
  records: NatRecord[];
  onRecordsChange: (records: NatRecord[]) => void;
  rawRows: RawPlayerRow[];
  mapping: ColumnMapping | null;
  onImport: (newRecords: NatRecord[], newRaw: RawPlayerRow[], newMap: ColumnMapping) => void;
  selectedCategory: string;
  onSelectCategory: (cat: string) => void;
  splitMode: SplitMode;
  statusNotification: string | null;
  onNotify: (msg: string) => void;
  isMobile?: boolean;
  selectedTournamentType: TournamentType | null;
  cutoffDate: string;
  ageGroupPreset: AgeGroupPreset;
  customCategories: CustomAgeCategory[];
  autoAssignFromCutoff: boolean;
  tournamentConfig: TournamentConfig;
  isSetupComplete: boolean;
  onSelectTournamentType: (type: TournamentType) => void;
  onCutoffDateChange: (date: string) => void;
  onAgeGroupPresetChange: (preset: AgeGroupPreset) => void;
  onCustomCategoriesChange: (categories: CustomAgeCategory[]) => void;
  onAutoAssignChange: (autoAssign: boolean) => void;
}

export const MobileApp: React.FC<MobileAppProps> = ({
  records,
  onRecordsChange,
  onImport,
  selectedCategory,
  onSelectCategory,
  splitMode,
  statusNotification,
  onNotify,
  selectedTournamentType,
  cutoffDate,
  ageGroupPreset,
  customCategories,
  autoAssignFromCutoff,
  tournamentConfig,
  isSetupComplete,
  onSelectTournamentType,
  onCutoffDateChange,
  onAgeGroupPresetChange,
  onCustomCategoriesChange,
  onAutoAssignChange,
}) => {
  const [activeTab, setActiveTab] = useState<MobileTab>(
    records.length > 0 ? 'players' : 'import'
  );
  const [isInstallOpen, setIsInstallOpen] = useState(false);

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      minHeight: '100dvh',
      background: 'var(--bg-primary)',
      paddingBottom: 'calc(76px + env(safe-area-inset-bottom, 18px))',
      overflowX: 'hidden',
      position: 'relative',
      width: '100%',
    }}>
      {/* Mobile Top Header */}
      <MobileHeader
        records={records}
        selectedCategory={selectedCategory}
        onNotify={onNotify}
        onOpenInstall={() => setIsInstallOpen(true)}
      />

      {/* Floating Status Notification Toast */}
      {statusNotification && (
        <div style={{
          position: 'fixed',
          top: 'calc(68px + env(safe-area-inset-top, 0px))',
          left: 'max(16px, env(safe-area-inset-left, 16px))',
          right: 'max(16px, env(safe-area-inset-right, 16px))',
          zIndex: 100,
          background: 'var(--bg-card)',
          border: '1px solid var(--accent-gold-border)',
          boxShadow: 'var(--shadow-lg)',
          borderRadius: 'var(--radius-md)',
          padding: '10px 14px',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          fontSize: 12.5,
          fontWeight: 600,
          color: 'var(--text-main)',
        }} className="animate-fade-in">
          <CheckCircle2 size={16} color="var(--accent-emerald)" />
          <span>{statusNotification}</span>
        </div>
      )}

      {/* Main Tab Content */}
      <main style={{ flex: 1 }}>
        {activeTab === 'import' && (
          <MobileImportView
            onRecordsImported={onImport}
            splitMode={splitMode}
            currentRecords={records}
            onGoToPlayers={() => setActiveTab('players')}
            onNotify={onNotify}
            selectedTournamentType={selectedTournamentType}
            cutoffDate={cutoffDate}
            ageGroupPreset={ageGroupPreset}
            customCategories={customCategories}
            autoAssignFromCutoff={autoAssignFromCutoff}
            tournamentConfig={tournamentConfig}
            isSetupComplete={isSetupComplete}
            onSelectTournamentType={onSelectTournamentType}
            onCutoffDateChange={onCutoffDateChange}
            onAgeGroupPresetChange={onAgeGroupPresetChange}
            onCustomCategoriesChange={onCustomCategoriesChange}
            onAutoAssignChange={onAutoAssignChange}
          />
        )}

        {activeTab === 'players' && (
          <MobilePlayerList
            records={records}
            onRecordsChange={onRecordsChange}
            selectedCategory={selectedCategory}
            onSelectCategory={onSelectCategory}
            onNotify={onNotify}
            tournamentConfig={tournamentConfig}
            onSelectTournamentType={onSelectTournamentType}
            onCutoffDateChange={onCutoffDateChange}
          />
        )}

        {activeTab === 'export' && (
          <MobileExportView
            records={records}
            selectedCategory={selectedCategory}
            onSelectCategory={onSelectCategory}
            onNotify={onNotify}
            tournamentConfig={tournamentConfig}
          />
        )}

        {activeTab === 'help' && (
          <MobileHelpView
            onOpenInstall={() => setIsInstallOpen(true)}
            onGoToImport={() => setActiveTab('import')}
          />
        )}
      </main>

      {/* Fixed Bottom Navigation Bar */}
      <MobileBottomNav
        activeTab={activeTab}
        onTabChange={setActiveTab}
        playerCount={records.length}
      />

      {/* Mobile & PC Separate Install Modal */}
      <InstallModal
        isOpen={isInstallOpen}
        onClose={() => setIsInstallOpen(false)}
        defaultTab="mobile"
      />
    </div>
  );
};
