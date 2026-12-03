import React, { useState } from 'react';
import {
  UploadCloud,
  Clipboard,
  ClipboardPaste,
  Link as LinkIcon,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ExternalLink,
  X,
  Lock,
} from 'lucide-react';
import { SAMPLE_GOOGLE_FORM_DATA } from '../../core/sampleData';
import {
  buildRecordsFromRows,
  fetchGoogleSheetRows,
  getGoogleSheetCsvDownloadLink,
  parseGoogleSheetLink,
  parseSheetText,
  parseWorkbookBuffer,
} from '../../core/sheetImport';
import { TournamentSetupCard } from '../../shared/components/TournamentSetupCard';
import type {
  RawPlayerRow,
  NatRecord,
  ColumnMapping,
  SplitMode,
  TournamentType,
  AgeGroupPreset,
  CustomAgeCategory,
  TournamentConfig,
} from '../../core/types';

interface MobileImportViewProps {
  onRecordsImported: (records: NatRecord[], rawData: RawPlayerRow[], mapping: ColumnMapping) => void;
  splitMode: SplitMode;
  currentRecords: NatRecord[];
  onGoToPlayers: () => void;
  onNotify?: (msg: string) => void;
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

export const MobileImportView: React.FC<MobileImportViewProps> = ({
  onRecordsImported,
  splitMode,
  currentRecords,
  onGoToPlayers,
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
  const [googleUrl, setGoogleUrl] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [pasteOpen, setPasteOpen] = useState(false);
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const trimmedUrl = googleUrl.trim();
  const linkInfo = trimmedUrl ? parseGoogleSheetLink(trimmedUrl) : null;
  const showLinkHint = trimmedUrl.length > 8 && !linkInfo;

  const ensureSetupComplete = (): boolean => {
    if (!isSetupComplete) {
      if (selectedTournamentType === 'individual' && !cutoffDate) {
        setErrorMsg('Please enter the Age Cutoff Date in Step 1 first.');
      } else if (
        selectedTournamentType === 'individual' &&
        ageGroupPreset === 'custom' &&
        customCategories.length === 0
      ) {
        setErrorMsg('Please add at least one Custom Age Category in Step 1 first.');
      } else {
        setErrorMsg('Please select Individual or Team Event in Step 1 first.');
      }
      return false;
    }
    return true;
  };

  const processRows = (rawRows: any[], sourceLabel: string) => {
    if (!ensureSetupComplete()) return;
    try {
      const { records, rows, mapping, wasWideTeamSheet, teamCount } = buildRecordsFromRows(
        rawRows,
        splitMode,
        undefined,
        tournamentConfig.cutoffDate,
        tournamentConfig
      );
      setErrorMsg(null);
      onRecordsImported(records, rows, mapping);
      if (wasWideTeamSheet) {
        onNotify?.(`Expanded ${teamCount} teams into ${records.length} players!`);
      } else {
        onNotify?.(`Loaded ${records.length} players from ${sourceLabel}!`);
      }
      onGoToPlayers();
    } catch (err: any) {
      setErrorMsg(err.message || 'No valid rows found.');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;

    if (!ensureSetupComplete()) {
      input.value = '';
      return;
    }

    setErrorMsg(null);
    const reader = new FileReader();
    reader.onload = evt => {
      try {
        processRows(parseWorkbookBuffer(evt.target?.result as ArrayBuffer), file.name);
      } catch (err: any) {
        setErrorMsg(`Failed to parse file: ${err.message || 'Unknown error'}`);
      } finally {
        input.value = '';
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleProcessPaste = () => {
    if (!ensureSetupComplete()) return;
    if (!pasteText.trim()) return;
    try {
      const rows = parseSheetText(pasteText);
      if (rows.length < 1) {
        setErrorMsg('Please paste at least a header row and 1 data row.');
        return;
      }
      processRows(rows, 'pasted rows');
    } catch (err: any) {
      setErrorMsg(`Failed to parse text: ${err.message}`);
    }
  };

  const handlePasteLinkFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setGoogleUrl(text.trim());
        setErrorMsg(null);
      }
    } catch {
      setErrorMsg('Clipboard access was blocked. Long-press the box and choose "Paste" instead.');
    }
  };

  const handleFetchGoogleSheet = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!ensureSetupComplete()) return;
    if (!trimmedUrl || loadingSheet) return;

    (document.activeElement as HTMLElement | null)?.blur?.();

    setLoadingSheet(true);
    setErrorMsg(null);
    try {
      const rows = await fetchGoogleSheetRows(trimmedUrl);
      processRows(rows, 'Google Sheets');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load the Google Sheet.');
    } finally {
      setLoadingSheet(false);
    }
  };

  const handleLoadSample = () => {
    processRows(SAMPLE_GOOGLE_FORM_DATA, 'the sample tournament');
  };

  const csvFallbackLink = errorMsg && linkInfo ? getGoogleSheetCsvDownloadLink(trimmedUrl) : null;

  return (
    <div style={{ padding: '16px 14px 80px', display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Current Records Quick Banner */}
      {currentRecords.length > 0 && (
        <div
          style={{
            background: 'var(--accent-emerald-light)',
            border: '1px solid var(--accent-emerald-border)',
            borderRadius: 'var(--radius-md)',
            padding: '12px 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <CheckCircle2 size={18} color="var(--accent-emerald-dark)" />
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--accent-emerald-dark)' }}>
                {currentRecords.length} Players Active ({tournamentConfig.tournamentType === 'team' ? 'Team' : 'Individual'})
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>
                {tournamentConfig.tournamentType === 'team'
                  ? `${new Set(currentRecords.map(r => r.Clubnumber).filter(Boolean)).size} Teams • Ready for Swiss-Manager`
                  : `Cutoff: ${tournamentConfig.cutoffDate} • Ready for Swiss-Manager`}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onGoToPlayers}
            style={{
              padding: '6px 12px',
              fontSize: 12,
              fontWeight: 700,
              borderRadius: 6,
              background: 'var(--accent-emerald)',
              color: '#ffffff',
              border: 'none',
              cursor: 'pointer',
            }}
          >
            View Players
          </button>
        </div>
      )}

      {/* STEP 1: Tournament Type & Cutoff Date Setup */}
      <TournamentSetupCard
        selectedType={selectedTournamentType}
        cutoffDate={cutoffDate}
        ageGroupPreset={ageGroupPreset}
        customCategories={customCategories}
        autoAssignFromCutoff={autoAssignFromCutoff}
        onSelectType={onSelectTournamentType}
        onCutoffDateChange={onCutoffDateChange}
        onAgeGroupPresetChange={onAgeGroupPresetChange}
        onCustomCategoriesChange={onCustomCategoriesChange}
        onAutoAssignChange={onAutoAssignChange}
        compact
      />

      {/* Error alert */}
      {errorMsg && (
        <div
          role="alert"
          style={{
            background: 'var(--accent-rose-light)',
            border: '1px solid var(--accent-rose-border)',
            color: 'var(--accent-rose-dark)',
            padding: '10px 14px',
            borderRadius: 'var(--radius-md)',
            display: 'flex',
            alignItems: 'flex-start',
            gap: 8,
            fontSize: 12.5,
            lineHeight: 1.45,
          }}
        >
          <AlertCircle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
          <div style={{ flex: 1 }}>
            <span>{errorMsg}</span>
            {csvFallbackLink && (
              <a
                href={csvFallbackLink}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                  marginTop: 6,
                  fontWeight: 700,
                  color: 'var(--accent-cyan-dark)',
                  textDecoration: 'underline',
                }}
              >
                <ExternalLink size={12} /> Download sheet as CSV, then upload it above
              </a>
            )}
          </div>
        </div>
      )}

      {/* Step 2 Lock Notice */}
      {!isSetupComplete && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '10px 12px',
            borderRadius: 'var(--radius-md)',
            background: '#fffbeb',
            border: '1px solid #fde68a',
            color: '#92400e',
            fontSize: 12,
            fontWeight: 600,
          }}
        >
          <Lock size={15} style={{ flexShrink: 0 }} />
          <span>
            {selectedTournamentType === 'individual' && !cutoffDate
              ? 'Enter the Age Cutoff Date in Step 1 above to unlock import.'
              : selectedTournamentType === 'individual' &&
                ageGroupPreset === 'custom' &&
                customCategories.length === 0
              ? 'Add at least one Custom Age Category in Step 1 above to unlock import.'
              : 'Select Individual or Team Event in Step 1 above to unlock import.'}
          </span>
        </div>
      )}

      {/* STEP 2: Import Methods */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          opacity: isSetupComplete ? 1 : 0.5,
          pointerEvents: isSetupComplete ? 'auto' : 'none',
        }}
      >
        {/* Primary Action 1: Upload File */}
        <label
          htmlFor="mobile-file-input"
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px 16px',
            borderRadius: 'var(--radius-lg)',
            border: '2px dashed var(--accent-gold)',
            background: 'var(--bg-card)',
            cursor: isSetupComplete ? 'pointer' : 'not-allowed',
            textAlign: 'center',
            gap: 8,
          }}
        >
          <div
            style={{
              width: 48,
              height: 48,
              borderRadius: '50%',
              background: 'var(--accent-gold-light)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--accent-gold-dark)',
            }}
          >
            <UploadCloud size={24} />
          </div>
          <div>
            <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-main)' }}>
              Choose Excel / CSV File
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
              {selectedTournamentType === 'team'
                ? '1-row-per-team (Player 1..7) or 1-row-per-player .xlsx / .csv'
                : 'Calculates Age = Cutoff − DOB & assigns Club#'}
            </div>
          </div>
          <input
            id="mobile-file-input"
            type="file"
            accept=".xlsx,.xls,.csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            onChange={handleFileUpload}
            disabled={!isSetupComplete}
            style={{ display: 'none' }}
          />
        </label>

        {/* Primary Action 2: Google Sheets Link */}
        <form
          onSubmit={handleFetchGoogleSheet}
          className="glass-panel"
          style={{
            padding: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            border: '1px solid var(--accent-cyan-border, var(--border-color))',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 'var(--radius-md)',
                background: 'var(--accent-cyan-light)',
                color: 'var(--accent-cyan-dark)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <LinkIcon size={18} />
            </div>
            <div>
              <label
                htmlFor="mobile-google-sheet-url"
                style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-main)', display: 'block' }}
              >
                Google Sheets Link
              </label>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                Paste the Google Form responses sheet link
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
              <input
                id="mobile-google-sheet-url"
                type="url"
                inputMode="url"
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="go"
                value={googleUrl}
                onChange={e => {
                  setGoogleUrl(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                disabled={!isSetupComplete}
                style={{
                  width: '100%',
                  padding: googleUrl ? '10px 32px 10px 12px' : '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  border: `1px solid ${showLinkHint ? 'var(--accent-rose-border)' : 'var(--border-color)'}`,
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-main)',
                  fontSize: 16,
                  boxSizing: 'border-box',
                }}
              />
              {googleUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setGoogleUrl('');
                    setErrorMsg(null);
                  }}
                  aria-label="Clear link"
                  style={{
                    position: 'absolute',
                    right: 6,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    width: 24,
                    height: 24,
                    borderRadius: '50%',
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--text-dim)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <X size={15} />
                </button>
              )}
            </div>

            {!googleUrl && (
              <button
                type="button"
                onClick={handlePasteLinkFromClipboard}
                style={{
                  padding: '10px 12px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-main)',
                  fontSize: 12.5,
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  flexShrink: 0,
                  cursor: 'pointer',
                }}
              >
                <ClipboardPaste size={15} />
                Paste
              </button>
            )}
          </div>

          {showLinkHint && (
            <div style={{ fontSize: 11.5, color: 'var(--accent-rose-dark)' }}>
              Paste a full <strong>docs.google.com/spreadsheets</strong> link.
            </div>
          )}

          <button
            type="submit"
            disabled={!linkInfo || loadingSheet || !isSetupComplete}
            style={{
              width: '100%',
              padding: '11px',
              borderRadius: 'var(--radius-sm)',
              border: 'none',
              background: linkInfo && isSetupComplete ? 'var(--accent-cyan)' : 'var(--border-color)',
              color: '#ffffff',
              fontWeight: 700,
              fontSize: 13.5,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              cursor: linkInfo && !loadingSheet && isSetupComplete ? 'pointer' : 'not-allowed',
            }}
          >
            {loadingSheet ? (
              <>
                <RefreshCw size={15} className="animate-spin" /> Loading Sheet...
              </>
            ) : (
              <>
                <Sparkles size={15} /> Import from Google Sheets
              </>
            )}
          </button>

          <div style={{ fontSize: 11, color: 'var(--text-dim)', lineHeight: 1.4 }}>
            In Google Sheets: tap <strong>Share → Anyone with the link (Viewer)</strong>, then copy the link.
          </div>
        </form>

        {/* Secondary Action 3: Paste Spreadsheet Text */}
        <div className="glass-panel" style={{ padding: 14 }}>
          <button
            type="button"
            onClick={() => setPasteOpen(!pasteOpen)}
            style={{
              width: '100%',
              background: 'none',
              border: 'none',
              padding: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              cursor: 'pointer',
              color: 'var(--text-main)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--accent-emerald-light)',
                  color: 'var(--accent-emerald-dark)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Clipboard size={18} />
              </div>
              <div style={{ textAlign: 'left' }}>
                <div style={{ fontSize: 14, fontWeight: 700 }}>Paste Copied Rows</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  Copy cells from Sheets / Excel &amp; paste
                </div>
              </div>
            </div>
            <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent-gold)' }}>
              {pasteOpen ? 'Hide' : 'Open'}
            </span>
          </button>

          {pasteOpen && (
            <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <textarea
                value={pasteText}
                onChange={e => setPasteText(e.target.value)}
                placeholder="Paste copied rows including the header row here..."
                rows={5}
                style={{
                  width: '100%',
                  padding: 10,
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-secondary)',
                  color: 'var(--text-main)',
                  fontSize: 16,
                  fontFamily: 'monospace',
                  resize: 'vertical',
                  boxSizing: 'border-box',
                }}
              />
              <button
                type="button"
                onClick={handleProcessPaste}
                disabled={!pasteText.trim() || !isSetupComplete}
                style={{
                  width: '100%',
                  padding: '10px',
                  borderRadius: 'var(--radius-sm)',
                  border: 'none',
                  background: pasteText.trim() && isSetupComplete ? 'var(--accent-emerald)' : 'var(--border-color)',
                  color: '#ffffff',
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: pasteText.trim() && isSetupComplete ? 'pointer' : 'not-allowed',
                }}
              >
                Process Pasted Data
              </button>
            </div>
          )}
        </div>

        {/* Demo / Test Sample Data */}
        <button
          type="button"
          onClick={handleLoadSample}
          disabled={!isSetupComplete}
          style={{
            padding: '12px',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--accent-gold-border)',
            background: 'var(--accent-gold-light)',
            color: 'var(--accent-gold-dark)',
            fontWeight: 700,
            fontSize: 13,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            cursor: isSetupComplete ? 'pointer' : 'not-allowed',
          }}
        >
          <Sparkles size={16} />
          Load Sri Lankan Sample Tournament (15 Players)
        </button>
      </div>
    </div>
  );
};
