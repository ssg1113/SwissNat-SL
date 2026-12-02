import { describe, it, expect } from 'vitest';
import {
  parseCategoryString,
  getAgeDetailsFromBirthday,
  getNaturalCategoryForAge,
  detectTournamentYear,
  validatePlayerAge,
} from './ageValidator';
import { sanitizePlayerRow, recalculateRecordFlags, autoDetectColumns } from './sanitizer';
import type { RawPlayerRow } from './types';

describe('Chess Age Category & Birthday Validation (Jan 1st Rule)', () => {
  const TOURNAMENT_YEAR = 2026;

  describe('parseCategoryString', () => {
    it('parses Under categories correctly', () => {
      const u8 = parseCategoryString('Under 08 Boys');
      expect(u8.type).toBe('under');
      expect(u8.age).toBe(8);
      expect(u8.isGirl).toBe(false);

      const u10g = parseCategoryString('Under 10 Girls - Rapid Event Only');
      expect(u10g.type).toBe('under');
      expect(u10g.age).toBe(10);
      expect(u10g.isGirl).toBe(true);
      expect(u10g.eventDigit).toBe('2');
    });

    it('parses Over categories correctly', () => {
      const o13 = parseCategoryString('Over 13 Open');
      expect(o13.type).toBe('over');
      expect(o13.age).toBe(13);
      expect(o13.isGirl).toBe(false);

      const o11g = parseCategoryString('Over 11 Girls - Blitz Event Only');
      expect(o11g.type).toBe('over');
      expect(o11g.age).toBe(11);
      expect(o11g.isGirl).toBe(true);
      expect(o11g.eventDigit).toBe('1');
    });

    it('parses Open category correctly', () => {
      const open = parseCategoryString('Open Category');
      expect(open.type).toBe('open');
      expect(open.isGirl).toBe(false);
    });
  });

  describe('getAgeDetailsFromBirthday', () => {
    it('computes age as of Jan 1st for born May 12, 2016 in year 2026', () => {
      const details = getAgeDetailsFromBirthday('20160512', TOURNAMENT_YEAR);
      expect(details).not.toBeNull();
      expect(details?.turningAge).toBe(10);
      expect(details?.ageOnJan1).toBe(9); // Haven't turned 10 on Jan 1st
    });

    it('computes age as of Jan 1st for born Jan 1, 2016 in year 2026', () => {
      const details = getAgeDetailsFromBirthday('20160101', TOURNAMENT_YEAR);
      expect(details).not.toBeNull();
      expect(details?.turningAge).toBe(10);
      expect(details?.ageOnJan1).toBe(10); // Turns 10 ON Jan 1st
    });

    it('returns null for invalid birthdays', () => {
      expect(getAgeDetailsFromBirthday('invalid', TOURNAMENT_YEAR)).toBeNull();
      expect(getAgeDetailsFromBirthday('', TOURNAMENT_YEAR)).toBeNull();
    });
  });

  describe('getNaturalCategoryForAge', () => {
    it('assigns Under 06 for turning age <= 6', () => {
      expect(getNaturalCategoryForAge(6, '').category).toBe('Under 06 Boys');
      expect(getNaturalCategoryForAge(6, '').clubnumber).toBe('61');
      expect(getNaturalCategoryForAge(6, 'f').clubnumber).toBe('62');
    });

    it('assigns Under 08 for turning age 7 or 8', () => {
      expect(getNaturalCategoryForAge(7, '').clubnumber).toBe('81');
      expect(getNaturalCategoryForAge(8, '').clubnumber).toBe('81');
      expect(getNaturalCategoryForAge(8, 'f').clubnumber).toBe('82');
    });

    it('assigns Under 10 for turning age 9 or 10', () => {
      expect(getNaturalCategoryForAge(9, '').clubnumber).toBe('101');
      expect(getNaturalCategoryForAge(10, '').clubnumber).toBe('101');
      expect(getNaturalCategoryForAge(10, 'f').clubnumber).toBe('102');
    });

    it('assigns Over category if available in tournamentCategories', () => {
      const categories = ['Under 08 Boys', 'Under 10 Boys', 'Over 13 Open'];
      const res = getNaturalCategoryForAge(15, '', '', categories);
      expect(res.category).toBe('Over 13 Open');
      expect(res.clubnumber).toBe('214'); // 200 + 13 + 1
    });

    it('preserves event suffix in natural category', () => {
      const res = getNaturalCategoryForAge(10, '', 'Rapid Event Only');
      expect(res.category).toBe('Under 10 Boys - Rapid Event Only');
      expect(res.clubnumber).toBe('1012');
    });
  });

  describe('validatePlayerAge', () => {
    it('validates legitimate Under 10 player (turning 10 in 2026)', () => {
      const res = validatePlayerAge('Under 10 Boys', '20160512', '', TOURNAMENT_YEAR);
      expect(res.isValid).toBe(true);
      expect(res.hasMismatch).toBe(false);
      expect(res.isOverAge).toBe(false);
      expect(res.inputClubNumber).toBe('101');
      expect(res.expectedClubNumber).toBe('101');
    });

    it('flags strictly OVER-AGE player (turning 11 in 2026 playing in Under 10)', () => {
      // Born March 25, 2015 -> turns 11 in 2026
      const res = validatePlayerAge('Under 10 Boys', '20150325', '', TOURNAMENT_YEAR);
      expect(res.isValid).toBe(false);
      expect(res.hasMismatch).toBe(true);
      expect(res.isOverAge).toBe(true);
      expect(res.inputClubNumber).toBe('101');
      expect(res.expectedClubNumber).toBe('121'); // Eligible for Under 12
      expect(res.reason).toContain('Over-age for Under 10 Boys');
    });

    it('flags playing up (turning 8 in 2026 playing in Under 12)', () => {
      // Born Nov 14, 2018 -> turns 8 in 2026 (Under 08)
      const res = validatePlayerAge('Under 12 Boys', '20181114', '', TOURNAMENT_YEAR);
      expect(res.isValid).toBe(true); // Playing up is legal in chess
      expect(res.hasMismatch).toBe(true); // But input and DOB club numbers differ!
      expect(res.isOverAge).toBe(false);
      expect(res.inputClubNumber).toBe('121');
      expect(res.expectedClubNumber).toBe('81');
      expect(res.reason).toContain('Playing in higher category');
    });

    it('validates legitimate Over 13 player (turning 16 in 2026)', () => {
      const res = validatePlayerAge('Over 13 Open', '20100415', '', TOURNAMENT_YEAR);
      expect(res.isValid).toBe(true);
      expect(res.hasMismatch).toBe(false);
      expect(res.isUnderAgeForOverCategory).toBe(false);
      expect(res.inputClubNumber).toBe('214'); // 200 + 13 + 1
    });

    it('flags UNDER-AGE player in Over 13 category (turning 8 in 2026)', () => {
      const res = validatePlayerAge('Over 13 Open', '20181114', '', TOURNAMENT_YEAR);
      expect(res.isValid).toBe(false);
      expect(res.hasMismatch).toBe(true);
      expect(res.isUnderAgeForOverCategory).toBe(true);
      expect(res.inputClubNumber).toBe('214');
      expect(res.expectedClubNumber).toBe('81');
      expect(res.reason).toContain('Under-age for Over 13 Open');
    });

    it('allows all ages in Open Category', () => {
      const res = validatePlayerAge('Open Category', '20140620', '', TOURNAMENT_YEAR);
      expect(res.isValid).toBe(true);
      expect(res.hasMismatch).toBe(false);
      expect(res.inputClubNumber).toBe('1');
    });

    it('auto-assigns club number from birthday when category input is blank', () => {
      const res = validatePlayerAge('', '20160512', '', TOURNAMENT_YEAR);
      expect(res.isValid).toBe(true);
      expect(res.hasMismatch).toBe(false);
      expect(res.expectedCategory).toBe('Under 10 Boys');
      expect(res.expectedClubNumber).toBe('101');
      expect(res.inputClubNumber).toBe('101');
    });

    it('flags gender mismatch (Male player in Girls division)', () => {
      const res = validatePlayerAge('Under 10 Girls', '20160512', '', TOURNAMENT_YEAR);
      expect(res.hasMismatch).toBe(true);
      expect(res.isGenderMismatch).toBe(true);
    });
  });

  describe('detectTournamentYear', () => {
    it('detects year from explicit category string "Under 10 Open (2016 & 2017)"', () => {
      const rows = [{ Category: 'Under 10 Open (2016 & 2017)' }];
      expect(detectTournamentYear(rows)).toBe(2026);
    });

    it('detects year from explicit category string "Under 08 Boys (2018)"', () => {
      const rows = [{ Category: 'Under 08 Boys (2018)' }];
      expect(detectTournamentYear(rows)).toBe(2026);
    });
  });

  describe('sanitizePlayerRow integration', () => {
    const mapping = autoDetectColumns(['Name', 'Category', 'Gender', 'Birthday']);

    it('assigns club number from category and validates matching birthday', () => {
      const row: RawPlayerRow = {
        'Name': 'K G Banuja',
        'Category': 'Under 10 Boys',
        'Gender': 'Boys',
        'Birthday': '05/12/2016',
      };
      const record = sanitizePlayerRow(row, 0, mapping, 'surname_first', TOURNAMENT_YEAR);
      expect(record.Clubnumber).toBe('101');
      expect(record.dobClubnumber).toBe('101');
      expect(record.flags.some(f => f.includes('Age Mismatch') || f.includes('Over-age'))).toBe(false);
    });

    it('highlights over-age mismatch and adds flag', () => {
      const row: RawPlayerRow = {
        'Name': 'K G Banuja',
        'Category': 'Under 08 Boys',
        'Gender': 'Boys',
        'Birthday': '05/12/2016', // Turning 10 in 2026 -> Over-age for Under 08!
      };
      const record = sanitizePlayerRow(row, 0, mapping, 'surname_first', TOURNAMENT_YEAR);
      // Club number is assigned from input (preserving previous logic)
      expect(record.Clubnumber).toBe('81');
      // But DOB club number is also calculated
      expect(record.dobClubnumber).toBe('101');
      expect(record.dobCategory).toBe('Under 10 Boys');
      expect(record.isOverAge).toBe(true);
      expect(record.flags.some(f => f.includes('Over-age'))).toBe(true);
    });

    it('auto-assigns club number and category from birthday when category is empty', () => {
      const row: RawPlayerRow = {
        'Name': 'Sahan Perera',
        'Category': '',
        'Gender': 'Boys',
        'Birthday': '05/12/2016',
      };
      const record = sanitizePlayerRow(row, 0, mapping, 'surname_first', TOURNAMENT_YEAR);
      expect(record.Clubnumber).toBe('101');
      expect(record.Category).toBe('Under 10 Boys');
      expect(record.flags.some(f => f.includes('Age Mismatch'))).toBe(false);
    });

    it('dynamically recalculates flags when arbiter updates record', () => {
      const row: RawPlayerRow = {
        'Name': 'K G Banuja',
        'Category': 'Under 08 Boys',
        'Gender': 'Boys',
        'Birthday': '05/12/2016', // Over-age for U8
      };
      const record = sanitizePlayerRow(row, 0, mapping, 'surname_first', TOURNAMENT_YEAR);
      expect(record.flags.some(f => f.includes('Over-age'))).toBe(true);

      // Arbiter corrects Category to Under 10 Boys
      record.Category = 'Under 10 Boys';
      record.Clubnumber = '101';
      const updatedFlags = recalculateRecordFlags(record, TOURNAMENT_YEAR);
      expect(updatedFlags.some(f => f.includes('Over-age'))).toBe(false);
    });
  });
});
