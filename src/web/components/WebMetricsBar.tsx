import React from 'react';
import { Users, UserCheck, ShieldCheck, Zap, Calendar } from 'lucide-react';
import type { NatRecord, TournamentConfig } from '../../core/types';

export interface WebMetricsBarProps {
  records: NatRecord[];
  tournamentConfig?: TournamentConfig;
}

export const WebMetricsBar: React.FC<WebMetricsBarProps> = ({ records, tournamentConfig }) => {
  const total = records.length;
  const females = records.filter(r => r.Sex === 'f').length;
  const males = total - females;
  const fideRated = records.filter(r => r.Fide_No || r.Rtg_Int).length;
  const isTeam = tournamentConfig?.tournamentType === 'team';

  const uniqueTeams = isTeam
    ? new Set(records.map(r => r.Clubnumber).filter(Boolean)).size
    : 0;

  const nicStripped = records.filter(r => r.flags.includes('NIC Rejected') || r.flags.includes('Invalid FIDE ID')).length;
  const typoFixed = records.filter(r => r.flags.includes('Typo Auto-Corrected')).length;
  const ageMismatches = records.filter(r =>
    r.flags.some(f => f.includes('Age Mismatch') || f.includes('Over-age') || f.includes('Under-age') || f.includes('Gender Mismatch')) ||
    (!isTeam && Boolean(r.dobClubnumber) && r.dobClubnumber !== r.Clubnumber)
  ).length;

  const categories = Array.from(new Set(records.map(r => r.Category).filter(Boolean)));

  return (
    <div style={{
      maxWidth: 1400,
      margin: '0 auto',
      padding: '16px 24px 0',
      width: '100%',
    }}>
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: 12,
      }}>
        {/* Total Players & Event Type */}
        <div className="glass-panel" style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{
            width: 42,
            height: 42,
            borderRadius: 'var(--radius-md)',
            background: isTeam ? 'var(--accent-emerald-light)' : 'var(--accent-gold-light)',
            border: `1px solid ${isTeam ? 'var(--accent-emerald-border)' : 'var(--accent-gold-border)'}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: isTeam ? 'var(--accent-emerald-dark)' : 'var(--accent-gold-dark)',
          }}>
            <Users size={22} />
          </div>
          <div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 700 }}>
              {isTeam ? 'Team Event Roster' : 'Individual Registrations'}
            </div>
            <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--text-main)', marginTop: 1 }}>
              {total}{' '}
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-dim)' }}>
                {isTeam
                  ? `(${uniqueTeams} Teams • ${categories.length} Div)`
                  : `(${categories.length} Divisions)`}
              </span>
            </div>
          </div>
        </div>

        {/* Gender Distribution */}
        <div className="glass-panel" style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{
            width: 42,
            height: 42,
            borderRadius: 'var(--radius-md)',
            background: 'var(--accent-rose-light)',
            border: '1px solid var(--accent-rose-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--accent-rose-dark)',
          }}>
            <UserCheck size={22} />
          </div>
          <div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 700 }}>
              Gender Distribution
            </div>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-main)', marginTop: 3 }}>
              <span style={{ color: 'var(--accent-cyan-dark)', fontWeight: 700 }}>{males} Boys</span>
              <span style={{ color: 'var(--text-dim)', margin: '0 6px' }}>•</span>
              <span style={{ color: 'var(--accent-rose-dark)', fontWeight: 700 }}>{females} Girls (Sex: f)</span>
            </div>
          </div>
        </div>

        {/* FIDE Rated */}
        <div className="glass-panel" style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{
            width: 42,
            height: 42,
            borderRadius: 'var(--radius-md)',
            background: 'var(--accent-emerald-light)',
            border: '1px solid var(--accent-emerald-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--accent-emerald-dark)',
          }}>
            <ShieldCheck size={22} />
          </div>
          <div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 700 }}>
              FIDE Affiliated
            </div>
            <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--text-main)', marginTop: 1 }}>
              {fideRated} <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-dim)' }}>with FIDE ID / Rating</span>
            </div>
          </div>
        </div>

        {/* Cutoff Age & Auto-Sanitization Audit */}
        <div className="glass-panel" style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{
            width: 42,
            height: 42,
            borderRadius: 'var(--radius-md)',
            background: 'var(--accent-cyan-light)',
            border: '1px solid var(--accent-cyan-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--accent-cyan-dark)',
          }}>
            <Zap size={22} />
          </div>
          <div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 5 }}>
              <span>{isTeam ? 'Team & FIDE Audit' : 'Cutoff Age & Audit'}</span>
              {!isTeam && tournamentConfig?.cutoffDate && (
                <span style={{ color: 'var(--accent-cyan-dark)', fontFamily: 'var(--font-mono)', fontSize: 10.5, textTransform: 'none', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                  <Calendar size={10} />
                  {tournamentConfig.cutoffDate}
                </span>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
              {isTeam ? (
                <span className="badge badge-emerald" title="Each team assigned a unique 4-digit Age-Group-prefixed Club Number">
                  ✓ {uniqueTeams} Teams Numbered
                </span>
              ) : ageMismatches > 0 ? (
                <span className="badge badge-rose" style={{ fontWeight: 700 }} title="Players whose birthday indicates an age category discrepancy relative to Cutoff Date">
                  ⚠️ {ageMismatches} Age Mismatches
                </span>
              ) : (
                <span className="badge badge-emerald" title="All player birthdays verified against Cutoff Date">
                  ✓ Cutoff Ages Valid
                </span>
              )}
              {nicStripped > 0 && (
                <span className="badge badge-rose" title="Invalid or NIC numbers detected in FIDE ID">
                  {nicStripped} FIDE Flagged
                </span>
              )}
              {typoFixed > 0 && (
                <span className="badge badge-cyan" title="Birth date format sanitized">
                  {typoFixed} DOB Fixed
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
