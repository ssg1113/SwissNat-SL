import React, { useState } from 'react';
import { X, ArrowLeftRight, Trash2, Check, User, School, Calendar, Award, AlertTriangle } from 'lucide-react';
import type { NatRecord, TournamentConfig } from '../../core/types';
import { recalculateRecordFlags, getClubNumberForCategory } from '../../core/sanitizer';

interface MobilePlayerModalProps {
  player: NatRecord | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (updated: NatRecord) => void;
  onDelete: (id: string) => void;
  tournamentConfig?: TournamentConfig;
}

export const MobilePlayerModal: React.FC<MobilePlayerModalProps> = ({
  player,
  isOpen,
  onClose,
  onSave,
  onDelete,
  tournamentConfig,
}) => {
  const [prevId, setPrevId] = useState<string | undefined>(player?.id);
  const [form, setForm] = useState<NatRecord>(() => (player ? { ...player } : ({} as NatRecord)));

  if (player && player.id !== prevId) {
    setPrevId(player.id);
    setForm({ ...player });
  }

  if (!isOpen || !player) return null;

  const isTeam = tournamentConfig?.tournamentType === 'team';
  const cutoff = tournamentConfig?.cutoffDate;

  const rebuildRecord = (next: NatRecord, changedField?: keyof NatRecord): NatRecord => {
    const clone: NatRecord = { ...next };
    if (!isTeam) {
      if (changedField === 'Category') {
        const autoClub = getClubNumberForCategory(clone.Category, clone.Sex);
        if (autoClub) clone.Clubnumber = autoClub;
      } else if (changedField === 'Sex' && clone.Category) {
        const autoClub = getClubNumberForCategory(clone.Category, clone.Sex);
        if (autoClub) clone.Clubnumber = autoClub;
      }
    }
    clone.flags = recalculateRecordFlags(clone, cutoff, undefined, tournamentConfig);
    if (
      tournamentConfig?.autoAssignFromCutoff &&
      (changedField === 'Birthday' || changedField === 'Sex') &&
      clone.dobCategory
    ) {
      clone.Category = clone.dobCategory;
      if (!isTeam && clone.dobClubnumber) {
        clone.Clubnumber = clone.dobClubnumber;
      }
      clone.flags = recalculateRecordFlags(clone, cutoff, undefined, tournamentConfig);
    }
    return clone;
  };

  const handleChange = (field: keyof NatRecord, value: any) => {
    setForm(prev => rebuildRecord({ ...prev, [field]: value }, field));
  };

  const handleSwapNames = () => {
    setForm(prev =>
      rebuildRecord({
        ...prev,
        LastName: prev.FirstName,
        FirstName: prev.LastName,
      })
    );
  };

  const handleApplyDobCategory = () => {
    if (!form.dobCategory && !form.dobClubnumber) return;
    setForm(prev =>
      rebuildRecord({
        ...prev,
        Category: prev.dobCategory || prev.Category,
        Clubnumber: isTeam ? prev.Clubnumber : (prev.dobClubnumber || prev.Clubnumber),
      })
    );
  };

  const handleSave = () => {
    onSave(form);
    onClose();
  };

  const handleDelete = () => {
    if (window.confirm(`Delete "${form.LastName}, ${form.FirstName}"?`)) {
      onDelete(form.id);
      onClose();
    }
  };

  const showMismatchCard = Boolean(
    form.flags?.some(
      f =>
        f.includes('Age Mismatch') ||
        f.includes('Over-age') ||
        f.includes('Under-age') ||
        f.includes('Gender Mismatch')
    ) ||
      (!isTeam && form.dobClubnumber && form.dobClubnumber !== form.Clubnumber)
  );

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 110,
      background: 'rgba(0, 0, 0, 0.65)',
      backdropFilter: 'blur(4px)',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'flex-end',
    }}>
      {/* Modal Sheet */}
      <div style={{
        background: 'var(--bg-card)',
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        maxHeight: '90vh',
        display: 'flex',
        flexDirection: 'column',
        boxShadow: '0 -8px 32px rgba(0, 0, 0, 0.3)',
        animation: 'slideUp 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
      }}>
        {/* Modal Header */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '16px 20px',
          borderBottom: '1px solid var(--border-color)',
        }}>
          <div>
            <h3 style={{ fontSize: 16, fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
              Edit Player #{form.ID_No}
            </h3>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {form.Category || 'Open Division'}
              {!isTeam && form.calculatedAgeFull ? ` • Age: ${form.calculatedAgeFull}` : ''}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'var(--bg-secondary)',
              border: 'none',
              borderRadius: '50%',
              width: 32,
              height: 32,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-muted)',
              cursor: 'pointer',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div style={{ padding: '16px 20px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Name Section with Swap Button */}
          <div style={{
            background: 'var(--bg-secondary)',
            padding: 12,
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-color)',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 5 }}>
                <User size={14} color="var(--accent-gold)" />
                Player Name Split
              </span>
              <button
                type="button"
                onClick={handleSwapNames}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  fontSize: 11,
                  fontWeight: 700,
                  padding: '4px 8px',
                  borderRadius: 6,
                  background: 'var(--accent-gold-light)',
                  color: 'var(--accent-gold-dark)',
                  border: '1px solid var(--accent-gold-border)',
                  cursor: 'pointer',
                }}
              >
                <ArrowLeftRight size={12} />
                Swap Last/First
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--accent-gold-dark)', display: 'block', marginBottom: 2 }}>
                  Last Name (Surname / Family Name):
                </label>
                <input
                  type="text"
                  value={form.LastName}
                  onChange={e => handleChange('LastName', e.target.value)}
                  className="cell-input"
                  style={{ width: '100%', padding: '8px 10px', fontWeight: 700 }}
                />
              </div>

              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: 2 }}>
                  First Name (Initials + Given Names):
                </label>
                <input
                  type="text"
                  value={form.FirstName}
                  onChange={e => handleChange('FirstName', e.target.value)}
                  className="cell-input"
                  style={{ width: '100%', padding: '8px 10px' }}
                />
              </div>
            </div>
          </div>

          {/* School / Club / Team Section */}
          <div>
            <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 4 }}>
              <School size={14} color="var(--accent-emerald)" />
              {isTeam ? 'School / Team Name:' : 'School / Chess Club:'}
            </label>
            <input
              type="text"
              value={form.ClubName}
              onChange={e => handleChange('ClubName', e.target.value)}
              className="cell-input"
              style={{ width: '100%', padding: '8px 10px' }}
            />
          </div>

          {/* Birthday & Gender Row */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 4 }}>
                <Calendar size={14} color="var(--accent-cyan)" />
                Birthday (YYYYMMDD):
              </label>
              <input
                type="text"
                maxLength={8}
                value={form.Birthday}
                onChange={e => handleChange('Birthday', e.target.value)}
                placeholder="20120514"
                className="cell-input font-mono"
                style={{ width: '100%', padding: '8px 10px' }}
              />
              {!isTeam && form.calculatedAgeFull && (
                <div style={{ fontSize: 10.5, color: 'var(--accent-cyan-dark)', fontWeight: 700, marginTop: 3 }}>
                  Age on {cutoff}: {form.calculatedAgeFull}
                </div>
              )}
            </div>

            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-main)', display: 'block', marginBottom: 4 }}>
                Gender:
              </label>
              <div style={{ display: 'flex', gap: 4 }}>
                <button
                  type="button"
                  onClick={() => handleChange('Sex', '')}
                  style={{
                    flex: 1,
                    padding: '8px 0',
                    fontSize: 12,
                    fontWeight: 700,
                    borderRadius: 6,
                    border: '1px solid var(--border-color)',
                    background: form.Sex !== 'f' ? 'var(--accent-cyan-light)' : 'var(--bg-secondary)',
                    color: form.Sex !== 'f' ? 'var(--accent-cyan-dark)' : 'var(--text-dim)',
                    cursor: 'pointer',
                  }}
                >
                  Male
                </button>
                <button
                  type="button"
                  onClick={() => handleChange('Sex', 'f')}
                  style={{
                    flex: 1,
                    padding: '8px 0',
                    fontSize: 12,
                    fontWeight: 700,
                    borderRadius: 6,
                    border: '1px solid var(--border-color)',
                    background: form.Sex === 'f' ? 'var(--accent-rose-light)' : 'var(--bg-secondary)',
                    color: form.Sex === 'f' ? 'var(--accent-rose-dark)' : 'var(--text-dim)',
                    cursor: 'pointer',
                  }}
                >
                  Female (f)
                </button>
              </div>
            </div>
          </div>

          {/* Age Category & Club Number Section */}
          <div style={{
            background: showMismatchCard ? 'rgba(245, 158, 11, 0.08)' : 'var(--bg-secondary)',
            border: `1px solid ${showMismatchCard ? 'rgba(245, 158, 11, 0.4)' : 'var(--border-color)'}`,
            borderRadius: 'var(--radius-md)',
            padding: 12,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr', gap: 10 }}>
              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: 2 }}>
                  Division / Age Category:
                </label>
                <input
                  type="text"
                  value={form.Category || ''}
                  onChange={e => handleChange('Category', e.target.value)}
                  placeholder="e.g. Under 12 Open"
                  className="cell-input"
                  style={{ width: '100%', padding: '8px 10px', fontSize: 12 }}
                />
              </div>

              <div>
                <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: 2 }}>
                  {isTeam ? 'Team Club#:' : 'Club Number:'}
                </label>
                <input
                  type="text"
                  value={form.Clubnumber}
                  onChange={e => handleChange('Clubnumber', e.target.value)}
                  placeholder={isTeam ? 'e.g. 1501' : 'e.g. 112'}
                  className="cell-input font-mono"
                  style={{ width: '100%', padding: '8px 10px', fontWeight: 700 }}
                />
              </div>
            </div>

            {showMismatchCard && (
              <div style={{
                background: form.isOverAge ? 'rgba(239, 68, 68, 0.12)' : 'rgba(245, 158, 11, 0.14)',
                border: `1px solid ${form.isOverAge ? 'rgba(239, 68, 68, 0.3)' : 'rgba(245, 158, 11, 0.35)'}`,
                borderRadius: 8,
                padding: '8px 10px',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 6, fontSize: 11, color: form.isOverAge ? 'var(--accent-rose-dark)' : '#92400e' }}>
                  <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                  <div>
                    <div style={{ fontWeight: 700 }}>
                      {form.isOverAge ? 'Over-Age on Cutoff Date' : 'Cutoff Age Discrepancy'}
                    </div>
                    <div style={{ fontSize: 10, marginTop: 2, opacity: 0.9 }}>
                      {form.ageMismatchReason || `Cutoff suggests: ${form.dobCategory || 'Standard'}`}
                    </div>
                  </div>
                </div>

                {form.dobCategory && (
                  <button
                    type="button"
                    onClick={handleApplyDobCategory}
                    style={{
                      alignSelf: 'flex-start',
                      fontSize: 11,
                      fontWeight: 700,
                      padding: '4px 10px',
                      borderRadius: 6,
                      background: form.isOverAge ? 'var(--accent-rose-light)' : '#fef3c7',
                      color: form.isOverAge ? 'var(--accent-rose-dark)' : '#92400e',
                      border: `1px solid ${form.isOverAge ? 'var(--accent-rose-border)' : '#fde68a'}`,
                      cursor: 'pointer',
                    }}
                  >
                    Sync to {form.dobCategory}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* FIDE ID & Rating Row */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 4 }}>
                <Award size={14} color="var(--accent-purple)" />
                FIDE ID:
              </label>
              <input
                type="text"
                value={form.Fide_No}
                onChange={e => handleChange('Fide_No', e.target.value)}
                placeholder="e.g. 9931234"
                className="cell-input font-mono"
                style={{ width: '100%', padding: '8px 10px' }}
              />
            </div>

            <div>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-main)', display: 'block', marginBottom: 4 }}>
                FIDE Rating:
              </label>
              <input
                type="text"
                value={form.Rtg_Int}
                onChange={e => handleChange('Rtg_Int', e.target.value)}
                placeholder="e.g. 1450"
                className="cell-input font-mono"
                style={{ width: '100%', padding: '8px 10px' }}
              />
            </div>
          </div>
        </div>

        {/* Modal Actions Footer */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '14px 20px calc(14px + env(safe-area-inset-bottom, 16px))',
          borderTop: '1px solid var(--border-color)',
          background: 'var(--bg-secondary)',
        }}>
          <button
            type="button"
            onClick={handleDelete}
            style={{
              padding: '10px 14px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--accent-rose-light)',
              color: 'var(--accent-rose-dark)',
              border: '1px solid var(--accent-rose-border)',
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 13,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <Trash2 size={16} />
            Delete
          </button>

          <button
            type="button"
            onClick={handleSave}
            style={{
              flex: 1,
              padding: '10px 18px',
              borderRadius: 'var(--radius-md)',
              background: 'linear-gradient(135deg, #d97706 0%, #b45309 100%)',
              color: '#ffffff',
              border: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              fontSize: 13,
              fontWeight: 700,
              boxShadow: '0 4px 12px rgba(217, 119, 6, 0.25)',
              cursor: 'pointer',
            }}
          >
            <Check size={16} strokeWidth={2.5} />
            Save Changes
          </button>
        </div>
      </div>
    </div>
  );
};
