import { useState } from 'react';
import { WebApp } from './web/WebApp';
import { MobileApp } from './mobile/MobileApp';
import { useDeviceMode } from './shared/hooks/useDeviceMode';
import { reapplyTournamentConfig, sortTeamRecordsByClubAndBoard } from './core/sanitizer';
import type {
  NatRecord,
  RawPlayerRow,
  ColumnMapping,
  SplitMode,
  TournamentType,
  AgeGroupPreset,
  CustomAgeCategory,
  TournamentConfig,
} from './core/types';

export function App() {
  const [splitMode] = useState<SplitMode>('surname_first');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [statusNotification, setStatusNotification] = useState<string | null>(null);

  // Step 1: Tournament Type & Cutoff Date (User selects first before importing)
  const [selectedTournamentType, setSelectedTournamentType] = useState<TournamentType | null>(null);
  const [cutoffDate, setCutoffDate] = useState<string>('');
  const [ageGroupPreset, setAgeGroupPreset] = useState<AgeGroupPreset>('even');
  const [customCategories, setCustomCategories] = useState<CustomAgeCategory[]>([]);
  const [presetManuallySet, setPresetManuallySet] = useState<boolean>(false);
  const [autoAssignFromCutoff, setAutoAssignFromCutoff] = useState<boolean>(true);
  const [autoAssignManuallySet, setAutoAssignManuallySet] = useState<boolean>(false);

  // Tournament registration state
  const [rawRows, setRawRows] = useState<RawPlayerRow[]>([]);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [records, setRecords] = useState<NatRecord[]>([]);

  const { isMobile } = useDeviceMode();

  const showNotification = (msg: string) => {
    setStatusNotification(msg);
    setTimeout(() => setStatusNotification(null), 4000);
  };

  const buildEffectiveConfig = (
    nextType: TournamentType | null = selectedTournamentType,
    nextCutoff: string = cutoffDate,
    nextPreset: AgeGroupPreset = ageGroupPreset,
    nextAutoAssign: boolean = autoAssignFromCutoff,
    nextCustomCategories: CustomAgeCategory[] = customCategories
  ): TournamentConfig => ({
    tournamentType: nextType || 'individual',
    cutoffDate: nextCutoff || `${new Date().getFullYear()}-01-01`,
    ageGroupPreset: nextPreset,
    customCategories: nextCustomCategories,
    autoAssignFromCutoff: nextAutoAssign,
  });

  const recalculateLoadedRecords = (nextConfig: TournamentConfig, notifyMsg?: string) => {
    if (records.length === 0) return;
    let updated = reapplyTournamentConfig(records, nextConfig);
    if (nextConfig.tournamentType === 'team') {
      updated = sortTeamRecordsByClubAndBoard(updated);
    }
    setRecords(updated);
    setSelectedCategory('all');
    if (notifyMsg) {
      showNotification(notifyMsg);
    }
  };

  const handleSelectTournamentType = (type: TournamentType) => {
    const nextPreset: AgeGroupPreset = presetManuallySet
      ? ageGroupPreset
      : type === 'team'
      ? 'odd'
      : 'even';
    const nextAutoAssign = autoAssignManuallySet
      ? autoAssignFromCutoff
      : type === 'individual';
    const effectiveCutoff =
      type === 'individual' && !cutoffDate && records.length > 0
        ? `${new Date().getFullYear()}-01-01`
        : cutoffDate;

    setSelectedTournamentType(type);
    setAgeGroupPreset(nextPreset);
    setAutoAssignFromCutoff(nextAutoAssign);
    if (effectiveCutoff !== cutoffDate) {
      setCutoffDate(effectiveCutoff);
    }

    if (records.length > 0) {
      const cfg = buildEffectiveConfig(type, effectiveCutoff, nextPreset, nextAutoAssign);
      recalculateLoadedRecords(
        cfg,
        type === 'team'
          ? 'Switched to Team Event — assigned Age Group + Team sequence Club Numbers!'
          : 'Switched to Individual Event — assigned division Club Numbers!'
      );
    }
  };

  const handleCutoffDateChange = (nextCutoff: string) => {
    setCutoffDate(nextCutoff);
    if (records.length > 0 && nextCutoff) {
      const cfg = buildEffectiveConfig(selectedTournamentType, nextCutoff, ageGroupPreset, autoAssignFromCutoff);
      recalculateLoadedRecords(
        cfg,
        `Recalculated player ages & Club Numbers using Cutoff Date ${nextCutoff}!`
      );
    }
  };

  const handleAgeGroupPresetChange = (preset: AgeGroupPreset) => {
    setPresetManuallySet(true);
    setAgeGroupPreset(preset);
    if (records.length > 0 && (preset !== 'custom' || customCategories.length > 0)) {
      const cfg = buildEffectiveConfig(
        selectedTournamentType,
        cutoffDate,
        preset,
        autoAssignFromCutoff,
        customCategories
      );
      const label =
        preset === 'odd'
          ? 'Odd (U07–U19)'
          : preset === 'even'
          ? 'Even (U06–U20)'
          : preset === 'custom'
          ? `Custom (${customCategories.length} categories)`
          : 'Auto-Detect';
      recalculateLoadedRecords(cfg, `Updated age brackets to ${label}!`);
    }
  };

  const handleCustomCategoriesChange = (nextCategories: CustomAgeCategory[]) => {
    setCustomCategories(nextCategories);
    if (records.length > 0 && ageGroupPreset === 'custom' && nextCategories.length > 0) {
      const cfg = buildEffectiveConfig(
        selectedTournamentType,
        cutoffDate,
        'custom',
        autoAssignFromCutoff,
        nextCategories
      );
      recalculateLoadedRecords(
        cfg,
        `Recalculated player age groups & Club Numbers using ${nextCategories.length} custom categories!`
      );
    }
  };

  const handleAutoAssignChange = (autoAssign: boolean) => {
    setAutoAssignManuallySet(true);
    setAutoAssignFromCutoff(autoAssign);
    if (records.length > 0) {
      const cfg = buildEffectiveConfig(selectedTournamentType, cutoffDate, ageGroupPreset, autoAssign);
      recalculateLoadedRecords(
        cfg,
        autoAssign
          ? 'Assigned Age Groups & Club Numbers directly from Cutoff Date!'
          : 'Restored sheet divisions and flagged Cutoff Date discrepancies!'
      );
    }
  };

  const handleRecordsImported = (
    newRecords: NatRecord[],
    newRawRows: RawPlayerRow[],
    newMapping: ColumnMapping
  ) => {
    setRecords(newRecords);
    setRawRows(newRawRows);
    setMapping(newMapping);
    setSelectedCategory('all');
    const modeLabel = selectedTournamentType === 'team' ? 'Team Event' : 'Individual Event';
    showNotification(`Processed ${newRecords.length} players (${modeLabel}) ready for Swiss-Manager!`);
  };

  const tournamentConfig = buildEffectiveConfig();
  const isSetupComplete =
    selectedTournamentType === 'team' ||
    (selectedTournamentType === 'individual' &&
      Boolean(cutoffDate) &&
      (ageGroupPreset !== 'custom' || customCategories.length > 0));

  const sharedProps = {
    records,
    onRecordsChange: setRecords,
    rawRows,
    mapping,
    onImport: handleRecordsImported,
    selectedCategory,
    onSelectCategory: setSelectedCategory,
    splitMode,
    statusNotification,
    onNotify: showNotification,
    isMobile,
    selectedTournamentType,
    cutoffDate,
    ageGroupPreset,
    customCategories,
    autoAssignFromCutoff,
    tournamentConfig,
    isSetupComplete,
    onSelectTournamentType: handleSelectTournamentType,
    onCutoffDateChange: handleCutoffDateChange,
    onAgeGroupPresetChange: handleAgeGroupPresetChange,
    onCustomCategoriesChange: handleCustomCategoriesChange,
    onAutoAssignChange: handleAutoAssignChange,
  };

  if (isMobile) {
    return <MobileApp {...sharedProps} />;
  }

  return <WebApp {...sharedProps} />;
}

export default App;
