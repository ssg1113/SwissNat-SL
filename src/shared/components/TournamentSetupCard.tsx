import React from 'react';
import { User, Users, Calendar, CheckCircle2, Sparkles, ShieldAlert, Layers } from 'lucide-react';
import type { AgeGroupPreset, CustomAgeCategory, TournamentType } from '../../core/types';
import { CustomCategoriesEditor } from './CustomCategoriesEditor';

export interface TournamentSetupCardProps {
  selectedType: TournamentType | null;
  cutoffDate: string;
  ageGroupPreset: AgeGroupPreset;
  customCategories: CustomAgeCategory[];
  autoAssignFromCutoff: boolean;
  onSelectType: (type: TournamentType) => void;
  onCutoffDateChange: (date: string) => void;
  onAgeGroupPresetChange: (preset: AgeGroupPreset) => void;
  onCustomCategoriesChange: (categories: CustomAgeCategory[]) => void;
  onAutoAssignChange: (autoAssign: boolean) => void;
  compact?: boolean;
}

export const TournamentSetupCard: React.FC<TournamentSetupCardProps> = ({
  selectedType,
  cutoffDate,
  ageGroupPreset,
  customCategories,
  autoAssignFromCutoff,
  onSelectType,
  onCutoffDateChange,
  onAgeGroupPresetChange,
  onCustomCategoriesChange,
  onAutoAssignChange,
  compact = false,
}) => {
  const currentYear = new Date().getFullYear();
  const isComplete =
    selectedType === 'team' ||
    (selectedType === 'individual' &&
      Boolean(cutoffDate) &&
      (ageGroupPreset !== 'custom' || customCategories.length > 0));

  const presets = [
    { label: `Jan 1, ${currentYear} (FIDE)`, value: `${currentYear}-01-01` },
    { label: `Jan 31, ${currentYear} (Schools)`, value: `${currentYear}-01-31` },
    { label: `Jan 1, ${currentYear + 1}`, value: `${currentYear + 1}-01-01` },
  ];

  const cutoffYearPreview = cutoffDate ? parseInt(cutoffDate.slice(0, 4), 10) : currentYear;
  const sampleAge = ageGroupPreset === 'odd' ? 11 : 10;
  const sampleMinBirthDate =
    cutoffDate && /^\d{4}-\d{2}-\d{2}$/.test(cutoffDate)
      ? `${cutoffYearPreview - sampleAge}${cutoffDate.slice(4)}`
      : `${currentYear - sampleAge}-01-01`;

  return (
    <div
      className="glass-panel"
      style={{
        padding: compact ? '16px 14px' : '22px 26px',
        marginBottom: compact ? 0 : 22,
        border: isComplete
          ? '1.5px solid var(--accent-emerald-border)'
          : '2px solid var(--accent-gold)',
        boxShadow: isComplete ? 'var(--shadow-sm)' : 'var(--shadow-md)',
        borderRadius: 'var(--radius-lg)',
      }}
    >
      {/* Header Row */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          marginBottom: compact ? 14 : 18,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span
            style={{
              fontSize: 11,
              fontWeight: 800,
              padding: '3px 9px',
              borderRadius: 'var(--radius-full)',
              background: isComplete ? 'var(--accent-emerald)' : 'var(--accent-gold)',
              color: '#ffffff',
              letterSpacing: '0.04em',
              textTransform: 'uppercase',
            }}
          >
            {isComplete ? '✓ Step 1 Ready' : 'Step 1 • Select First'}
          </span>
          <h3 style={{ fontSize: compact ? 15 : 17, fontWeight: 800, color: 'var(--text-main)', margin: 0 }}>
            {selectedType === 'team' ? 'Tournament Type: Team Event' : 'Tournament Setup'}
          </h3>
        </div>

        {selectedType === 'individual' && (
          <span
            style={{
              fontSize: 11.5,
              fontWeight: 700,
              padding: '4px 10px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--accent-cyan-light)',
              color: 'var(--accent-cyan-dark)',
              border: '1px solid var(--accent-cyan-border)',
              fontFamily: 'var(--font-mono)',
            }}
          >
            Age = Cutoff Date &minus; Player&apos;s Birthday
          </span>
        )}
      </div>

      {/* 1. Tournament Type Selection (Individual vs Team Event) */}
      <div>
        <label
          style={{
            fontSize: 12,
            fontWeight: 700,
            color: 'var(--text-main)',
            display: 'block',
            marginBottom: 8,
          }}
        >
          1. Select Tournament Type <span style={{ color: 'var(--accent-rose)' }}>*</span>
        </label>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: compact ? '1fr 1fr' : 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: compact ? 10 : 14,
          }}
        >
          {/* Individual Event Card */}
          <button
            type="button"
            onClick={() => onSelectType('individual')}
            style={{
              textAlign: 'left',
              padding: compact ? '12px' : '15px 18px',
              borderRadius: 'var(--radius-md)',
              border:
                selectedType === 'individual'
                  ? '2px solid var(--accent-gold)'
                  : '1.5px solid var(--border-color)',
              background:
                selectedType === 'individual'
                  ? 'rgba(43, 72, 219, 0.06)'
                  : 'var(--bg-secondary)',
              display: 'flex',
              alignItems: 'flex-start',
              gap: 12,
              cursor: 'pointer',
              position: 'relative',
            }}
          >
            <div
              style={{
                width: compact ? 34 : 40,
                height: compact ? 34 : 40,
                borderRadius: 'var(--radius-md)',
                background:
                  selectedType === 'individual'
                    ? 'var(--accent-gold)'
                    : 'var(--bg-card)',
                color: selectedType === 'individual' ? '#ffffff' : 'var(--accent-gold)',
                border: '1px solid var(--border-color)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <User size={compact ? 18 : 20} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <span style={{ fontSize: compact ? 13 : 14.5, fontWeight: 800, color: 'var(--text-main)' }}>
                  Individual Event
                </span>
                {selectedType === 'individual' && (
                  <CheckCircle2 size={16} color="var(--accent-gold)" style={{ flexShrink: 0 }} />
                )}
              </div>
              <p style={{ fontSize: compact ? 11 : 12, color: 'var(--text-muted)', marginTop: 3, lineHeight: 1.4 }}>
                {compact
                  ? 'Cutoff Date age calculation & division Club# (e.g. #101)'
                  : 'Calculates Age = Cutoff Date − Birthday and assigns division Club# by Age Group & Gender (e.g. U10B → #101, U10G → #102).'}
              </p>
            </div>
          </button>

          {/* Team Event Card */}
          <button
            type="button"
            onClick={() => onSelectType('team')}
            style={{
              textAlign: 'left',
              padding: compact ? '12px' : '15px 18px',
              borderRadius: 'var(--radius-md)',
              border:
                selectedType === 'team'
                  ? '2px solid var(--accent-emerald)'
                  : '1.5px solid var(--border-color)',
              background:
                selectedType === 'team'
                  ? 'var(--accent-emerald-light)'
                  : 'var(--bg-secondary)',
              display: 'flex',
              alignItems: 'flex-start',
              gap: 12,
              cursor: 'pointer',
              position: 'relative',
            }}
          >
            <div
              style={{
                width: compact ? 34 : 40,
                height: compact ? 34 : 40,
                borderRadius: 'var(--radius-md)',
                background:
                  selectedType === 'team'
                    ? 'var(--accent-emerald)'
                    : 'var(--bg-card)',
                color: selectedType === 'team' ? '#ffffff' : 'var(--accent-emerald)',
                border: '1px solid var(--border-color)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Users size={compact ? 18 : 20} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                <span style={{ fontSize: compact ? 13 : 14.5, fontWeight: 800, color: 'var(--text-main)' }}>
                  Team Event
                </span>
                {selectedType === 'team' && (
                  <CheckCircle2 size={16} color="var(--accent-emerald)" style={{ flexShrink: 0 }} />
                )}
              </div>
              <p style={{ fontSize: compact ? 11 : 12, color: 'var(--text-muted)', marginTop: 3, lineHeight: 1.4 }}>
                {compact
                  ? '1 team row → 1 row per player; Club# e.g. #801, #5801'
                  : 'Converts 1-row-per-team sheets (Player 1..7) into 1 row per player without mixing team names. Assigns Age Group + Team Club# (e.g. #801, #5801).'}
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* Team Event Info Strip (Cutoff Date is hidden in Team Event) */}
      {selectedType === 'team' && (
        <div
          style={{
            marginTop: compact ? 12 : 16,
            padding: compact ? '10px 12px' : '12px 16px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--accent-emerald-light)',
            border: '1px solid var(--accent-emerald-border)',
            color: 'var(--accent-emerald-dark)',
            fontSize: compact ? 11.5 : 12.5,
            lineHeight: 1.5,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          <CheckCircle2 size={17} style={{ flexShrink: 0 }} />
          <span>
            <strong>Team Event Active:</strong> Upload or paste your team sheet below (e.g.{' '}
            <code>School Name, Age Group, Name - Player 1..7, FIDE ID - Player 1..7</code>). Each team row expands into 1 row per player in exact board order without mixing teams, with Club Numbers like{' '}
            <strong>801, 802…</strong> (U08 Boys) and <strong>5801, 5802…</strong> (U08 Girls).
          </span>
        </div>
      )}

      {/* 2. Cutoff Date & Age Group Brackets — Shown ONLY for Individual Event */}
      {selectedType === 'individual' && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: compact ? '1fr' : 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: compact ? 14 : 18,
            marginTop: compact ? 14 : 18,
            paddingTop: compact ? 12 : 14,
            borderTop: '1px solid var(--border-color)',
          }}
        >
          {/* Left: Cutoff Date Picker */}
          <div>
            <label
              htmlFor="swissnat-cutoff-date"
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: 'var(--text-main)',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                marginBottom: 6,
              }}
            >
              <Calendar size={14} color="var(--accent-cyan)" />
              2. Input Age Cutoff Date <span style={{ color: 'var(--accent-rose)' }}>*</span>
            </label>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <input
                id="swissnat-cutoff-date"
                type="date"
                value={cutoffDate}
                onChange={e => onCutoffDateChange(e.target.value)}
                style={{
                  padding: '8px 12px',
                  borderRadius: 'var(--radius-md)',
                  border: cutoffDate
                    ? '1.5px solid var(--accent-cyan)'
                    : '1.5px solid var(--accent-rose)',
                  background: 'var(--bg-card)',
                  color: 'var(--text-main)',
                  fontWeight: 700,
                  fontFamily: 'var(--font-mono)',
                  fontSize: 13,
                  minWidth: 165,
                }}
              />

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                {presets.map(p => {
                  const active = cutoffDate === p.value;
                  return (
                    <button
                      key={p.value}
                      type="button"
                      onClick={() => onCutoffDateChange(p.value)}
                      style={{
                        padding: '5px 9px',
                        fontSize: 11,
                        fontWeight: 700,
                        borderRadius: 'var(--radius-sm)',
                        background: active ? 'var(--accent-cyan)' : 'var(--bg-secondary)',
                        color: active ? '#ffffff' : 'var(--text-muted)',
                        border: '1px solid ' + (active ? 'var(--accent-cyan)' : 'var(--border-color)'),
                        cursor: 'pointer',
                      }}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 6, lineHeight: 1.4 }}>
              {cutoffDate ? (
                <span>
                  Cutoff <strong>{cutoffDate}</strong>: born on or after{' '}
                  <code style={{ fontWeight: 700, color: 'var(--accent-cyan-dark)' }}>{sampleMinBirthDate}</code>{' '}
                  (&le; {sampleAge}y 0m 0d) qualifies for <strong>Under {String(sampleAge).padStart(2, '0')}</strong>.
                </span>
              ) : (
                <span style={{ color: 'var(--accent-rose-dark)', fontWeight: 600 }}>
                  Select or enter the tournament&apos;s official cutoff date to calculate player ages.
                </span>
              )}
            </div>
          </div>

          {/* Right: Age Group Bracket System & Assignment Mode */}
          <div>
            <label
              style={{
                fontSize: 12,
                fontWeight: 700,
                color: 'var(--text-main)',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                marginBottom: 6,
              }}
            >
              <Layers size={14} color="var(--accent-purple)" />
              3. Age Group Brackets &amp; Club# Assignment
            </label>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
              {[
                { id: 'even' as AgeGroupPreset, label: 'Even (U06–U20)' },
                { id: 'odd' as AgeGroupPreset, label: 'Odd / Schools (U07–U19)' },
                { id: 'auto' as AgeGroupPreset, label: 'Auto-Detect' },
                {
                  id: 'custom' as AgeGroupPreset,
                  label:
                    customCategories.length > 0
                      ? `Custom (${customCategories.length})`
                      : 'Custom Categories',
                },
              ].map(opt => {
                const active = ageGroupPreset === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onAgeGroupPresetChange(opt.id)}
                    style={{
                      padding: '6px 10px',
                      fontSize: 11.5,
                      fontWeight: 700,
                      borderRadius: 'var(--radius-sm)',
                      background: active ? 'var(--accent-gold)' : 'var(--bg-secondary)',
                      color: active ? '#ffffff' : 'var(--text-muted)',
                      border: '1px solid ' + (active ? 'var(--accent-gold)' : 'var(--border-color)'),
                      cursor: 'pointer',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => onAutoAssignChange(true)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '5px 10px',
                  fontSize: 11,
                  fontWeight: 700,
                  borderRadius: 'var(--radius-sm)',
                  background: autoAssignFromCutoff ? 'var(--accent-emerald-light)' : 'var(--bg-secondary)',
                  color: autoAssignFromCutoff ? 'var(--accent-emerald-dark)' : 'var(--text-dim)',
                  border:
                    '1px solid ' +
                    (autoAssignFromCutoff ? 'var(--accent-emerald)' : 'var(--border-color)'),
                  cursor: 'pointer',
                }}
                title="Calculates Age = Cutoff Date - Birthday and automatically assigns Age Group & Club# for all players"
              >
                <Sparkles size={12} />
                Assign Age Group &amp; Club# from Cutoff
              </button>

              <button
                type="button"
                onClick={() => onAutoAssignChange(false)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '5px 10px',
                  fontSize: 11,
                  fontWeight: 700,
                  borderRadius: 'var(--radius-sm)',
                  background: !autoAssignFromCutoff ? 'var(--accent-cyan-light)' : 'var(--bg-secondary)',
                  color: !autoAssignFromCutoff ? 'var(--accent-cyan-dark)' : 'var(--text-dim)',
                  border:
                    '1px solid ' +
                    (!autoAssignFromCutoff ? 'var(--accent-cyan)' : 'var(--border-color)'),
                  cursor: 'pointer',
                }}
                title="Keeps registered division, auto-fills blank categories from Cutoff Date, and flags over-age players"
              >
                <ShieldAlert size={12} />
                Keep Sheet Division &amp; Flag Mismatches
              </button>
            </div>

            {ageGroupPreset === 'custom' && (
              <CustomCategoriesEditor
                categories={customCategories}
                onChange={onCustomCategoriesChange}
                compact={compact}
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};
