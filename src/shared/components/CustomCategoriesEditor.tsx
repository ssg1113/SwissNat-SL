import React, { useState } from 'react';
import { Plus, ClipboardPaste, X, Sparkles, Trash2, AlertCircle, CheckCircle2 } from 'lucide-react';
import type { CustomAgeCategory, CustomCategoryGender } from '../../core/types';
import {
  parseCustomCategoriesFromText,
  createCustomAgeCategory,
  sortAndDedupeCustomCategories,
  getCustomCategoryClubPreview,
} from '../../core/ageValidator';

export interface CustomCategoriesEditorProps {
  categories: CustomAgeCategory[];
  onChange: (next: CustomAgeCategory[]) => void;
  compact?: boolean;
}

export const CustomCategoriesEditor: React.FC<CustomCategoriesEditorProps> = ({
  categories,
  onChange,
  compact = false,
}) => {
  const [inputMode, setInputMode] = useState<'paste' | 'single'>('paste');
  const [pasteText, setPasteText] = useState('');
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'warn'; msg: string } | null>(null);

  // Single-category builder state
  const [catType, setCatType] = useState<'under' | 'over' | 'open'>('under');
  const [catAge, setCatAge] = useState<string>('15');
  const [catGender, setCatGender] = useState<CustomCategoryGender>('both');

  const showFeedback = (kind: 'success' | 'warn', msg: string) => {
    setFeedback({ kind, msg });
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleExtractFromPaste = (replaceExisting = false) => {
    const parsed = parseCustomCategoriesFromText(pasteText);
    if (parsed.length === 0) {
      showFeedback(
        'warn',
        'No age categories detected. Try examples like "Under 06, U08, U10, U15, Over 15 Open" or "6, 8, 10, 12, 15".'
      );
      return;
    }

    const next = replaceExisting
      ? parsed
      : sortAndDedupeCustomCategories([...categories, ...parsed]);

    onChange(next);
    setPasteText('');
    showFeedback(
      'success',
      replaceExisting
        ? `Replaced list with ${parsed.length} extracted ${parsed.length === 1 ? 'category' : 'categories'}.`
        : `Added ${parsed.length} ${parsed.length === 1 ? 'category' : 'categories'} (total: ${next.length}).`
    );
  };

  const handleAddSingle = () => {
    if (catType !== 'open') {
      const parsedAge = parseInt(catAge, 10);
      const minAge = catType === 'under' ? 4 : 5;
      const maxAge = catType === 'under' ? 25 : 80;
      if (isNaN(parsedAge) || parsedAge < minAge || parsedAge > maxAge) {
        showFeedback('warn', `Enter a valid age between ${minAge} and ${maxAge}.`);
        return;
      }
      const item = createCustomAgeCategory(catType, parsedAge, catGender);
      const next = sortAndDedupeCustomCategories([...categories, item]);
      onChange(next);
      showFeedback('success', `Added "${item.label}" (${getCustomCategoryClubPreview(item)}).`);
      return;
    }

    const openItem = createCustomAgeCategory(
      'open',
      0,
      catGender,
      catGender === 'girls' ? 'Open Girls' : 'Open Category'
    );
    const next = sortAndDedupeCustomCategories([...categories, openItem]);
    onChange(next);
    showFeedback('success', `Added "${openItem.label}" (${getCustomCategoryClubPreview(openItem)}).`);
  };

  const handleRemove = (id: string) => {
    onChange(categories.filter(c => c.id !== id));
  };

  const handleClearAll = () => {
    onChange([]);
    setFeedback(null);
  };

  const applyQuickTemplate = (items: CustomAgeCategory[], title: string) => {
    onChange(sortAndDedupeCustomCategories(items));
    showFeedback('success', `Loaded ${title} (${items.length} categories).`);
  };

  return (
    <div
      style={{
        marginTop: compact ? 10 : 12,
        padding: compact ? '12px' : '14px 16px',
        borderRadius: 'var(--radius-md)',
        background: 'var(--bg-card)',
        border: categories.length > 0 ? '1px solid var(--accent-gold-border)' : '1.5px dashed var(--accent-gold)',
      }}
    >
      {/* Mode Switcher Tabs + Clear Button */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexWrap: 'wrap',
          marginBottom: 10,
        }}
      >
        <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setInputMode('paste')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '5px 10px',
              fontSize: 11.5,
              fontWeight: 700,
              borderRadius: 'var(--radius-sm)',
              background: inputMode === 'paste' ? 'var(--accent-cyan)' : 'var(--bg-secondary)',
              color: inputMode === 'paste' ? '#ffffff' : 'var(--text-muted)',
              border: '1px solid ' + (inputMode === 'paste' ? 'var(--accent-cyan)' : 'var(--border-color)'),
              cursor: 'pointer',
            }}
          >
            <ClipboardPaste size={12} />
            Paste Unorganized Text
          </button>

          <button
            type="button"
            onClick={() => setInputMode('single')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '5px 10px',
              fontSize: 11.5,
              fontWeight: 700,
              borderRadius: 'var(--radius-sm)',
              background: inputMode === 'single' ? 'var(--accent-cyan)' : 'var(--bg-secondary)',
              color: inputMode === 'single' ? '#ffffff' : 'var(--text-muted)',
              border: '1px solid ' + (inputMode === 'single' ? 'var(--accent-cyan)' : 'var(--border-color)'),
              cursor: 'pointer',
            }}
          >
            <Plus size={12} />
            Add One by One
          </button>
        </div>

        {categories.length > 0 && (
          <button
            type="button"
            onClick={handleClearAll}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '4px 8px',
              fontSize: 11,
              fontWeight: 700,
              borderRadius: 'var(--radius-sm)',
              background: 'var(--accent-rose-light)',
              color: 'var(--accent-rose-dark)',
              border: '1px solid var(--accent-rose-border)',
              cursor: 'pointer',
            }}
          >
            <Trash2 size={11} />
            Clear All
          </button>
        )}
      </div>

      {/* Mode 1: Copy-Paste Unorganized Text */}
      {inputMode === 'paste' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <textarea
            rows={compact ? 3 : 3}
            value={pasteText}
            onChange={e => setPasteText(e.target.value)}
            placeholder={
              'Paste messy text from WhatsApp, PDF, or Google Form...\nExample: Under 06 (Born 2020+), U08, U10, U12, U15, Over 15 Open\nor: 6, 8, 10, 12, 15'
            }
            style={{
              width: '100%',
              padding: '8px 10px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-secondary)',
              color: 'var(--text-main)',
              fontSize: compact ? 13 : 12,
              fontFamily: 'var(--font-mono)',
              lineHeight: 1.45,
              resize: 'vertical',
              boxSizing: 'border-box',
            }}
          />

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => handleExtractFromPaste(false)}
              disabled={!pasteText.trim()}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                padding: '6px 12px',
                fontSize: 11.5,
                fontWeight: 700,
                borderRadius: 'var(--radius-sm)',
                background: pasteText.trim() ? 'var(--accent-emerald)' : 'var(--border-color)',
                color: '#ffffff',
                cursor: pasteText.trim() ? 'pointer' : 'not-allowed',
              }}
            >
              <Sparkles size={12} />
              Extract &amp; Add
            </button>

            {categories.length > 0 && (
              <button
                type="button"
                onClick={() => handleExtractFromPaste(true)}
                disabled={!pasteText.trim()}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '6px 10px',
                  fontSize: 11.5,
                  fontWeight: 700,
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-secondary)',
                  color: pasteText.trim() ? 'var(--text-main)' : 'var(--text-dim)',
                  border: '1px solid var(--border-color)',
                  cursor: pasteText.trim() ? 'pointer' : 'not-allowed',
                }}
              >
                Replace Existing
              </button>
            )}
          </div>
        </div>
      )}

      {/* Mode 2: Add One by One */}
      {inputMode === 'single' && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
          }}
        >
          <select
            aria-label="Category Type"
            value={catType}
            onChange={e => setCatType(e.target.value as 'under' | 'over' | 'open')}
            style={{
              padding: '6px 9px',
              fontSize: 12,
              fontWeight: 700,
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-secondary)',
              color: 'var(--text-main)',
            }}
          >
            <option value="under">Under</option>
            <option value="over">Over</option>
            <option value="open">Open</option>
          </select>

          {catType !== 'open' && (
            <input
              aria-label="Age Limit"
              type="number"
              min={catType === 'under' ? 4 : 5}
              max={catType === 'under' ? 25 : 80}
              value={catAge}
              onChange={e => setCatAge(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddSingle();
                }
              }}
              placeholder="Age"
              style={{
                width: 68,
                padding: '6px 8px',
                fontSize: 12.5,
                fontWeight: 700,
                fontFamily: 'var(--font-mono)',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-secondary)',
                color: 'var(--text-main)',
                textAlign: 'center',
              }}
            />
          )}

          <select
            aria-label="Category Gender"
            value={catGender}
            onChange={e => setCatGender(e.target.value as CustomCategoryGender)}
            style={{
              padding: '6px 9px',
              fontSize: 12,
              fontWeight: 700,
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-color)',
              background: 'var(--bg-secondary)',
              color: 'var(--text-main)',
            }}
          >
            <option value="both">Boys &amp; Girls (Auto-Split)</option>
            <option value="boys">{catType === 'over' || catType === 'open' ? 'Open (Mixed)' : 'Boys / Open'}</option>
            <option value="girls">Girls Only</option>
          </select>

          <button
            type="button"
            onClick={handleAddSingle}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '6px 12px',
              fontSize: 12,
              fontWeight: 700,
              borderRadius: 'var(--radius-sm)',
              background: 'var(--accent-gold)',
              color: '#ffffff',
              cursor: 'pointer',
            }}
          >
            <Plus size={13} />
            Add
          </button>
        </div>
      )}

      {/* Quick Starter Templates when empty */}
      {categories.length === 0 && (
        <div
          style={{
            marginTop: 10,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            flexWrap: 'wrap',
            fontSize: 11,
            color: 'var(--text-dim)',
          }}
        >
          <span style={{ fontWeight: 700 }}>Quick load:</span>
          <button
            type="button"
            onClick={() =>
              applyQuickTemplate(
                [
                  createCustomAgeCategory('under', 6, 'both'),
                  createCustomAgeCategory('under', 8, 'both'),
                  createCustomAgeCategory('under', 10, 'both'),
                  createCustomAgeCategory('under', 12, 'both'),
                  createCustomAgeCategory('under', 15, 'both'),
                  createCustomAgeCategory('open', 0, 'boys', 'Open Category'),
                ],
                'Youth + U15 + Open'
              )
            }
            style={{
              padding: '3px 8px',
              fontSize: 10.5,
              fontWeight: 700,
              borderRadius: 'var(--radius-sm)',
              background: 'var(--bg-secondary)',
              color: 'var(--text-main)',
              border: '1px solid var(--border-color)',
              cursor: 'pointer',
            }}
          >
            U06, U08, U10, U12, U15, Open
          </button>
          <button
            type="button"
            onClick={() =>
              applyQuickTemplate(
                [6, 8, 10, 12, 14, 16, 18, 20].map(a => createCustomAgeCategory('under', a, 'both')),
                'Standard Even U06–U20'
              )
            }
            style={{
              padding: '3px 8px',
              fontSize: 10.5,
              fontWeight: 700,
              borderRadius: 'var(--radius-sm)',
              background: 'var(--bg-secondary)',
              color: 'var(--text-main)',
              border: '1px solid var(--border-color)',
              cursor: 'pointer',
            }}
          >
            U06–U20 (Even)
          </button>
          <button
            type="button"
            onClick={() =>
              applyQuickTemplate(
                [7, 9, 11, 13, 15, 17, 19].map(a => createCustomAgeCategory('under', a, 'both')),
                'Schools Odd U07–U19'
              )
            }
            style={{
              padding: '3px 8px',
              fontSize: 10.5,
              fontWeight: 700,
              borderRadius: 'var(--radius-sm)',
              background: 'var(--bg-secondary)',
              color: 'var(--text-main)',
              border: '1px solid var(--border-color)',
              cursor: 'pointer',
            }}
          >
            U07–U19 (Odd)
          </button>
        </div>
      )}

      {/* Feedback Banner */}
      {feedback && (
        <div
          style={{
            marginTop: 8,
            padding: '6px 10px',
            borderRadius: 'var(--radius-sm)',
            background: feedback.kind === 'success' ? 'var(--accent-emerald-light)' : '#fffbeb',
            border: `1px solid ${feedback.kind === 'success' ? 'var(--accent-emerald-border)' : '#fde68a'}`,
            color: feedback.kind === 'success' ? 'var(--accent-emerald-dark)' : '#92400e',
            fontSize: 11.5,
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          {feedback.kind === 'success' ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}
          <span>{feedback.msg}</span>
        </div>
      )}

      {/* Active Custom Category Chips */}
      {categories.length > 0 && (
        <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border-color)' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 6 }}>
            Active Custom Categories ({categories.length}):
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {categories.map(cat => {
              const clubPreview = getCustomCategoryClubPreview(cat);
              return (
                <span
                  key={cat.id}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 8px 4px 10px',
                    borderRadius: 'var(--radius-full)',
                    background: 'var(--bg-secondary)',
                    border: '1px solid var(--accent-gold-border)',
                    fontSize: 11.5,
                    fontWeight: 700,
                    color: 'var(--text-main)',
                  }}
                >
                  <span>{cat.label}</span>
                  {cat.gender === 'both' && (
                    <span style={{ fontSize: 10, color: 'var(--text-dim)', fontWeight: 600 }}>
                      (B&amp;G)
                    </span>
                  )}
                  {clubPreview && (
                    <span
                      style={{
                        fontSize: 10,
                        fontWeight: 800,
                        fontFamily: 'var(--font-mono)',
                        padding: '1px 5px',
                        borderRadius: 4,
                        background: '#fef3c7',
                        color: '#92400e',
                        border: '1px solid #fde68a',
                      }}
                    >
                      {clubPreview}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRemove(cat.id)}
                    aria-label={`Remove ${cat.label}`}
                    style={{
                      width: 16,
                      height: 16,
                      borderRadius: '50%',
                      background: 'transparent',
                      color: 'var(--text-dim)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: 0,
                      cursor: 'pointer',
                    }}
                  >
                    <X size={12} />
                  </button>
                </span>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
