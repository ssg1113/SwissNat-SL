import React, { useState } from 'react';
import {
  UploadCloud,
  Link as LinkIcon,
  CheckCircle,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  RefreshCw,
  Clipboard,
  ExternalLink,
  HelpCircle,
  Download,
  FileSpreadsheet,
  Table,
  Lock,
} from 'lucide-react';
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
import { downloadNatXls, downloadNatXlsx } from '../../core/natBuilder';
import {
  buildRecordsFromRows,
  fetchGoogleSheetRows,
  getGoogleSheetCsvDownloadLink as buildCsvDownloadLink,
  parseSheetText,
  parseWorkbookBuffer,
} from '../../core/sheetImport';
import { TournamentSetupCard } from '../../shared/components/TournamentSetupCard';

export interface WebImportTabProps {
  onRecordsImported: (records: NatRecord[], rawData: RawPlayerRow[], mapping: ColumnMapping) => void;
  splitMode: SplitMode;
  currentMapping: ColumnMapping | null;
  currentRecords?: NatRecord[];
  onGoToTable?: () => void;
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

export const WebImportTab: React.FC<WebImportTabProps> = ({
  onRecordsImported,
  splitMode,
  currentMapping,
  currentRecords,
  onGoToTable,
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
  const [googleSheetUrl, setGoogleSheetUrl] = useState('');
  const [clipboardText, setClipboardText] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [activeImportMethod, setActiveImportMethod] = useState<'upload' | 'paste' | 'url'>('upload');

  const requireSetup = (): boolean => {
    if (!isSetupComplete) {
      if (selectedTournamentType === 'individual' && !cutoffDate) {
        setErrorMessage('Please enter the Age Cutoff Date in Step 1 before importing players.');
      } else if (
        selectedTournamentType === 'individual' &&
        ageGroupPreset === 'custom' &&
        customCategories.length === 0
      ) {
        setErrorMessage(
          'Please add at least one Custom Age Category in Step 1 (paste unorganized text or add one by one) before importing players.'
        );
      } else {
        setErrorMessage('Please select the Tournament Type (Individual or Team Event) in Step 1 first.');
      }
      return false;
    }
    return true;
  };

  // Parse raw sheet rows into NatRecords using selected TournamentType & Cutoff Date
  const processRawRows = (rawRows: any[], mappingOverride?: ColumnMapping) => {
    if (!requireSetup()) return;
    try {
      const { records, rows, mapping, wasWideTeamSheet, teamCount } = buildRecordsFromRows(
        rawRows,
        splitMode,
        mappingOverride,
        tournamentConfig.cutoffDate,
        tournamentConfig
      );
      onRecordsImported(records, rows, mapping);
      if (wasWideTeamSheet) {
        setSuccessMessage(
          `Expanded ${teamCount} team rows into ${records.length} player rows (1 row per player, team names preserved, Club Numbers assigned)!`
        );
      } else if (tournamentConfig.tournamentType === 'team') {
        const uniqueTeams = new Set(records.map(r => r.Clubnumber).filter(Boolean)).size;
        setSuccessMessage(
          `Processed ${records.length} team players across ${uniqueTeams} teams!`
        );
      } else {
        setSuccessMessage(
          `Successfully processed ${records.length} registrations (Individual Event, Cutoff: ${tournamentConfig.cutoffDate})!`
        );
      }
      setErrorMessage(null);
    } catch (err: any) {
      setErrorMessage(err.message || 'No valid data rows found in the uploaded file or link.');
    }
  };

  // Handle file drop / upload (.xlsx, .xls, .csv)
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;

    if (!requireSetup()) {
      input.value = '';
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    const reader = new FileReader();
    reader.onload = evt => {
      try {
        processRawRows(parseWorkbookBuffer(evt.target?.result as ArrayBuffer));
      } catch (err: any) {
        setErrorMessage(`Failed to read file: ${err.message || 'Unknown error'}`);
      } finally {
        setLoading(false);
        input.value = '';
      }
    };
    reader.readAsArrayBuffer(file);
  };

  // Handle Fast Clipboard Paste (Google Sheet TSV / CSV)
  const handleProcessClipboard = () => {
    if (!requireSetup()) return;
    if (!clipboardText.trim()) {
      setErrorMessage('Please paste rows from your Google Sheet or Excel export first.');
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      processRawRows(parseSheetText(clipboardText));
    } catch (err: any) {
      setErrorMessage(`Failed to parse pasted text: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Handle Google Sheet URL Fetch
  const handleFetchGoogleSheet = async () => {
    if (!requireSetup()) return;
    if (!googleSheetUrl.trim()) {
      setErrorMessage('Please paste a valid Google Sheet or Google Apps Script URL.');
      return;
    }

    setLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const rows = await fetchGoogleSheetRows(googleSheetUrl);
      processRawRows(rows);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to fetch Google Sheet.');
    } finally {
      setLoading(false);
    }
  };

  const getGoogleSheetCsvDownloadLink = () => buildCsvDownloadLink(googleSheetUrl);

  return (
    <div style={{ maxWidth: 1040, margin: '0 auto', padding: '24px 24px', width: '100%' }}>
      {/* STEP 1: Tournament Type & Cutoff Date Setup (Required First) */}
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
      />

      {/* Alert Messages */}
      {errorMessage && (
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: 12,
            background: 'var(--accent-rose-light)',
            border: '1px solid var(--accent-rose-border)',
            color: 'var(--accent-rose-dark)',
            padding: '14px 18px',
            borderRadius: 'var(--radius-md)',
            marginBottom: 20,
            fontSize: 13,
            lineHeight: 1.5,
          }}
        >
          <AlertCircle size={20} style={{ flexShrink: 0, marginTop: 1 }} />
          <div style={{ flex: 1 }}>
            <strong>Notice: </strong>
            {errorMessage}
            {getGoogleSheetCsvDownloadLink() && (
              <div style={{ marginTop: 8 }}>
                <a
                  href={getGoogleSheetCsvDownloadLink()!}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    color: 'var(--accent-cyan-dark)',
                    fontWeight: 700,
                    textDecoration: 'underline',
                  }}
                >
                  <ExternalLink size={14} /> Open direct CSV download link in new tab
                </a>
              </div>
            )}
          </div>
        </div>
      )}

      {successMessage && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            background: 'var(--accent-emerald-light)',
            border: '1px solid var(--accent-emerald-border)',
            color: 'var(--accent-emerald-dark)',
            padding: '14px 18px',
            borderRadius: 'var(--radius-md)',
            marginBottom: 20,
            fontSize: 13,
            fontWeight: 600,
          }}
        >
          <CheckCircle size={20} />
          <div>{successMessage}</div>
        </div>
      )}

      {/* Prominent Direct Download Card (When players are loaded) */}
      {currentRecords && currentRecords.length > 0 && (
        <div
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--accent-gold-border)',
            borderRadius: 'var(--radius-lg)',
            padding: '20px 24px',
            marginBottom: 24,
            boxShadow: 'var(--shadow-sm)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <CheckCircle2 size={20} color="var(--accent-emerald)" />
              <h3 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-main)', margin: 0 }}>
                Cleaned NAT File Ready for Swiss-Manager
              </h3>
              <span className="badge badge-gold" style={{ fontSize: 11, padding: '2px 8px' }}>
                {currentRecords.length} Players • {tournamentConfig.tournamentType === 'team' ? 'Team Event' : 'Individual'}
              </span>
            </div>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 4, marginBottom: 0 }}>
              {tournamentConfig.tournamentType === 'team' ? (
                <>
                  1 row per player • {new Set(currentRecords.map(r => r.Clubnumber).filter(Boolean)).size} Teams • Sheet 1 (Nat, 13 columns) &amp; Sheet 2 (Help) ready for Swiss-Manager.
                </>
              ) : (
                <>
                  Cutoff Date: <strong>{tournamentConfig.cutoffDate}</strong> • Sheet 1 (Nat, 13 columns) &amp; Sheet 2 (Help) ready for Swiss-Manager.
                </>
              )}
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <button
              onClick={() => {
                try {
                  downloadNatXls(currentRecords, 'Nat_File_Master.xls');
                  onNotify?.(`Downloaded "Nat_File_Master.xls" (${currentRecords.length} players) ready for Swiss-Manager!`);
                } catch (err: any) {
                  console.error('Download XLS error:', err);
                  alert(`Download failed: ${err.message || 'Unknown error'}`);
                }
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '10px 18px',
                fontSize: 13,
                fontWeight: 700,
                borderRadius: 'var(--radius-md)',
                background: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)',
                color: '#ffffff',
                boxShadow: '0 4px 12px rgba(217, 119, 6, 0.25)',
                cursor: 'pointer',
              }}
              title="Download Swiss-Manager compatible Excel 97-2003 BIFF8 .xls file"
            >
              <Download size={16} strokeWidth={2.5} />
              Download .xls ({currentRecords.length})
            </button>

            <button
              onClick={() => {
                try {
                  downloadNatXlsx(currentRecords, 'Nat_File_Master.xlsx');
                  onNotify?.(`Downloaded "Nat_File_Master.xlsx" (${currentRecords.length} players)`);
                } catch (err: any) {
                  console.error('Download XLSX error:', err);
                  alert(`Download failed: ${err.message || 'Unknown error'}`);
                }
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '10px 14px',
                fontSize: 13,
                fontWeight: 600,
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-card)',
                color: 'var(--text-main)',
                border: '1px solid var(--border-color)',
                cursor: 'pointer',
              }}
              title="Download modern Excel .xlsx file"
            >
              <FileSpreadsheet size={15} color="var(--accent-emerald)" />
              .xlsx
            </button>

            {onGoToTable && (
              <button
                onClick={onGoToTable}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '10px 16px',
                  fontSize: 13,
                  fontWeight: 600,
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-card)',
                  color: 'var(--text-main)',
                  border: '1px solid var(--border-color)',
                  cursor: 'pointer',
                }}
              >
                <Table size={15} />
                View &amp; Edit in Table
              </button>
            )}
          </div>
        </div>
      )}

      {/* STEP 2: Import Registration Data (Unlocked once Step 1 is complete) */}
      <div style={{ position: 'relative' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <span
            style={{
              fontSize: 11,
              fontWeight: 800,
              padding: '3px 9px',
              borderRadius: 'var(--radius-full)',
              background: isSetupComplete ? 'var(--accent-gold)' : 'var(--bg-secondary)',
              color: isSetupComplete ? '#ffffff' : 'var(--text-dim)',
              border: isSetupComplete ? 'none' : '1px solid var(--border-color)',
              letterSpacing: '0.04em',
              textTransform: 'uppercase',
            }}
          >
            Step 2
          </span>
          <h3 style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
            Import Registration Data
          </h3>
        </div>

        {!isSetupComplete && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '12px 16px',
              marginBottom: 14,
              borderRadius: 'var(--radius-md)',
              background: '#fffbeb',
              border: '1px solid #fde68a',
              color: '#92400e',
              fontSize: 12.5,
              fontWeight: 600,
            }}
          >
            <Lock size={16} style={{ flexShrink: 0 }} />
            <span>
              {selectedTournamentType === 'individual' && !cutoffDate ? (
                <>
                  Enter the <strong>Age Cutoff Date</strong> in Step 1 above before importing players.
                </>
              ) : selectedTournamentType === 'individual' &&
                ageGroupPreset === 'custom' &&
                customCategories.length === 0 ? (
                <>
                  Add at least one <strong>Custom Age Category</strong> in Step 1 above (paste text or add one by one) before importing players.
                </>
              ) : (
                <>
                  Select <strong>Individual Event</strong> or <strong>Team Event</strong> in Step 1 above before importing players.
                </>
              )}
            </span>
          </div>
        )}

        <div
          style={{
            opacity: isSetupComplete ? 1 : 0.55,
            pointerEvents: isSetupComplete ? 'auto' : 'none',
            transition: 'opacity 0.2s ease',
          }}
        >
          {/* Import Method Subtabs */}
          <div
            style={{
              display: 'flex',
              gap: 8,
              marginBottom: 16,
              borderBottom: '1px solid var(--border-color)',
              paddingBottom: 8,
            }}
          >
            <button
              onClick={() => setActiveImportMethod('upload')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '8px 16px',
                fontSize: 13,
                fontWeight: 700,
                borderRadius: 'var(--radius-md)',
                background: activeImportMethod === 'upload' ? 'var(--accent-gold)' : 'var(--bg-secondary)',
                color: activeImportMethod === 'upload' ? '#ffffff' : 'var(--text-muted)',
              }}
            >
              <UploadCloud size={16} />
              Upload File (.xlsx / .csv)
            </button>

            <button
              onClick={() => setActiveImportMethod('paste')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '8px 16px',
                fontSize: 13,
                fontWeight: 700,
                borderRadius: 'var(--radius-md)',
                background: activeImportMethod === 'paste' ? 'var(--accent-gold)' : 'var(--bg-secondary)',
                color: activeImportMethod === 'paste' ? '#ffffff' : 'var(--text-muted)',
              }}
            >
              <Clipboard size={16} />
              Paste from Clipboard (Fastest)
            </button>

            <button
              onClick={() => setActiveImportMethod('url')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '8px 16px',
                fontSize: 13,
                fontWeight: 700,
                borderRadius: 'var(--radius-md)',
                background: activeImportMethod === 'url' ? 'var(--accent-gold)' : 'var(--bg-secondary)',
                color: activeImportMethod === 'url' ? '#ffffff' : 'var(--text-muted)',
              }}
            >
              <LinkIcon size={16} />
              Google Sheet URL Sync
            </button>
          </div>

          {/* Method 1: Upload File */}
          {activeImportMethod === 'upload' && (
            <div className="glass-panel" style={{ padding: 26, marginBottom: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
                <div
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--accent-gold-light)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--accent-gold-dark)',
                  }}
                >
                  <UploadCloud size={20} />
                </div>
                <div>
                  <h3 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-main)' }}>
                    Upload {selectedTournamentType === 'team' ? 'Team Event' : 'Tournament'} Registration Sheet
                  </h3>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {selectedTournamentType === 'team'
                      ? 'Drag & drop your 1-row-per-team (Player 1..7) or 1-row-per-player .xlsx, .xls, or .csv sheet'
                      : 'Drag & drop your .xlsx, .xls, or .csv registration file (calculates Age = Cutoff Date − Birthday & assigns Club#)'}
                  </p>
                </div>
              </div>

              <label
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '2px dashed var(--accent-gold)',
                  borderRadius: 'var(--radius-lg)',
                  padding: '36px 20px',
                  cursor: isSetupComplete ? 'pointer' : 'not-allowed',
                  background: 'var(--bg-secondary)',
                  transition: 'border-color 0.2s',
                }}
              >
                <UploadCloud size={40} color="var(--accent-gold)" style={{ marginBottom: 12, opacity: 0.9 }} />
                <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-main)' }}>
                  Click to Browse or Drag File Here
                </span>
                <span style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 4 }}>
                  Supports Excel (.xlsx, .xls) and CSV exports from Google Forms, CFSL, or SLSCA sheets
                </span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileUpload}
                  style={{ display: 'none' }}
                  disabled={loading || !isSetupComplete}
                />
              </label>
            </div>
          )}

          {/* Method 2: Fast Clipboard Paste */}
          {activeImportMethod === 'paste' && (
            <div className="glass-panel" style={{ padding: 26, marginBottom: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
                <div
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--accent-emerald-light)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--accent-emerald-dark)',
                  }}
                >
                  <Clipboard size={20} />
                </div>
                <div>
                  <h3 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-main)' }}>
                    Paste Directly from Google Sheets
                  </h3>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    Select all rows in Google Sheet (Ctrl+A, Ctrl+C) and paste below (Ctrl+V)
                  </p>
                </div>
              </div>

              <textarea
                rows={7}
                placeholder="Paste your copied spreadsheet cells here... (Includes headers and rows)"
                value={clipboardText}
                onChange={e => setClipboardText(e.target.value)}
                disabled={!isSetupComplete}
                style={{
                  width: '100%',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-md)',
                  padding: '12px 14px',
                  color: 'var(--text-main)',
                  fontSize: 12,
                  fontFamily: 'var(--font-mono)',
                  lineHeight: 1.4,
                  resize: 'vertical',
                }}
              />

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginTop: 12,
                  flexWrap: 'wrap',
                  gap: 10,
                }}
              >
                <span style={{ fontSize: 12, color: 'var(--text-dim)' }}>
                  Works completely offline with zero CORS restrictions or sharing permission requirements.
                </span>
                <button
                  onClick={handleProcessClipboard}
                  disabled={loading || !clipboardText.trim() || !isSetupComplete}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '10px 18px',
                    borderRadius: 'var(--radius-md)',
                    fontSize: 13,
                    fontWeight: 700,
                    background:
                      !clipboardText.trim() || !isSetupComplete
                        ? 'var(--border-color)'
                        : 'linear-gradient(135deg, #059669 0%, #047857 100%)',
                    color: '#ffffff',
                    cursor: !clipboardText.trim() || !isSetupComplete ? 'not-allowed' : 'pointer',
                  }}
                >
                  <Sparkles size={15} />
                  Sanitize &amp; Assign Club#
                </button>
              </div>
            </div>
          )}

          {/* Method 3: Google Sheet URL */}
          {activeImportMethod === 'url' && (
            <div className="glass-panel" style={{ padding: 26, marginBottom: 20 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
                <div
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--accent-cyan-light)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--accent-cyan-dark)',
                  }}
                >
                  <LinkIcon size={20} />
                </div>
                <div>
                  <h3 style={{ fontSize: 16, fontWeight: 700, color: 'var(--text-main)' }}>
                    Sync from Google Sheet Link
                  </h3>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    Paste the public Google Sheet view link
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <input
                  type="url"
                  placeholder="https://docs.google.com/spreadsheets/d/.../edit"
                  value={googleSheetUrl}
                  onChange={e => setGoogleSheetUrl(e.target.value)}
                  disabled={!isSetupComplete}
                  style={{
                    width: '100%',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--border-color)',
                    borderRadius: 'var(--radius-md)',
                    padding: '10px 14px',
                    color: 'var(--text-main)',
                    fontSize: 13,
                  }}
                />

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 10,
                  }}
                >
                  <span style={{ fontSize: 11, color: 'var(--text-dim)', lineHeight: 1.4 }}>
                    * Ensure sheet access is set to <strong>&quot;Anyone with the link can view&quot;</strong>.
                  </span>

                  <button
                    onClick={handleFetchGoogleSheet}
                    disabled={loading || !googleSheetUrl || !isSetupComplete}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '10px 18px',
                      borderRadius: 'var(--radius-md)',
                      fontSize: 13,
                      fontWeight: 700,
                      background:
                        !googleSheetUrl || !isSetupComplete
                          ? 'var(--border-color)'
                          : 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                      color: '#ffffff',
                      cursor: !googleSheetUrl || !isSetupComplete ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {loading ? (
                      <>
                        <RefreshCw size={15} className="animate-spin" />
                        Fetching...
                      </>
                    ) : (
                      <>
                        <Sparkles size={15} />
                        Fetch &amp; Sanitize
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {currentMapping && (() => {
        const wideSummary = (currentMapping as any).__wideSummary as
          | {
              playerColumns: string;
              schoolColumn: string;
              categoryColumn: string;
              fideColumns: string;
              teamCount: number;
            }
          | undefined;

        return (
          <div className="glass-panel" style={{ padding: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
              <HelpCircle size={16} color="var(--accent-gold)" />
              <h4 style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-main)' }}>
                {wideSummary
                  ? `Auto-Detected Wide Team Sheet (${wideSummary.teamCount} Teams Expanded to 1 Row per Player)`
                  : 'Auto-Detected Spreadsheet Field Mapping'}
              </h4>
            </div>
            {wideSummary ? (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: 12,
                  fontSize: 12,
                }}
              >
                <div style={{ background: 'var(--bg-secondary)', padding: '10px 14px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                  <span style={{ color: 'var(--text-dim)', display: 'block' }}>Team / School Column:</span>
                  <span style={{ color: 'var(--accent-emerald-dark)', fontWeight: 700 }}>{wideSummary.schoolColumn}</span>
                </div>
                <div style={{ background: 'var(--bg-secondary)', padding: '10px 14px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                  <span style={{ color: 'var(--text-dim)', display: 'block' }}>Age Group Column:</span>
                  <span style={{ color: 'var(--accent-cyan-dark)', fontWeight: 700 }}>{wideSummary.categoryColumn}</span>
                </div>
                <div style={{ background: 'var(--bg-secondary)', padding: '10px 14px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                  <span style={{ color: 'var(--text-dim)', display: 'block' }}>Player Slots Expanded:</span>
                  <span style={{ color: 'var(--accent-gold-dark)', fontWeight: 700 }}>{wideSummary.playerColumns}</span>
                </div>
                <div style={{ background: 'var(--bg-secondary)', padding: '10px 14px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                  <span style={{ color: 'var(--text-dim)', display: 'block' }}>FIDE ID Columns:</span>
                  <span style={{ color: 'var(--accent-purple)', fontWeight: 700 }}>{wideSummary.fideColumns}</span>
                </div>
              </div>
            ) : (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: 12,
                  fontSize: 12,
                }}
              >
                {currentMapping.lastName || currentMapping.firstName ? (
                  <>
                    <div style={{ background: 'var(--bg-secondary)', padding: '10px 14px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                      <span style={{ color: 'var(--text-dim)', display: 'block' }}>Last Name Header:</span>
                      <span style={{ color: 'var(--accent-gold-dark)', fontWeight: 700 }}>
                        {currentMapping.lastName || '(Auto-split from name)'}
                      </span>
                    </div>
                    <div style={{ background: 'var(--bg-secondary)', padding: '10px 14px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                      <span style={{ color: 'var(--text-dim)', display: 'block' }}>First Name Header:</span>
                      <span style={{ color: 'var(--accent-gold-dark)', fontWeight: 700 }}>
                        {currentMapping.firstName || '(Auto-split from name)'}
                      </span>
                    </div>
                  </>
                ) : (
                  <div style={{ background: 'var(--bg-secondary)', padding: '10px 14px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                    <span style={{ color: 'var(--text-dim)', display: 'block' }}>Full Name Header:</span>
                    <span style={{ color: 'var(--accent-gold-dark)', fontWeight: 700 }}>
                      {currentMapping.fullName || '(Auto: Column 2)'}
                    </span>
                  </div>
                )}
                {tournamentConfig.tournamentType === 'individual' && (
                  <div style={{ background: 'var(--bg-secondary)', padding: '10px 14px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                    <span style={{ color: 'var(--text-dim)', display: 'block' }}>Birthday Header:</span>
                    <span style={{ color: 'var(--accent-cyan-dark)', fontWeight: 700 }}>
                      {currentMapping.birthday || '(Auto detected)'}
                    </span>
                  </div>
                )}
                <div style={{ background: 'var(--bg-secondary)', padding: '10px 14px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                  <span style={{ color: 'var(--text-dim)', display: 'block' }}>School / Club Header:</span>
                  <span style={{ color: 'var(--accent-emerald-dark)', fontWeight: 700 }}>
                    {currentMapping.school || '(Auto detected)'}
                  </span>
                </div>
                {currentMapping.teamName && (
                  <div style={{ background: 'var(--bg-secondary)', padding: '10px 14px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                    <span style={{ color: 'var(--text-dim)', display: 'block' }}>Team Column Header:</span>
                    <span style={{ color: 'var(--accent-emerald-dark)', fontWeight: 700 }}>
                      {currentMapping.teamName}
                    </span>
                  </div>
                )}
                {currentMapping.boardNumber && (
                  <div style={{ background: 'var(--bg-secondary)', padding: '10px 14px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                    <span style={{ color: 'var(--text-dim)', display: 'block' }}>Board No. Header:</span>
                    <span style={{ color: 'var(--accent-cyan-dark)', fontWeight: 700 }}>
                      {currentMapping.boardNumber}
                    </span>
                  </div>
                )}
                {currentMapping.event && (
                  <div style={{ background: 'var(--bg-secondary)', padding: '10px 14px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                    <span style={{ color: 'var(--text-dim)', display: 'block' }}>Playing Event Header:</span>
                    <span style={{ color: 'var(--accent-rose)', fontWeight: 700 }}>{currentMapping.event}</span>
                  </div>
                )}
                <div style={{ background: 'var(--bg-secondary)', padding: '10px 14px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-color)' }}>
                  <span style={{ color: 'var(--text-dim)', display: 'block' }}>FIDE ID Header:</span>
                  <span style={{ color: 'var(--accent-purple)', fontWeight: 700 }}>
                    {currentMapping.fideId || '(Auto detected)'}
                  </span>
                </div>
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
};
