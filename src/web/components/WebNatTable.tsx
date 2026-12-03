import React, { useState, useEffect } from 'react';
import {
  ArrowLeftRight,
  Trash2,
  Plus,
  Search,
  Filter,
  Info,
  Download,
  Check,
  Layers,
  FolderTree,
  Hash,
  RefreshCw,
  AlertTriangle,
  Calendar,
  User,
  Users,
  Sparkles,
} from 'lucide-react';
import type {
  NatRecord,
  TournamentConfig,
  TournamentType,
  AgeGroupPreset,
  CustomAgeCategory,
} from '../../core/types';
import { CustomCategoriesEditor } from '../../shared/components/CustomCategoriesEditor';
import { downloadNatXls } from '../../core/natBuilder';
import {
  recalculateRecordFlags,
  getClubNumberForCategory,
  assignTeamClubNumbers,
  reapplyTournamentConfig,
  sortTeamRecordsByClubAndBoard,
} from '../../core/sanitizer';
import { cleanSchoolName } from '../../core/transliterate';

export interface WebNatTableProps {
  records: NatRecord[];
  onRecordsChange: (updated: NatRecord[]) => void;
  selectedCategory: string;
  onSelectCategory: (cat: string) => void;
  onNotify?: (msg: string) => void;
  tournamentConfig: TournamentConfig;
  customCategories: CustomAgeCategory[];
  onSelectTournamentType: (type: TournamentType) => void;
  onCutoffDateChange: (date: string) => void;
  onAgeGroupPresetChange: (preset: AgeGroupPreset) => void;
  onCustomCategoriesChange: (categories: CustomAgeCategory[]) => void;
  onAutoAssignChange: (autoAssign: boolean) => void;
}

export const WebNatTable: React.FC<WebNatTableProps> = ({
  records,
  onRecordsChange,
  selectedCategory,
  onSelectCategory,
  onNotify,
  tournamentConfig,
  customCategories,
  onSelectTournamentType,
  onCutoffDateChange,
  onAgeGroupPresetChange,
  onCustomCategoriesChange,
}) => {
  const isTeam = tournamentConfig.tournamentType === 'team';
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const [groupByClub, setGroupByClub] = useState<boolean>(isTeam);
  const [filterMismatches, setFilterMismatches] = useState(false);
  const [customEditorOpen, setCustomEditorOpen] = useState<boolean>(
    tournamentConfig.ageGroupPreset === 'custom' && customCategories.length === 0
  );

  // Auto-enable Team grouping when switching to Team Event mode
  useEffect(() => {
    if (isTeam) {
      setGroupByClub(true);
    }
  }, [isTeam]);

  useEffect(() => {
    if (tournamentConfig.ageGroupPreset === 'custom' && customCategories.length === 0) {
      setCustomEditorOpen(true);
    } else if (tournamentConfig.ageGroupPreset !== 'custom') {
      setCustomEditorOpen(false);
    }
  }, [tournamentConfig.ageGroupPreset, customCategories.length]);

  // Extract unique categories/divisions
  const categories = Array.from(new Set(records.map(r => r.Category).filter(Boolean)));

  // Helper to check if a record has an age discrepancy
  const isRecordMismatch = (r: NatRecord) =>
    r.flags.some(
      f =>
        f.includes('Age Mismatch') ||
        f.includes('Over-age') ||
        f.includes('Under-age') ||
        f.includes('Gender Mismatch')
    ) ||
    (!isTeam && Boolean(r.dobClubnumber) && r.dobClubnumber !== r.Clubnumber);

  const mismatchRecords = records.filter(isRecordMismatch);

  // Filter records
  const filtered = records.filter(r => {
    if (filterMismatches && !isRecordMismatch(r)) return false;
    const matchesCategory = selectedCategory === 'all' || r.Category === selectedCategory;
    const query = searchQuery.toLowerCase().trim();
    if (!query) return matchesCategory;

    const matchesQuery =
      r.LastName.toLowerCase().includes(query) ||
      r.FirstName.toLowerCase().includes(query) ||
      r.ClubName.toLowerCase().includes(query) ||
      (r.Clubnumber || '').includes(query) ||
      r.Fide_No.includes(query) ||
      r.ID_No.includes(query) ||
      r.Birthday.includes(query) ||
      r.rawName.toLowerCase().includes(query);

    return matchesCategory && matchesQuery;
  });

  // Display records with optional Club Number grouping and sorting
  // IMPORTANT: In Team Event mode, preserve Board order (boardNumber -> original row order) inside each team!
  const originalIndexMap = new Map<string, number>();
  records.forEach((r, idx) => originalIndexMap.set(r.id, idx));

  const displayRecords = [...filtered];
  if (groupByClub) {
    displayRecords.sort((a, b) => {
      const numA = parseInt(a.Clubnumber || '999999', 10);
      const numB = parseInt(b.Clubnumber || '999999', 10);
      if (!isNaN(numA) && !isNaN(numB) && numA !== numB) {
        return numA - numB;
      }
      if (a.Clubnumber !== b.Clubnumber) {
        return (a.Clubnumber || '').localeCompare(b.Clubnumber || '');
      }
      if (isTeam) {
        const boardA = a.boardNumber ?? 999;
        const boardB = b.boardNumber ?? 999;
        if (boardA !== boardB) return boardA - boardB;
        return (originalIndexMap.get(a.id) ?? 0) - (originalIndexMap.get(b.id) ?? 0);
      }
      return a.LastName.localeCompare(b.LastName);
    });
  }

  // Handle cell edit
  const handleCellChange = (id: string, field: keyof NatRecord, value: string) => {
    let updated = records.map(r => {
      if (r.id === id) {
        const modified: NatRecord = { ...r, [field]: value };
        if (!isTeam) {
          if (field === 'Category') {
            const autoClub = getClubNumberForCategory(value, modified.Sex);
            if (autoClub) modified.Clubnumber = autoClub;
          } else if (field === 'Sex' && modified.Category) {
            const autoClub = getClubNumberForCategory(modified.Category, value);
            if (autoClub) modified.Clubnumber = autoClub;
          }
        }
        modified.flags = recalculateRecordFlags(
          modified,
          tournamentConfig.cutoffDate,
          categories,
          tournamentConfig
        );
        // If autoAssignFromCutoff is active and Birthday or Sex was edited, update Category & Individual Clubnumber
        if (
          tournamentConfig.autoAssignFromCutoff &&
          (field === 'Birthday' || field === 'Sex') &&
          modified.dobCategory
        ) {
          modified.Category = modified.dobCategory;
          if (!isTeam && modified.dobClubnumber) {
            modified.Clubnumber = modified.dobClubnumber;
          }
          modified.flags = recalculateRecordFlags(
            modified,
            tournamentConfig.cutoffDate,
            categories,
            tournamentConfig
          );
        }
        return modified;
      }
      return r;
    });

    if (isTeam && (field === 'ClubName' || field === 'Category' || field === 'Sex' || field === 'Birthday')) {
      updated = assignTeamClubNumbers(updated, true);
    }
    onRecordsChange(updated);
  };

  // Apply DOB-derived Category & Club Number for an individual player
  const handleApplyDobCategory = (id: string) => {
    const target = records.find(r => r.id === id);
    if (!target || (!target.dobCategory && !target.dobClubnumber)) return;
    let updated = records.map(r => {
      if (r.id === id) {
        const modified: NatRecord = {
          ...r,
          Category: r.dobCategory || r.Category,
          Clubnumber: isTeam ? r.Clubnumber : (r.dobClubnumber || r.Clubnumber),
        };
        modified.flags = recalculateRecordFlags(
          modified,
          tournamentConfig.cutoffDate,
          categories,
          tournamentConfig
        );
        return modified;
      }
      return r;
    });
    if (isTeam) {
      updated = assignTeamClubNumbers(updated, true);
    }
    const updatedTarget = updated.find(r => r.id === id);
    onRecordsChange(updated);
    onNotify?.(
      `Updated player to Cutoff group "${updatedTarget?.Category}" (Club #${updatedTarget?.Clubnumber})!`
    );
  };

  // Batch calculate Age = Cutoff Date - Birthday and assign Age Groups & Club Numbers for all players
  const handleAssignAllFromCutoff = () => {
    if (records.length === 0) return;
    let updated = reapplyTournamentConfig(records, tournamentConfig, {
      forceAssignCategoriesFromCutoff: true,
    });
    if (isTeam) {
      updated = sortTeamRecordsByClubAndBoard(updated);
    }
    onRecordsChange(updated);
    onNotify?.(
      `Calculated Age (Cutoff ${tournamentConfig.cutoffDate}) and assigned Club Numbers for all ${updated.length} players!`
    );
  };

  // Auto-sync Club Numbers based on current Categories (or Team groupings)
  const handleSyncClubNumbers = () => {
    if (isTeam) {
      const updated = sortTeamRecordsByClubAndBoard(assignTeamClubNumbers(records, true));
      onRecordsChange(updated);
      const teamCount = new Set(updated.map(r => r.Clubnumber).filter(Boolean)).size;
      onNotify?.(`Assigned unique 4-digit Club Numbers across ${teamCount} teams!`);
      return;
    }

    let synced = 0;
    const updated = records.map(r => {
      const calc = getClubNumberForCategory(r.Category, r.Sex);
      if (calc && calc !== r.Clubnumber) {
        synced++;
        const mod = { ...r, Clubnumber: calc };
        mod.flags = recalculateRecordFlags(mod, tournamentConfig.cutoffDate, categories, tournamentConfig);
        return mod;
      }
      return r;
    });
    onRecordsChange(updated);
    onNotify?.(`Updated Club Numbers for ${synced > 0 ? synced : 'all'} players according to Age Categories!`);
  };

  // Renumber players sequentially 1..N in current display order
  const handleRenumberIds = () => {
    const idMap = new Map<string, string>();
    displayRecords.forEach((r, idx) => {
      idMap.set(r.id, String(idx + 1));
    });
    const updated = records.map(r => ({
      ...r,
      ID_No: idMap.get(r.id) || r.ID_No,
    }));
    onRecordsChange(updated);
    onNotify?.(`Renumbered ${displayRecords.length} players sequentially (1 to ${displayRecords.length})!`);
  };

  // Swap Last Name and First Name for single row
  const handleSwapNames = (id: string) => {
    const updated = records.map(r => {
      if (r.id === id) {
        const swapped = {
          ...r,
          LastName: r.FirstName,
          FirstName: r.LastName,
        };
        swapped.flags = recalculateRecordFlags(swapped, tournamentConfig.cutoffDate, categories, tournamentConfig);
        return swapped;
      }
      return r;
    });
    onRecordsChange(updated);
  };

  // Batch swap names for all currently filtered records
  const handleBatchSwapFiltered = () => {
    if (filtered.length === 0) return;
    const confirmSwap = window.confirm(
      `Invert Last Name <-> First Name for all ${filtered.length} players currently shown?`
    );
    if (!confirmSwap) return;

    const filteredIds = new Set(filtered.map(r => r.id));
    const updated = records.map(r => {
      if (filteredIds.has(r.id)) {
        const swapped = {
          ...r,
          LastName: r.FirstName,
          FirstName: r.LastName,
        };
        swapped.flags = recalculateRecordFlags(swapped, tournamentConfig.cutoffDate, categories, tournamentConfig);
        return swapped;
      }
      return r;
    });
    onRecordsChange(updated);
  };

  // Delete row
  const handleDeleteRow = (id: string) => {
    let updated = records
      .filter(r => r.id !== id)
      .map((r, idx) => ({ ...r, ID_No: String(idx + 1) }));
    if (isTeam) {
      updated = assignTeamClubNumbers(updated, true);
    }
    onRecordsChange(updated);
  };

  // Add new player row
  const handleAddPlayer = () => {
    const defaultCat =
      selectedCategory !== 'all'
        ? selectedCategory
        : tournamentConfig.ageGroupPreset === 'odd'
        ? 'Under 09 Boys'
        : 'Under 08 Boys';
    const clubNum = isTeam ? '' : getClubNumberForCategory(defaultCat, '');
    const newRecord: NatRecord = {
      id: `player_${Date.now()}`,
      ID_No: String(records.length + 1),
      LastName: 'New',
      FirstName: 'Player',
      Sex: '',
      Fed: 'SRI',
      Clubnumber: clubNum,
      ClubName: isTeam ? 'New School Team' : '',
      Birthday: '20180101',
      Rtg_Nat: '',
      Fide_No: '',
      Rtg_Int: '',
      Title: '',
      K: '',
      Category: defaultCat,
      rawName: 'Manual Entry',
      rawSchool: '',
      flags: [],
    };
    newRecord.flags = recalculateRecordFlags(
      newRecord,
      tournamentConfig.cutoffDate,
      categories,
      tournamentConfig
    );
    let nextRecords = [...records, newRecord];
    if (isTeam) {
      nextRecords = assignTeamClubNumbers(nextRecords, true);
    }
    onRecordsChange(nextRecords);
  };

  // Download division specific file
  const handleDownloadDivision = () => {
    if (filtered.length === 0) return;
    try {
      const filename = `Nat_File_${selectedCategory.replace(/[^a-zA-Z0-9]/g, '_')}.xls`;
      downloadNatXls(displayRecords, filename);
      onNotify?.(`Exported division "${selectedCategory}" (${displayRecords.length} players) to ${filename}!`);
    } catch (err: any) {
      console.error('Export division error:', err);
      alert(`Export failed: ${err.message || 'Unknown error'}`);
    }
  };

  // Download all records as master NAT file
  const handleDownloadAllXls = () => {
    if (records.length === 0) return;
    try {
      downloadNatXls(records, 'Nat_File_Master.xls');
      onNotify?.(`Downloaded Master NAT file (${records.length} players) ready for Swiss-Manager!`);
    } catch (err: any) {
      console.error('Download master error:', err);
      alert(`Download failed: ${err.message || 'Unknown error'}`);
    }
  };

  return (
    <div style={{ maxWidth: 1400, margin: '0 auto', padding: '20px 24px', width: '100%' }}>
      {/* Live Tournament Mode & Cutoff Date Control Bar */}
      <div
        className="glass-panel"
        style={{
          padding: '10px 16px',
          marginBottom: 14,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          border: '1px solid var(--border-color)',
        }}
      >
        {/* Left: Tournament Type Switcher + Cutoff Date */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          {/* Individual vs Team toggle */}
          <div
            style={{
              display: 'inline-flex',
              padding: 3,
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-color)',
            }}
          >
            <button
              type="button"
              onClick={() => onSelectTournamentType('individual')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '5px 11px',
                fontSize: 12,
                fontWeight: 700,
                borderRadius: 7,
                background: !isTeam ? 'var(--accent-gold)' : 'transparent',
                color: !isTeam ? '#ffffff' : 'var(--text-muted)',
                cursor: 'pointer',
              }}
              title="Individual Event: Club# represents Age Category + Gender"
            >
              <User size={13} />
              Individual
            </button>
            <button
              type="button"
              onClick={() => onSelectTournamentType('team')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '5px 11px',
                fontSize: 12,
                fontWeight: 700,
                borderRadius: 7,
                background: isTeam ? 'var(--accent-emerald)' : 'transparent',
                color: isTeam ? '#ffffff' : 'var(--text-muted)',
                cursor: 'pointer',
              }}
              title="Team Event: Unique 4-digit Club# per School/Team in Board order"
            >
              <Users size={13} />
              Team Event
            </button>
          </div>

          {/* Cutoff Date & Age Bracket Controls — Shown ONLY in Individual Event */}
          {!isTeam && (
            <>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '5px 10px',
                  fontSize: 12,
                  fontWeight: 600,
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--accent-cyan-border)',
                  color: 'var(--text-muted)',
                }}
                title="Age = Cutoff Date - Player's Birthday"
              >
                <Calendar size={13} color="var(--accent-cyan)" />
                <span>Cutoff Date:</span>
                <input
                  type="date"
                  value={tournamentConfig.cutoffDate}
                  onChange={e => {
                    if (e.target.value) onCutoffDateChange(e.target.value);
                  }}
                  style={{
                    fontSize: 12,
                    fontWeight: 700,
                    color: 'var(--text-main)',
                    background: 'transparent',
                    border: 'none',
                    outline: 'none',
                    fontFamily: 'var(--font-mono)',
                  }}
                />
              </div>

              <select
                value={tournamentConfig.ageGroupPreset}
                onChange={e => onAgeGroupPresetChange(e.target.value as AgeGroupPreset)}
                style={{
                  padding: '6px 10px',
                  fontSize: 12,
                  fontWeight: 700,
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-secondary)',
                  border: '1px solid var(--border-color)',
                  color: 'var(--text-main)',
                }}
                title="Age group bracket convention"
              >
                <option value="even">Even Groups (U06–U20)</option>
                <option value="odd">Odd Groups / Schools (U07–U19)</option>
                <option value="auto">Auto-Detect Brackets</option>
                <option value="custom">Custom Categories ({customCategories.length})</option>
              </select>

              {tournamentConfig.ageGroupPreset === 'custom' && (
                <button
                  type="button"
                  onClick={() => setCustomEditorOpen(!customEditorOpen)}
                  style={{
                    padding: '6px 10px',
                    fontSize: 12,
                    fontWeight: 700,
                    borderRadius: 'var(--radius-md)',
                    background: customEditorOpen ? 'var(--accent-gold)' : 'var(--accent-gold-light)',
                    color: customEditorOpen ? '#ffffff' : 'var(--accent-gold-dark)',
                    border: '1px solid var(--accent-gold-border)',
                    cursor: 'pointer',
                  }}
                >
                  {customEditorOpen ? 'Hide Categories' : `Edit Categories (${customCategories.length})`}
                </button>
              )}
            </>
          )}
          {isTeam && (
            <span style={{ fontSize: 12, color: 'var(--accent-emerald-dark)', fontWeight: 700 }}>
              1 Row per Player • {new Set(records.map(r => r.Clubnumber).filter(Boolean)).size} Teams • Age Group Prefix + Team Seq Club#
            </span>
          )}
        </div>

        {/* Right: 1-Click Calculate & Assign Age + Club# from Cutoff Date (Individual only) */}
        {!isTeam && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11, color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}>
              Age = Cutoff &minus; DOB
            </span>
            <button
              type="button"
              onClick={handleAssignAllFromCutoff}
              disabled={records.length === 0}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '6px 12px',
                fontSize: 12,
                fontWeight: 700,
                borderRadius: 'var(--radius-md)',
                background: 'var(--accent-cyan-light)',
                color: 'var(--accent-cyan-dark)',
                border: '1px solid var(--accent-cyan-border)',
                cursor: records.length === 0 ? 'not-allowed' : 'pointer',
              }}
              title="Recalculate every player's Age Group and Club# directly from Cutoff Date - Birthday"
            >
              <Sparkles size={13} />
              Assign Age &amp; Club# from Cutoff
            </button>
          </div>
        )}
      </div>

      {/* Inline Custom Age Categories Editor when Custom preset is active */}
      {!isTeam && tournamentConfig.ageGroupPreset === 'custom' && customEditorOpen && (
        <div style={{ marginBottom: 14 }}>
          <CustomCategoriesEditor
            categories={customCategories}
            onChange={onCustomCategoriesChange}
          />
        </div>
      )}

      {/* Category Filter Chips & Search Bar */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 16,
          marginBottom: 16,
        }}
      >
        {/* Category Chips */}
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          <span
            style={{
              fontSize: 12,
              color: 'var(--text-muted)',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              marginRight: 4,
              fontWeight: 600,
            }}
          >
            <Filter size={13} color="var(--accent-gold)" />
            Divisions:
          </span>
          <button
            onClick={() => onSelectCategory('all')}
            style={{
              padding: '5px 12px',
              fontSize: 12,
              fontWeight: 600,
              borderRadius: 'var(--radius-full)',
              background: selectedCategory === 'all' ? 'var(--accent-gold)' : 'var(--bg-secondary)',
              color: selectedCategory === 'all' ? '#ffffff' : 'var(--text-main)',
              border: '1px solid ' + (selectedCategory === 'all' ? 'var(--accent-gold)' : 'var(--border-color)'),
              boxShadow: selectedCategory === 'all' ? '0 1px 3px rgba(217, 119, 6, 0.25)' : 'none',
            }}
          >
            All Players ({records.length})
          </button>
          {categories.map(cat => {
            const catRecords = records.filter(r => r.Category === cat);
            const count = catRecords.length;
            const isSelected = selectedCategory === cat;
            const badgeText = isTeam
              ? `${new Set(catRecords.map(r => r.Clubnumber).filter(Boolean)).size}T`
              : `#${catRecords.find(r => r.Clubnumber)?.Clubnumber || getClubNumberForCategory(cat)}`;
            return (
              <button
                key={cat}
                onClick={() => onSelectCategory(cat)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '5px 12px',
                  fontSize: 12,
                  fontWeight: 600,
                  borderRadius: 'var(--radius-full)',
                  background: isSelected ? 'var(--accent-gold)' : 'var(--bg-secondary)',
                  color: isSelected ? '#ffffff' : 'var(--text-main)',
                  border: '1px solid ' + (isSelected ? 'var(--accent-gold)' : 'var(--border-color)'),
                  boxShadow: isSelected ? '0 1px 3px rgba(217, 119, 6, 0.25)' : 'none',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                }}
              >
                <span>{cat}</span>
                {badgeText && badgeText !== '#' && (
                  <span
                    style={{
                      fontSize: 10,
                      fontWeight: 800,
                      padding: '1px 5px',
                      borderRadius: 4,
                      background: isSelected ? 'rgba(255, 255, 255, 0.28)' : '#fef3c7',
                      color: isSelected ? '#ffffff' : '#92400e',
                      border: isSelected ? '1px solid rgba(255, 255, 255, 0.4)' : '1px solid #fde68a',
                    }}
                    title={isTeam ? `Teams in ${cat}` : `Club Number for ${cat}`}
                  >
                    {badgeText}
                  </span>
                )}
                <span style={{ fontSize: 11, opacity: isSelected ? 0.95 : 0.65 }}>({count})</span>
              </button>
            );
          })}
          {/* Age Mismatches Quick Filter Chip */}
          {mismatchRecords.length > 0 && (
            <button
              onClick={() => setFilterMismatches(!filterMismatches)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                padding: '5px 12px',
                fontSize: 12,
                fontWeight: 700,
                borderRadius: 'var(--radius-full)',
                background: filterMismatches ? '#e11d48' : '#fff1f2',
                color: filterMismatches ? '#ffffff' : '#be123c',
                border: '1px solid ' + (filterMismatches ? '#be123c' : '#fecdd3'),
                boxShadow: filterMismatches ? '0 1px 4px rgba(225, 29, 72, 0.35)' : 'none',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
              title="Filter to only show players whose birthday does not match their registered age category on the Cutoff Date"
            >
              <AlertTriangle size={13} />
              <span>Age Mismatches</span>
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 800,
                  padding: '1px 5px',
                  borderRadius: 4,
                  background: filterMismatches ? 'rgba(255, 255, 255, 0.28)' : '#fee2e2',
                  color: filterMismatches ? '#ffffff' : '#991b1b',
                  border: filterMismatches ? '1px solid rgba(255, 255, 255, 0.4)' : '1px solid #fecdd3',
                }}
              >
                {mismatchRecords.length}
              </span>
            </button>
          )}
        </div>

        {/* Search Input & Action Buttons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div
            style={{
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <Search size={15} color="var(--text-dim)" style={{ position: 'absolute', left: 10 }} />
            <input
              type="text"
              placeholder="Search player, team/school, Club#, FIDE..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-color)',
                borderRadius: 'var(--radius-md)',
                padding: '7px 12px 7px 32px',
                color: 'var(--text-main)',
                width: 245,
                boxShadow: 'var(--shadow-xs)',
              }}
            />
          </div>

          {/* Group by Club / Team Number */}
          <button
            onClick={() => setGroupByClub(!groupByClub)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '7px 12px',
              fontSize: 12,
              fontWeight: 700,
              borderRadius: 'var(--radius-md)',
              background: groupByClub ? 'linear-gradient(135deg, #d97706 0%, #b45309 100%)' : 'var(--bg-secondary)',
              color: groupByClub ? '#ffffff' : 'var(--text-main)',
              border: '1px solid ' + (groupByClub ? '#b45309' : 'var(--border-color)'),
              boxShadow: groupByClub ? '0 2px 6px rgba(217, 119, 6, 0.3)' : 'none',
              cursor: 'pointer',
            }}
            title={
              isTeam
                ? 'Group teammates by Team Club# in Board order'
                : 'Group and sort players by Club Number according to Age Categories'
            }
          >
            <FolderTree size={14} />
            {groupByClub ? (isTeam ? 'Grouped by Team #' : 'Grouped by Club #') : (isTeam ? 'Group by Team #' : 'Group by Club #')}
          </button>

          {/* Renumber IDs in current group order */}
          {groupByClub && displayRecords.length > 0 && (
            <button
              onClick={handleRenumberIds}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                padding: '7px 11px',
                fontSize: 12,
                fontWeight: 600,
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-main)',
                border: '1px solid var(--border-color)',
                cursor: 'pointer',
              }}
              title="Renumber player ID_No (1 to N) sequentially based on current display order"
            >
              <Hash size={13} color="var(--accent-gold)" />
              Renumber IDs
            </button>
          )}

          {/* Sync Club # Button */}
          {records.length > 0 && (
            <button
              onClick={handleSyncClubNumbers}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                padding: '7px 11px',
                fontSize: 12,
                fontWeight: 600,
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-muted)',
                border: '1px solid var(--border-color)',
                cursor: 'pointer',
              }}
              title={
                isTeam
                  ? 'Reassign unique 4-digit Team Club Numbers across all teams'
                  : 'Ensure all players have the correct Club Number for their Age Category'
              }
            >
              <RefreshCw size={13} />
              Sync Club #
            </button>
          )}

          {/* Batch Invert / Swap Names for Filtered */}
          {filtered.length > 0 && (
            <button
              onClick={handleBatchSwapFiltered}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '7px 12px',
                fontSize: 12,
                fontWeight: 600,
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-muted)',
                border: '1px solid var(--border-color)',
              }}
              title="Invert Last Name <-> First Name for all shown players"
            >
              <Layers size={14} />
              Swap Names ({filtered.length})
            </button>
          )}

          {/* Division Export */}
          {selectedCategory !== 'all' && (
            <button
              onClick={handleDownloadDivision}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '7px 12px',
                fontSize: 12,
                fontWeight: 600,
                borderRadius: 'var(--radius-md)',
                background: 'var(--accent-emerald-light)',
                color: 'var(--accent-emerald-dark)',
                border: '1px solid var(--accent-emerald-border)',
                cursor: 'pointer',
              }}
              title={`Download only ${selectedCategory} players as .xls`}
            >
              <Download size={14} />
              Export {selectedCategory} ({filtered.length} .xls)
            </button>
          )}

          {/* Master Download All Players */}
          <button
            onClick={handleDownloadAllXls}
            disabled={records.length === 0}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '7px 14px',
              fontSize: 12,
              fontWeight: 700,
              borderRadius: 'var(--radius-md)',
              background: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)',
              color: '#ffffff',
              boxShadow: '0 2px 6px rgba(217, 119, 6, 0.25)',
              cursor: 'pointer',
            }}
            title="Download Master Swiss-Manager NAT file (.xls) with all players"
          >
            <Download size={14} strokeWidth={2.4} />
            Download Master .xls ({records.length})
          </button>

          {/* Add Player Row */}
          <button
            onClick={handleAddPlayer}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              padding: '7px 12px',
              fontSize: 12,
              fontWeight: 600,
              borderRadius: 'var(--radius-md)',
              background: 'var(--accent-gold-light)',
              color: 'var(--accent-gold-dark)',
              border: '1px solid var(--accent-gold-border)',
            }}
          >
            <Plus size={14} />
            Add Row
          </button>
        </div>
      </div>

      {/* Swiss-Manager Review Table (Exports exact 13 NAT columns to Sheet 1) */}
      <div className="nat-table-container">
        <table className="nat-table">
          <thead>
            <tr>
              <th style={{ width: 45, textAlign: 'center' }}>#</th>
              <th style={{ width: 60 }}>ID_No</th>
              <th style={{ minWidth: 165 }}>Last Name</th>
              <th style={{ width: 40, textAlign: 'center' }}>⇄</th>
              <th style={{ minWidth: 195 }}>First Name</th>
              <th style={{ width: 45, textAlign: 'center' }}>Sex</th>
              <th style={{ width: 50, textAlign: 'center' }}>Fed</th>
              <th
                style={{ width: 68, textAlign: 'center', background: '#fef3c7', color: '#92400e' }}
                title={
                  isTeam
                    ? 'Unique 4-digit Team Club Number (Col 6 in Swiss-Manager)'
                    : 'Division Club Number according to Age Category (Col 6 in Swiss-Manager)'
                }
              >
                Club#
              </th>
              <th style={{ minWidth: 215 }}>{isTeam ? 'ClubName (Team)' : 'ClubName'}</th>
              <th style={{ width: 95 }}>Birthday</th>
              {!isTeam && (
                <th
                  style={{ width: 78, textAlign: 'center', background: '#f0f9ff', color: '#0369a1' }}
                  title={`Calculated Age = Cutoff (${tournamentConfig.cutoffDate}) − Birthday (for review; not an extra column in .xls)`}
                >
                  Age
                </th>
              )}
              <th style={{ width: 68 }}>Rtg_Nat</th>
              <th style={{ width: 92 }}>Fide_No</th>
              <th style={{ width: 72 }}>Rtg_Int</th>
              <th style={{ width: 52 }}>Title</th>
              <th style={{ width: 42 }}>K</th>
              <th style={{ width: 140 }}>Sanitization Status</th>
              <th style={{ width: 45, textAlign: 'center' }}>Raw</th>
              <th style={{ width: 45, textAlign: 'center' }}>Del</th>
            </tr>
          </thead>
          <tbody>
            {displayRecords.length === 0 ? (
              <tr>
                <td colSpan={isTeam ? 18 : 19} style={{ textAlign: 'center', padding: '36px 0', color: 'var(--text-dim)' }}>
                  No players found matching your search criteria. Clear your search or upload a registration file.
                </td>
              </tr>
            ) : (
              displayRecords.map((r, index) => {
                const isExpanded = expandedRowId === r.id;
                const prevRecord = index > 0 ? displayRecords[index - 1] : null;
                const isNewGroup = !prevRecord || (prevRecord.Clubnumber || '') !== (r.Clubnumber || '');
                const groupCount = groupByClub
                  ? displayRecords.filter(item => (item.Clubnumber || '') === (r.Clubnumber || '')).length
                  : 0;

                const hasAgeMismatch = isRecordMismatch(r);
                const isOverAge = Boolean(r.isOverAge);
                const hasError =
                  r.flags.some(
                    f =>
                      f.includes('NIC') ||
                      f.includes('Invalid') ||
                      f.includes('Wrong') ||
                      f.includes('Rejected') ||
                      f.includes('Missing Team')
                  ) || isOverAge;
                const hasWarning = !hasError && (hasAgeMismatch || r.flags.some(f => f.includes('Typo')));
                const rowClass = hasError
                  ? 'has-flag has-flag-error'
                  : hasWarning
                  ? 'has-flag has-flag-warning'
                  : r.flags.length > 0
                  ? 'has-flag'
                  : '';

                const isBirthdayError = r.flags.some(f => f.includes('Invalid Birthday'));
                const isFideError = r.flags.some(f => f.includes('NIC') || f.includes('Invalid FIDE'));
                const isRatingError = r.flags.some(f => f.includes('Invalid Rating'));

                return (
                  <React.Fragment key={r.id}>
                    {groupByClub && isNewGroup && (
                      <tr key={`group-hdr-${r.Clubnumber || 'unknown'}-${index}`}>
                        <td
                          colSpan={isTeam ? 18 : 19}
                          style={{
                            padding: '9px 16px',
                            background: isTeam
                              ? 'linear-gradient(90deg, #ecfdf5 0%, #f0fdf4 50%, #ffffff 100%)'
                              : 'linear-gradient(90deg, #fef3c7 0%, #fffbeb 50%, #ffffff 100%)',
                            borderTop: `2px solid ${isTeam ? 'var(--accent-emerald)' : 'var(--accent-gold)'}`,
                            borderBottom: `1px solid ${isTeam ? '#a7f3d0' : '#fde68a'}`,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                              <span
                                style={{
                                  background: isTeam
                                    ? 'linear-gradient(135deg, #059669 0%, #047857 100%)'
                                    : 'linear-gradient(135deg, #d97706 0%, #b45309 100%)',
                                  color: '#ffffff',
                                  fontWeight: 800,
                                  fontSize: 12,
                                  padding: '2px 8px',
                                  borderRadius: 4,
                                  letterSpacing: '0.04em',
                                }}
                              >
                                {isTeam ? `TEAM #${r.Clubnumber || '—'}` : `CLUB #${r.Clubnumber || '—'}`}
                              </span>
                              <span style={{ fontWeight: 700, fontSize: 13, color: 'var(--text-main)' }}>
                                {isTeam
                                  ? `${r.ClubName || 'Unnamed Team'} • ${r.Category || 'Division'}`
                                  : r.Category || 'Age Category'}
                              </span>
                              <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>
                                ({groupCount} {groupCount === 1 ? 'player' : 'players'})
                              </span>
                            </div>
                            <span style={{ fontSize: 11, color: isTeam ? '#065f46' : '#92400e', fontWeight: 600 }}>
                              {isTeam
                                ? `Swiss-Manager Team Club #${r.Clubnumber || '—'} (Board order preserved)`
                                : `All players in ${r.Category || 'this group'} share Club #${r.Clubnumber || '—'}`}
                            </span>
                          </div>
                        </td>
                      </tr>
                    )}
                    <tr className={rowClass}>
                      {/* Col 0: Index Number with error badge indicator */}
                      <td
                        style={{
                          textAlign: 'center',
                          color: hasError ? '#e11d48' : hasWarning ? '#b45309' : 'var(--text-dim)',
                          fontSize: 11,
                          fontWeight: 700,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                          {hasError && (
                            <span
                              style={{
                                width: 7,
                                height: 7,
                                borderRadius: '50%',
                                background: '#e11d48',
                                display: 'inline-block',
                                boxShadow: '0 0 0 2px rgba(225, 29, 72, 0.25)',
                                flexShrink: 0,
                              }}
                              title="Row contains over-age or invalid data (highlighted in red)"
                            />
                          )}
                          {!hasError && hasWarning && (
                            <span
                              style={{
                                width: 7,
                                height: 7,
                                borderRadius: '50%',
                                background: '#f59e0b',
                                display: 'inline-block',
                                boxShadow: '0 0 0 2px rgba(245, 158, 11, 0.25)',
                                flexShrink: 0,
                              }}
                              title="Row has age category mismatch or typo warning (highlighted in amber)"
                            />
                          )}
                          {index + 1}
                        </div>
                      </td>

                      {/* Col 1: ID_No */}
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <input
                            type="text"
                            className="cell-input font-mono"
                            value={r.ID_No}
                            onChange={e => handleCellChange(r.id, 'ID_No', e.target.value)}
                            style={{ width: 46, textAlign: 'center', fontWeight: 600 }}
                          />
                          {isTeam && r.boardLabel && (
                            <span
                              style={{
                                fontSize: 9.5,
                                fontWeight: 800,
                                padding: '1px 4px',
                                borderRadius: 3,
                                background: 'var(--accent-emerald-light)',
                                color: 'var(--accent-emerald-dark)',
                                border: '1px solid var(--accent-emerald-border)',
                                whiteSpace: 'nowrap',
                              }}
                              title={r.boardLabel}
                            >
                              {r.boardLabel.replace('Board ', 'B').replace('Player ', 'P').replace('Reserve ', 'R').replace('Reserve', 'Res')}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Col 2: Last Name */}
                      <td>
                        <input
                          type="text"
                          className="cell-input"
                          value={r.LastName}
                          onChange={e => handleCellChange(r.id, 'LastName', e.target.value)}
                          style={{ fontWeight: 700, color: 'var(--text-main)', width: '100%' }}
                        />
                      </td>

                      {/* Swap Button */}
                      <td style={{ textAlign: 'center' }}>
                        <button
                          onClick={() => handleSwapNames(r.id)}
                          style={{
                            background: 'var(--bg-secondary)',
                            border: '1px solid var(--border-color)',
                            padding: '4px 6px',
                            borderRadius: 'var(--radius-xs)',
                            color: 'var(--text-muted)',
                          }}
                          title="1-Tap Swap: Invert Last Name <-> First Name"
                        >
                          <ArrowLeftRight size={13} />
                        </button>
                      </td>

                      {/* Col 3: First Name */}
                      <td>
                        <input
                          type="text"
                          className="cell-input"
                          value={r.FirstName}
                          onChange={e => handleCellChange(r.id, 'FirstName', e.target.value)}
                          style={{ color: 'var(--text-main)', width: '100%' }}
                        />
                      </td>

                      {/* Col 4: Sex */}
                      <td>
                        <input
                          type="text"
                          className="cell-input font-mono"
                          value={r.Sex}
                          onChange={e => handleCellChange(r.id, 'Sex', e.target.value.toLowerCase())}
                          style={{
                            width: 32,
                            textAlign: 'center',
                            fontWeight: 700,
                            color: r.Sex === 'f' ? 'var(--accent-rose-dark)' : 'var(--text-main)',
                          }}
                          placeholder=""
                        />
                      </td>

                      {/* Col 5: Fed */}
                      <td>
                        <input
                          type="text"
                          className="cell-input font-mono"
                          value={r.Fed}
                          onChange={e => handleCellChange(r.id, 'Fed', e.target.value.toUpperCase())}
                          style={{ width: 40, textAlign: 'center', fontWeight: 600 }}
                        />
                      </td>

                      {/* Col 6: Clubnumber */}
                      <td style={{ textAlign: 'center' }}>
                        <div style={{ position: 'relative', display: 'inline-flex', flexDirection: 'column', alignItems: 'center' }}>
                          <input
                            type="text"
                            className="cell-input font-mono"
                            value={r.Clubnumber}
                            onChange={e => handleCellChange(r.id, 'Clubnumber', e.target.value)}
                            style={{
                              width: 56,
                              textAlign: 'center',
                              fontWeight: 700,
                              color: hasAgeMismatch
                                ? isOverAge
                                  ? '#b91c1c'
                                  : '#b45309'
                                : isTeam
                                ? 'var(--accent-emerald-dark)'
                                : 'var(--accent-gold-dark)',
                              background: hasAgeMismatch
                                ? isOverAge
                                  ? '#fee2e2'
                                  : '#fef3c7'
                                : isTeam
                                ? '#ecfdf5'
                                : '#fffbeb',
                              border: hasAgeMismatch
                                ? isOverAge
                                  ? '1.5px solid #f87171'
                                  : '1.5px solid #f59e0b'
                                : '1px solid var(--border-color)',
                              borderRadius: 'var(--radius-xs)',
                            }}
                            placeholder="—"
                            title={
                              hasAgeMismatch
                                ? r.ageMismatchReason || `Cutoff age suggests ${r.dobCategory}`
                                : `Club Number: ${r.Clubnumber || 'Not assigned'} (${r.Category || 'Division'})`
                            }
                          />
                          {!isTeam && hasAgeMismatch && r.dobClubnumber && (
                            <span
                              style={{
                                fontSize: 9,
                                fontWeight: 800,
                                color: isOverAge ? '#b91c1c' : '#b45309',
                                lineHeight: 1,
                                marginTop: 2,
                                whiteSpace: 'nowrap',
                              }}
                              title={`Cutoff age corresponds to Club #${r.dobClubnumber} (${r.dobCategory})`}
                            >
                              DOB: #{r.dobClubnumber}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Col 7: ClubName */}
                      <td>
                        <input
                          type="text"
                          className="cell-input"
                          value={r.ClubName}
                          onChange={e => handleCellChange(r.id, 'ClubName', e.target.value)}
                          onBlur={e => handleCellChange(r.id, 'ClubName', cleanSchoolName(e.target.value))}
                          style={{ color: 'var(--text-main)', width: '100%' }}
                        />
                      </td>

                      {/* Col 8: Birthday */}
                      <td>
                        <input
                          type="text"
                          className={`cell-input font-mono ${isBirthdayError ? 'cell-input-error' : ''}`}
                          value={r.Birthday}
                          onChange={e => handleCellChange(r.id, 'Birthday', e.target.value)}
                          style={{
                            width: 84,
                            color: isBirthdayError ? '#b91c1c' : hasAgeMismatch ? '#b45309' : 'var(--accent-cyan-dark)',
                            fontWeight: isBirthdayError || hasAgeMismatch ? 700 : 600,
                          }}
                          placeholder="YYYYMMDD"
                          title={
                            isBirthdayError
                              ? `Invalid Birthday: "${r.Birthday}". Required format: YYYYMMDD.`
                              : hasAgeMismatch
                              ? r.ageMismatchReason
                              : undefined
                          }
                        />
                      </td>

                      {/* Review Col: Calculated Age (Individual Event only) */}
                      {!isTeam && (
                        <td style={{ textAlign: 'center' }}>
                          {r.calculatedAgeLabel ? (
                            <span
                              style={{
                                display: 'inline-block',
                                fontSize: 11,
                                fontWeight: 700,
                                fontFamily: 'var(--font-mono)',
                                padding: '2px 6px',
                                borderRadius: 4,
                                background: isOverAge ? '#fee2e2' : '#f0f9ff',
                                color: isOverAge ? '#b91c1c' : '#0369a1',
                                border: `1px solid ${isOverAge ? '#fecdd3' : '#bae6fd'}`,
                                whiteSpace: 'nowrap',
                              }}
                              title={`Age on ${tournamentConfig.cutoffDate}: ${r.calculatedAgeFull} → ${r.dobCategory || r.Category}`}
                            >
                              {r.calculatedAgeLabel}
                            </span>
                          ) : (
                            <span style={{ color: 'var(--text-subtle)', fontSize: 11 }}>—</span>
                          )}
                        </td>
                      )}

                      {/* Col 9: Rtg_Nat */}
                      <td>
                        <input
                          type="text"
                          className={`cell-input font-mono ${isRatingError && r.Rtg_Nat ? 'cell-input-error' : ''}`}
                          value={r.Rtg_Nat}
                          onChange={e => handleCellChange(r.id, 'Rtg_Nat', e.target.value)}
                          style={{ width: 54, textAlign: 'center' }}
                          placeholder=""
                          title={isRatingError && r.Rtg_Nat ? `Invalid National Rating: "${r.Rtg_Nat}".` : undefined}
                        />
                      </td>

                      {/* Col 10: Fide_No */}
                      <td>
                        <input
                          type="text"
                          className={`cell-input font-mono ${isFideError ? 'cell-input-error' : ''}`}
                          value={r.Fide_No}
                          onChange={e => handleCellChange(r.id, 'Fide_No', e.target.value)}
                          style={{
                            width: 80,
                            color: isFideError ? '#b91c1c' : 'var(--accent-emerald-dark)',
                            fontWeight: isFideError ? 700 : 600,
                          }}
                          placeholder=""
                          title={isFideError ? `Wrong data retained: "${r.Fide_No}". Arbiter can review and edit directly.` : undefined}
                        />
                      </td>

                      {/* Col 11: Rtg_Int */}
                      <td>
                        <input
                          type="text"
                          className={`cell-input font-mono ${isRatingError && r.Rtg_Int ? 'cell-input-error' : ''}`}
                          value={r.Rtg_Int}
                          onChange={e => handleCellChange(r.id, 'Rtg_Int', e.target.value)}
                          style={{
                            width: 58,
                            textAlign: 'center',
                            color: isRatingError && r.Rtg_Int ? '#b91c1c' : 'var(--accent-gold-dark)',
                            fontWeight: 700,
                          }}
                          placeholder=""
                          title={isRatingError && r.Rtg_Int ? `Invalid FIDE Rating: "${r.Rtg_Int}".` : undefined}
                        />
                      </td>

                      {/* Col 12: Title */}
                      <td>
                        <input
                          type="text"
                          className="cell-input font-mono"
                          value={r.Title}
                          onChange={e => handleCellChange(r.id, 'Title', e.target.value.toUpperCase())}
                          style={{ width: 42, textAlign: 'center', fontWeight: 700 }}
                          placeholder=""
                        />
                      </td>

                      {/* Col 13: K */}
                      <td>
                        <input
                          type="text"
                          className="cell-input font-mono"
                          value={r.K}
                          onChange={e => handleCellChange(r.id, 'K', e.target.value)}
                          style={{ width: 34, textAlign: 'center' }}
                          placeholder=""
                        />
                      </td>

                      {/* Sanitization Flags */}
                      <td>
                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                          {r.flags.length === 0 ? (
                            <span className="badge badge-emerald" style={{ fontSize: 10 }}>
                              <Check size={10} /> Clean
                            </span>
                          ) : (
                            r.flags.map(f => {
                              const isErr =
                                f.includes('NIC') ||
                                f.includes('Invalid') ||
                                f.includes('Rejected') ||
                                f.includes('Over-age') ||
                                f.includes('Missing Team');
                              const isMismatch =
                                f.includes('Age Mismatch') ||
                                f.includes('Under-age') ||
                                f.includes('Gender Mismatch');
                              return (
                                <span
                                  key={f}
                                  className={`badge ${isErr ? 'badge-rose' : 'badge-gold'}`}
                                  style={{
                                    fontSize: 10,
                                    fontWeight: isErr || isMismatch ? 700 : 600,
                                    border: isMismatch ? '1px solid #f59e0b' : undefined,
                                    background: isMismatch ? '#fef3c7' : undefined,
                                    color: isMismatch ? '#92400e' : undefined,
                                  }}
                                  title={r.ageMismatchReason || f}
                                >
                                  {isErr || isMismatch ? '⚠️ ' : ''}
                                  {f}
                                </span>
                              );
                            })
                          )}
                        </div>
                      </td>

                      {/* Raw Details Toggle */}
                      <td style={{ textAlign: 'center' }}>
                        <button
                          onClick={() => setExpandedRowId(isExpanded ? null : r.id)}
                          style={{
                            background: isExpanded ? 'var(--accent-gold)' : 'var(--bg-secondary)',
                            color: isExpanded ? '#ffffff' : 'var(--text-muted)',
                            padding: '4px 6px',
                            borderRadius: 'var(--radius-xs)',
                            border: '1px solid var(--border-color)',
                          }}
                          title="View raw Google Form inputs and Cutoff Age details"
                        >
                          <Info size={13} />
                        </button>
                      </td>

                      {/* Delete */}
                      <td style={{ textAlign: 'center' }}>
                        <button
                          onClick={() => handleDeleteRow(r.id)}
                          style={{
                            background: 'var(--accent-rose-light)',
                            color: 'var(--accent-rose-dark)',
                            padding: '4px 6px',
                            borderRadius: 'var(--radius-xs)',
                            border: '1px solid var(--accent-rose-border)',
                          }}
                          title="Remove row"
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>

                    {/* Expandable Raw Data Drawer */}
                    {isExpanded && (
                      <tr style={{ background: 'var(--bg-card-subtle)' }}>
                        <td colSpan={isTeam ? 18 : 19} style={{ padding: '12px 18px', borderBottom: '1px solid var(--border-color)' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 24, fontSize: 12, flexWrap: 'wrap' }}>
                              <div>
                                <span style={{ color: 'var(--text-dim)', fontWeight: 600 }}>Raw Form Name: </span>
                                <span style={{ color: 'var(--text-main)', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                                  {r.rawName || '(Empty)'}
                                </span>
                              </div>
                              <div>
                                <span style={{ color: 'var(--text-dim)', fontWeight: 600 }}>Raw School/Team: </span>
                                <span style={{ color: 'var(--text-main)' }}>{r.rawSchool || '(Empty)'}</span>
                              </div>
                              <div>
                                <span style={{ color: 'var(--text-dim)', fontWeight: 600 }}>Active Division: </span>
                                <span style={{ color: 'var(--accent-gold-dark)', fontWeight: 600 }}>
                                  {r.Category || 'Not specified'}
                                </span>
                                {r.rawCategory && r.rawCategory !== r.Category && (
                                  <span style={{ color: 'var(--text-dim)', marginLeft: 6 }}>
                                    (Form: {r.rawCategory})
                                  </span>
                                )}
                              </div>
                              <div>
                                <span style={{ color: 'var(--text-dim)', fontWeight: 600 }}>
                                  {isTeam ? 'Team Club# (Col 6): ' : 'Club Number (Col 6): '}
                                </span>
                                <span style={{ color: '#92400e', fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
                                  {r.Clubnumber ? `#${r.Clubnumber}` : '(None)'}
                                </span>
                              </div>
                              {r.calculatedAgeFull && (
                                <div>
                                  <span style={{ color: 'var(--text-dim)', fontWeight: 600 }}>
                                    Age on {tournamentConfig.cutoffDate}:{' '}
                                  </span>
                                  <span style={{ color: 'var(--accent-cyan-dark)', fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
                                    {r.calculatedAgeFull}
                                  </span>
                                </div>
                              )}
                              {r.dobCategory && (
                                <div>
                                  <span style={{ color: 'var(--text-dim)', fontWeight: 600 }}>Cutoff Natural Group: </span>
                                  <span style={{ color: '#166534', fontWeight: 700 }}>
                                    {r.dobCategory} {!isTeam && r.dobClubnumber ? `(Club #${r.dobClubnumber})` : ''}
                                  </span>
                                </div>
                              )}
                            </div>

                            {/* Age Validation Notification Card in Drawer */}
                            {hasAgeMismatch && (
                              <div
                                style={{
                                  padding: '10px 14px',
                                  borderRadius: 6,
                                  background: isOverAge ? '#fff1f2' : '#fffbeb',
                                  border: '1px solid ' + (isOverAge ? '#fecdd3' : '#fde68a'),
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'space-between',
                                  gap: 12,
                                  flexWrap: 'wrap',
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
                                  <span style={{ fontWeight: 800, color: isOverAge ? '#e11d48' : '#b45309' }}>
                                    ⚠️ {isOverAge ? 'Over-age on Cutoff Date:' : 'Cutoff Age Discrepancy:'}
                                  </span>
                                  <span style={{ color: 'var(--text-main)', fontSize: 12 }}>
                                    {r.ageMismatchReason ||
                                      `Registered for ${r.Category}, but Cutoff Date (${tournamentConfig.cutoffDate}) indicates ${r.dobCategory}.`}
                                  </span>
                                </div>
                                {r.dobCategory && (
                                  <button
                                    onClick={() => handleApplyDobCategory(r.id)}
                                    style={{
                                      background: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)',
                                      color: '#ffffff',
                                      border: 'none',
                                      borderRadius: 4,
                                      padding: '5px 12px',
                                      fontSize: 11,
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                      boxShadow: '0 1px 3px rgba(217, 119, 6, 0.3)',
                                    }}
                                    title={`Move player to ${r.dobCategory}`}
                                  >
                                    Apply Cutoff Group ({r.dobCategory})
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div
        style={{
          marginTop: 12,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          fontSize: 12,
          color: 'var(--text-muted)',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <div>
          Showing {filtered.length} of {records.length} players (
          {isTeam ? (
            <>Team Event • 1 Row per Player</>
          ) : (
            <>
              Individual Event • Cutoff: <strong>{tournamentConfig.cutoffDate}</strong>
            </>
          )}
          ). Exports strict 13-column Swiss-Manager NAT sheet.
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--accent-emerald)' }}></span>
            Green: Clean Format
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--accent-cyan)' }}></span>
            Cyan: Auto-Corrected
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--accent-rose)' }}></span>
            Rose: Over-Age / Invalid
          </span>
        </div>
      </div>
    </div>
  );
};
