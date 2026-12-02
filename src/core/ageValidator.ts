/**
 * SwissNat SL - Chess Age Category, Cutoff Date & Birthday Validator
 *
 * Supports both:
 * 1. User-specified Cutoff Date:
 *    Age = Cutoff Date - Player's Birthday
 *    - Player is eligible for "Under X" if their exact age on the cutoff date
 *      is <= X years, 0 months, 0 days (e.g., 10y 0m 0d fits Under 10; 10y 0m 1d moves to next group).
 *    - When Cutoff Date is YYYY-01-01, this is 100% identical to the official FIDE / CFSL Jan 1st rule.
 *
 * 2. Configurable Age Group Presets:
 *    - Even brackets (FIDE / CFSL standard): Under 06, 08, 10, 12, 14, 16, 18, 20, Open
 *    - Odd brackets (Sri Lanka Schools / Team standard): Under 07, 09, 11, 13, 15, 17, 19, Open
 *    - Auto-detection from imported sheet categories
 *
 * 3. Individual & Team Event Club Numbers (Swiss-Manager max 4 digits):
 *    - Individual: Under X Boys/Open -> ${X}1, Girls -> ${X}2 (+ optional Blitz/Rapid/Both digit)
 *    - Team: Division prefix * 100 + team sequence (e.g. U15 Boys -> 1501, 1502...; U15 Girls -> 6501, 6502...)
 */

import { getClubNumberForCategory } from './sanitizer';
import type { AgeGroupPreset } from './types';

export interface CategoryInfo {
  type: 'under' | 'over' | 'open';
  age: number;
  isGirl: boolean;
  eventDigit: string;
  rawEventText: string;
}

export interface CutoffAgeDetails {
  birthYear: number;
  birthMonth: number;
  birthDay: number;
  cutoffDate: string; // Normalized YYYY-MM-DD
  cutoffYear: number;
  cutoffMonth: number;
  cutoffDay: number;
  /** Completed full years as of the cutoff date (Age = Cutoff Date - Birthday) */
  years: number;
  /** Remaining months (0-11) after completed years */
  months: number;
  /** Remaining days (0-30) after completed months */
  days: number;
  /**
   * Effective Under-X integer age threshold:
   * - If exact age on cutoff date is Y years, 0 months, 0 days -> Y (eligible for Under Y)
   * - If exact age on cutoff date is Y years + (>=1 day) -> Y + 1 (eligible for Under Y+1 or higher)
   * When cutoffDate is YYYY-01-01, effectiveAge === YYYY - birthYear (turningAge).
   */
  effectiveAge: number;
  /** Alias for effectiveAge (maintained for FIDE Jan 1st compatibility) */
  turningAge: number;
  /** Completed years on cutoff date (alias for years, maintained for compatibility) */
  ageOnJan1: number;
  /** Compact human-readable age string, e.g. "9y 7m" */
  shortLabel: string;
  /** Full human-readable age string, e.g. "9y 7m 20d" */
  fullLabel: string;
}

export interface AgeValidationResult {
  isValid: boolean;
  hasMismatch: boolean;
  isOverAge: boolean;
  isUnderAgeForOverCategory: boolean;
  isGenderMismatch: boolean;
  turningAge: number | null;
  ageOnJan1: number | null;
  calculatedAgeYears: number | null;
  calculatedAgeLabel: string;
  calculatedAgeFull: string;
  effectiveAge: number | null;
  cutoffDate: string;
  expectedCategory: string;
  expectedClubNumber: string;
  inputClubNumber: string;
  reason?: string;
}

export const EVEN_AGE_BRACKETS = [6, 8, 10, 12, 14, 16, 18, 20] as const;
export const ODD_AGE_BRACKETS = [7, 9, 11, 13, 15, 17, 19] as const;

/**
 * Parses a date string (YYYY-MM-DD, YYYYMMDD, YYYY/MM/DD, MM/DD/YYYY, DD/MM/YYYY) into calendar parts.
 */
export function parseDateParts(dateStr: string): {
  year: number;
  month: number;
  day: number;
  iso: string;
} | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const trimmed = dateStr.trim().split('T')[0].trim();
  if (!trimmed) return null;

  let year = 0;
  let month = 0;
  let day = 0;

  if (/^\d{8}$/.test(trimmed)) {
    year = parseInt(trimmed.substring(0, 4), 10);
    month = parseInt(trimmed.substring(4, 6), 10);
    day = parseInt(trimmed.substring(6, 8), 10);
  } else {
    const normalized = trimmed.replace(/[.-]/g, '/');
    const parts = normalized.split('/');
    if (parts.length === 3) {
      if (parts[0].length === 4) {
        year = parseInt(parts[0], 10);
        month = parseInt(parts[1], 10);
        day = parseInt(parts[2], 10);
      } else if (parts[2].length === 4) {
        year = parseInt(parts[2], 10);
        const p0 = parseInt(parts[0], 10);
        const p1 = parseInt(parts[1], 10);
        if (p0 > 12) {
          day = p0;
          month = p1;
        } else {
          month = p0;
          day = p1;
        }
      }
    }
  }

  if (isNaN(year) || year < 1900 || year > 2100) return null;
  if (isNaN(month) || month < 1 || month > 12) return null;
  const maxDaysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (isNaN(day) || day < 1 || day > maxDaysInMonth) return null;

  const iso = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { year, month, day, iso };
}

/**
 * Normalizes a cutoff date input (ISO string, YYYYMMDD, or tournament year number) to YYYY-MM-DD.
 * Defaults to January 1st of the current year if omitted or invalid.
 */
export function normalizeCutoffDate(cutoffDateOrYear?: string | number): string {
  if (typeof cutoffDateOrYear === 'number' && !isNaN(cutoffDateOrYear) && cutoffDateOrYear >= 1990 && cutoffDateOrYear <= 2100) {
    return `${cutoffDateOrYear}-01-01`;
  }
  if (typeof cutoffDateOrYear === 'string') {
    const trimmed = cutoffDateOrYear.trim();
    if (/^\d{4}$/.test(trimmed)) {
      return `${trimmed}-01-01`;
    }
    const parsed = parseDateParts(trimmed);
    if (parsed) return parsed.iso;
  }
  return `${new Date().getFullYear()}-01-01`;
}

/**
 * Extracts event digit from text (Blitz: 1, Rapid: 2, Both: 3)
 */
export function extractEventDigit(text: string): string {
  const lower = (text || '').toLowerCase();
  const isBlitz = lower.includes('blitz') || lower.includes('බ්ලිට්ස්');
  const isRapid = lower.includes('rapid') || lower.includes('රැපිඩ්') || lower.includes('රැපිට්');
  const isBoth = /\bboth\b/.test(lower) || lower.includes('දෙකම') || lower.includes('දෙකටම');
  if (isBoth || (isBlitz && isRapid)) return '3';
  if (isBlitz) return '1';
  if (isRapid) return '2';
  return '';
}

/**
 * Extracts event suffix text (e.g. "Rapid Event Only", "Blitz & Rapid")
 */
export function extractEventSuffix(text: string): string {
  if (!text) return '';
  if (text.includes(' - ')) {
    const parts = text.split(' - ');
    return parts.slice(1).join(' - ').trim();
  }
  const match = text.match(/(?:-|\()\s*(blitz.*|rapid.*|both.*|බ්ලිට්ස්.*|රැපිඩ්.*)\)?/i);
  return match ? match[1].replace(/[()]/g, '').trim() : '';
}

/**
 * Parses age category string to extract type (under/over/open), age limit, gender, and event
 */
export function parseCategoryString(categoryStr: string, genderHint?: string): CategoryInfo {
  const raw = String(categoryStr || '').trim();
  const lower = raw.toLowerCase();
  const genderLower = String(genderHint || '').toLowerCase();

  const isGirl =
    lower.includes('girl') ||
    lower.includes('female') ||
    lower.includes('බාලිකා') ||
    lower.includes('ගැහැණු') ||
    lower.includes('කාන්තා') ||
    /\b(g|f)\b/i.test(lower) ||
    lower.endsWith('g') ||
    genderLower === 'f' ||
    genderLower.includes('girl') ||
    genderLower.includes('female') ||
    genderLower.includes('බාලිකා');

  const eventDigit = extractEventDigit(lower);
  const rawEventText = extractEventSuffix(raw);

  // 1. Over categories (e.g. Over 11 Open, Over 13 Boys, Over 11)
  const isOver = lower.includes('over') || lower.includes('ඉහළ') || lower.includes('වැඩි') || /\bo\s*\d+/i.test(lower);
  if (isOver) {
    const overMatch =
      lower.match(/(?:over|ඉහළ|වැඩි|o)[\s-_]*0?(\d+)/i) ||
      lower.match(/0?(\d+)[\s-_]*(?:over|ඉහළ|වැඩි)/i) ||
      lower.match(/\b0?(\d+)\b/);
    const age = overMatch ? parseInt(overMatch[1], 10) : 11;
    return { type: 'over', age, isGirl, eventDigit, rawEventText };
  }

  // 2. Under categories (e.g. Under 06 Boys, Under 10 Girls, U-12)
  const underMatch =
    lower.match(/(?:under|u|අවුරුදු)[\s-_]*0?(\d+)/i) ||
    lower.match(/0?(\d+)[\s-_]*(?:under|u|න්\s*පහළ|පහළ|අඩු)/i) ||
    lower.match(/\b0?(\d+)\b/);

  if (underMatch) {
    const age = parseInt(underMatch[1], 10);
    return { type: 'under', age, isGirl, rawEventText, eventDigit };
  }

  // 3. Open Category
  return { type: 'open', age: 0, isGirl, eventDigit, rawEventText };
}

/**
 * Calculates exact player age on a given cutoff date:
 *   Age = User's Cutoff Date - Player's Birthday
 *
 * Accepts birthday in YYYYMMDD (or standard date formats) and cutoffDateOrYear as YYYY-MM-DD or year integer.
 */
export function calculateAgeAtCutoff(
  birthday: string,
  cutoffDateOrYear?: string | number
): CutoffAgeDetails | null {
  if (!birthday || typeof birthday !== 'string') return null;
  const cleanedBday = birthday.replace(/\D/g, '');
  let bParts: { year: number; month: number; day: number } | null = null;

  if (cleanedBday.length === 8) {
    const birthYear = parseInt(cleanedBday.substring(0, 4), 10);
    const birthMonth = parseInt(cleanedBday.substring(4, 6), 10);
    const birthDay = parseInt(cleanedBday.substring(6, 8), 10);
    if (
      !isNaN(birthYear) &&
      birthYear >= 1920 &&
      !isNaN(birthMonth) &&
      birthMonth >= 1 &&
      birthMonth <= 12 &&
      !isNaN(birthDay) &&
      birthDay >= 1 &&
      birthDay <= 31
    ) {
      bParts = { year: birthYear, month: birthMonth, day: birthDay };
    }
  } else {
    const parsed = parseDateParts(birthday);
    if (parsed && parsed.year >= 1920) {
      bParts = { year: parsed.year, month: parsed.month, day: parsed.day };
    }
  }

  if (!bParts) return null;

  const normalizedCutoff = normalizeCutoffDate(cutoffDateOrYear);
  const cParts = parseDateParts(normalizedCutoff);
  if (!cParts) return null;

  const { year: bY, month: bM, day: bD } = bParts;
  const { year: cY, month: cM, day: cD } = cParts;

  if (bY > cY + 1) return null;

  // Born after cutoff date
  const birthNum = bY * 10000 + bM * 100 + bD;
  const cutoffNum = cY * 10000 + cM * 100 + cD;
  if (birthNum > cutoffNum) {
    return {
      birthYear: bY,
      birthMonth: bM,
      birthDay: bD,
      cutoffDate: normalizedCutoff,
      cutoffYear: cY,
      cutoffMonth: cM,
      cutoffDay: cD,
      years: 0,
      months: 0,
      days: 0,
      effectiveAge: 0,
      turningAge: 0,
      ageOnJan1: 0,
      shortLabel: '0y 0m',
      fullLabel: '0y 0m 0d',
    };
  }

  // Exact calendar subtraction: Cutoff - Birthday
  let years = cY - bY;
  let months = cM - bM;
  let days = cD - bD;

  if (days < 0) {
    const prevMonthDays = new Date(Date.UTC(cY, cM - 1, 0)).getUTCDate();
    days += prevMonthDays;
    if (days < 0) days = 0; // Safety for Feb 29 -> March 1 edge case
    months -= 1;
  }
  if (months < 0) {
    months += 12;
    years -= 1;
  }

  // Determine exact Under-X integer threshold using direct anniversary comparison:
  // - Born AFTER (cM, cD) in calendar year: hasn't reached (cY - bY)-th birthday on cutoff -> effectiveAge = cY - bY
  // - Born ON (cM, cD): exact (cY - bY) years, 0m, 0d on cutoff -> effectiveAge = cY - bY (fits Under (cY - bY))
  // - Born BEFORE (cM, cD) in calendar year: already passed (cY - bY)-th birthday (>= 1 day over) -> effectiveAge = (cY - bY) + 1
  const rawYearDiff = cY - bY;
  let effectiveAge: number;
  if (bM > cM || (bM === cM && bD > cD)) {
    effectiveAge = rawYearDiff;
  } else if (bM === cM && bD === cD) {
    effectiveAge = rawYearDiff;
  } else {
    effectiveAge = rawYearDiff + 1;
  }

  const shortLabel = `${years}y ${months}m`;
  const fullLabel = `${years}y ${months}m ${days}d`;

  return {
    birthYear: bY,
    birthMonth: bM,
    birthDay: bD,
    cutoffDate: normalizedCutoff,
    cutoffYear: cY,
    cutoffMonth: cM,
    cutoffDay: cD,
    years,
    months,
    days,
    effectiveAge,
    turningAge: effectiveAge,
    ageOnJan1: years,
    shortLabel,
    fullLabel,
  };
}

/**
 * Legacy helper: computes age on cutoff date (defaults to Jan 1st of tournamentYear when a year number is passed).
 * Birthday must be in YYYYMMDD format.
 */
export function getAgeDetailsFromBirthday(
  birthday: string,
  tournamentYearOrCutoff: number | string
): {
  birthYear: number;
  birthMonth: number;
  birthDay: number;
  turningAge: number;
  ageOnJan1: number;
  years: number;
  months: number;
  days: number;
  effectiveAge: number;
  shortLabel: string;
  fullLabel: string;
} | null {
  if (!birthday || typeof birthday !== 'string') return null;
  const cleaned = birthday.replace(/\D/g, '');
  if (cleaned.length !== 8) return null;
  return calculateAgeAtCutoff(cleaned, tournamentYearOrCutoff);
}

/**
 * Infers whether a list of category strings predominantly uses Even (U6..U20) or Odd (U7..U19) brackets.
 */
export function detectAgeGroupPreset(
  categories?: string[],
  fallback: 'even' | 'odd' = 'even'
): 'even' | 'odd' {
  if (!categories || categories.length === 0) return fallback;
  let evenVotes = 0;
  let oddVotes = 0;
  for (const cat of categories) {
    const parsed = parseCategoryString(cat);
    if (parsed.type === 'under' && parsed.age > 0) {
      if (parsed.age % 2 === 0) evenVotes++;
      else oddVotes++;
    }
  }
  if (oddVotes > evenVotes) return 'odd';
  if (evenVotes > oddVotes) return 'even';
  return fallback;
}

/**
 * Determines the natural age category and individual club number for a player given their effective age.
 * Supports Even (U6..U20), Odd (U7..U19), and Auto presets, plus tournament-specific categories.
 */
export function getNaturalCategoryForAge(
  effectiveAge: number,
  sex: string,
  eventText?: string,
  tournamentCategories?: string[],
  ageGroupPreset: AgeGroupPreset = 'auto',
  defaultFallbackPreset: 'even' | 'odd' = 'even'
): { category: string; clubnumber: string } {
  const isGirl = sex === 'f';
  const genderLabel = isGirl ? 'Girls' : 'Boys';

  const resolvedPreset: 'even' | 'odd' =
    ageGroupPreset === 'auto'
      ? detectAgeGroupPreset(tournamentCategories, defaultFallbackPreset)
      : ageGroupPreset;

  // If available tournament categories are known and we are in 'auto' mode (or matching existing sheet labels),
  // check if any category matches closely
  if (tournamentCategories && tournamentCategories.length > 0) {
    const underCategories: { age: number; original: string }[] = [];
    let hasOverCategory = false;
    let overCategoryAge = 0;
    let overCategoryOriginal = '';

    for (const cat of tournamentCategories) {
      const parsed = parseCategoryString(cat, sex);
      if (isGirl !== parsed.isGirl && !parsed.rawEventText && !cat.toLowerCase().includes('open')) {
        continue;
      }
      if (parsed.type === 'under') {
        underCategories.push({ age: parsed.age, original: cat });
      } else if (parsed.type === 'over') {
        hasOverCategory = true;
        overCategoryAge = parsed.age;
        overCategoryOriginal = cat;
      }
    }

    underCategories.sort((a, b) => a.age - b.age);

    // Match if the sheet category matches the resolved bracket parity (or 'auto') and is the immediate 2-year bracket
    const matchedUnder = underCategories.find(c => {
      if (c.age < effectiveAge) return false;
      if (ageGroupPreset !== 'auto' && (c.age % 2 === 0 ? 'even' : 'odd') !== resolvedPreset) {
        return false;
      }
      const minLowestBracket = resolvedPreset === 'odd' ? 7 : 6;
      return c.age <= minLowestBracket || c.age - effectiveAge <= 1;
    });

    if (matchedUnder) {
      return {
        category: matchedUnder.original,
        clubnumber: getClubNumberForCategory(matchedUnder.original, sex),
      };
    }

    // If player is older than Under brackets and an Over category exists in the tournament
    if (hasOverCategory && effectiveAge >= overCategoryAge) {
      const maxUnderInSheet = underCategories.length > 0 ? underCategories[underCategories.length - 1].age : 0;
      if (effectiveAge > maxUnderInSheet) {
        return {
          category: overCategoryOriginal,
          clubnumber: getClubNumberForCategory(overCategoryOriginal, sex),
        };
      }
    }
  }

  // Standard 2-year youth brackets (Even: U06..U20, Odd: U07..U19)
  const brackets = resolvedPreset === 'odd' ? ODD_AGE_BRACKETS : EVEN_AGE_BRACKETS;
  let baseAgeCategory = '';

  for (const maxBracketAge of brackets) {
    if (effectiveAge <= maxBracketAge) {
      const paddedAge = String(maxBracketAge).padStart(2, '0');
      baseAgeCategory = `Under ${paddedAge} ${genderLabel}`;
      break;
    }
  }

  if (!baseAgeCategory) {
    baseAgeCategory = isGirl ? 'Open Girls' : 'Open Category';
  }

  const fullCategory = eventText && !baseAgeCategory.includes(eventText)
    ? `${baseAgeCategory} - ${eventText}`
    : baseAgeCategory;

  const clubnumber = getClubNumberForCategory(fullCategory, sex);

  return { category: fullCategory, clubnumber };
}

/**
 * Computes a deterministic 1-2 digit division prefix (1..98) for Swiss-Manager Team Events,
 * so `prefix * 100 + teamSeq` produces a unique, human-readable 3-4 digit Clubnumber (<= 9999):
 * - Under X Boys/Open: X -> 601..2099 (e.g. U09 Boys -> 901..999, U15 Boys -> 1501..1599)
 * - Under X Girls: 50 + X -> 5601..7099 (e.g. U09 Girls -> 5901..5999, U15 Girls -> 6501..6599)
 * - Over X Boys/Open: 30 + X -> 4101..4999; Over X Girls: 80 + X -> 9101..9899
 * - Open Boys/Open: 25 -> 2501..2599; Open Girls: 75 -> 7501..7599
 */
export function getTeamDivisionPrefix(categoryStr: string, genderHint?: string): number {
  const parsed = parseCategoryString(categoryStr, genderHint);
  if (parsed.type === 'under' && parsed.age > 0) {
    const clampedAge = Math.max(4, Math.min(24, parsed.age));
    return parsed.isGirl ? 50 + clampedAge : clampedAge;
  }
  if (parsed.type === 'over') {
    const clampedAge = Math.max(1, Math.min(18, parsed.age || 11));
    return parsed.isGirl ? 80 + clampedAge : 30 + clampedAge;
  }
  return parsed.isGirl ? 75 : 25;
}

/**
 * Auto-detects the tournament year from imported categories and birth dates.
 * Defaults to current calendar year if indeterminate.
 */
export function detectTournamentYear(rowsOrRecords: any[], fallbackYear?: number): number {
  const currentYear = fallbackYear || new Date().getFullYear();
  if (!rowsOrRecords || rowsOrRecords.length === 0) return currentYear;

  // 1. Check explicit year in category string, e.g. "Under 10 Open (2016 & 2017)" -> 2016 + 10 = 2026
  for (const item of rowsOrRecords) {
    const cat = String(item.Category || item.category || '').toLowerCase();
    const match = cat.match(/under\s*0?(\d+)[\s\S]*?\(?(\d{4})/i);
    if (match) {
      const age = parseInt(match[1], 10);
      const birthYear = parseInt(match[2], 10);
      if (birthYear > 1990 && birthYear < 2050 && age >= 6 && age <= 20) {
        return birthYear + age;
      }
    }
  }

  // 2. Check timestamps if available (e.g. Google Forms submission timestamp)
  for (const item of rowsOrRecords) {
    const ts = String(item.timestamp || item.Timestamp || '').trim();
    const yearMatch = ts.match(/\b(202\d)\b/);
    if (yearMatch) {
      const y = parseInt(yearMatch[1], 10);
      if (y >= 2020 && y <= 2035) {
        return y;
      }
    }
  }

  // 3. Consensus voting among candidate years [currentYear - 2, currentYear + 1]
  const candidateYears = [currentYear, currentYear - 1, currentYear + 1, currentYear - 2];
  const votes: Record<number, number> = {};

  for (const cand of candidateYears) {
    let validCount = 0;
    for (const item of rowsOrRecords) {
      const bday = String(item.Birthday || item.birthday || '').replace(/\D/g, '');
      const cat = String(item.Category || item.category || '');
      if (bday.length === 8 && cat) {
        const parsedCat = parseCategoryString(cat);
        const details = getAgeDetailsFromBirthday(bday, cand);
        if (details && parsedCat.type === 'under') {
          if (details.turningAge <= parsedCat.age && details.turningAge >= parsedCat.age - 2) {
            validCount++;
          }
        }
      }
    }
    votes[cand] = validCount;
  }

  let bestYear = currentYear;
  let maxVotes = votes[currentYear] || 0;
  for (const cand of candidateYears) {
    if ((votes[cand] || 0) > maxVotes) {
      maxVotes = votes[cand];
      bestYear = cand;
    }
  }

  return bestYear;
}

/**
 * Validates a player's age category against their birthday using the user's Cutoff Date:
 *   Age = Cutoff Date - Player's Birthday
 * Checks whether the player is over-age, under-age for an Over category, or playing up,
 * and computes their natural category and club number.
 */
export function validatePlayerAge(
  inputCategory: string,
  birthday: string,
  sex: string,
  cutoffDateOrYear?: string | number,
  tournamentCategories?: string[],
  ageGroupPreset: AgeGroupPreset = 'auto',
  defaultFallbackPreset: 'even' | 'odd' = 'even'
): AgeValidationResult {
  const cutoffDate = normalizeCutoffDate(cutoffDateOrYear);
  const inputClubNumber = getClubNumberForCategory(inputCategory, sex);

  const ageDetails = calculateAgeAtCutoff(birthday, cutoffDate);

  // If birthday is missing or invalid, cannot validate
  if (!ageDetails) {
    return {
      isValid: true,
      hasMismatch: false,
      isOverAge: false,
      isUnderAgeForOverCategory: false,
      isGenderMismatch: false,
      turningAge: null,
      ageOnJan1: null,
      calculatedAgeYears: null,
      calculatedAgeLabel: '',
      calculatedAgeFull: '',
      effectiveAge: null,
      cutoffDate,
      expectedCategory: inputCategory || '',
      expectedClubNumber: inputClubNumber || '',
      inputClubNumber,
    };
  }

  const { effectiveAge, years, shortLabel, fullLabel, cutoffYear } = ageDetails;
  const isJan1 = cutoffDate.endsWith('-01-01');
  const eventText = extractEventSuffix(inputCategory);
  const natural = getNaturalCategoryForAge(
    effectiveAge,
    sex,
    eventText,
    tournamentCategories,
    ageGroupPreset,
    defaultFallbackPreset
  );

  // If input category is blank: natural category is assigned directly from Cutoff Date - Birthday
  if (!inputCategory.trim()) {
    return {
      isValid: true,
      hasMismatch: false,
      isOverAge: false,
      isUnderAgeForOverCategory: false,
      isGenderMismatch: false,
      turningAge: effectiveAge,
      ageOnJan1: years,
      calculatedAgeYears: years,
      calculatedAgeLabel: shortLabel,
      calculatedAgeFull: fullLabel,
      effectiveAge,
      cutoffDate,
      expectedCategory: natural.category,
      expectedClubNumber: natural.clubnumber,
      inputClubNumber: natural.clubnumber,
    };
  }

  const parsedInput = parseCategoryString(inputCategory, sex);

  // Gender check: male registered in girls-only division
  const isCategoryForGirls =
    inputCategory.toLowerCase().includes('girl') ||
    inputCategory.toLowerCase().includes('female') ||
    inputCategory.toLowerCase().includes('බාලිකා') ||
    inputCategory.toLowerCase().includes('ගැහැණු');
  const isGenderMismatch = isCategoryForGirls && sex !== 'f';

  // 1. Under X categories
  if (parsedInput.type === 'under') {
    const maxAge = parsedInput.age;
    // Over-age check: effectiveAge > maxAge (i.e. Cutoff Date - Birthday > maxAge years 0 days)
    if (effectiveAge > maxAge) {
      const ageDesc = isJan1
        ? `Player turns ${effectiveAge} in ${cutoffYear} (age ${fullLabel} on ${cutoffDate}, born ${birthday})`
        : `Age on cutoff ${cutoffDate} is ${fullLabel} (born ${birthday})`;
      const reason = `Over-age for ${inputCategory}: ${ageDesc}. Age limit is ${maxAge}. Eligible for ${natural.category} (Club #${natural.clubnumber}).`;
      return {
        isValid: false,
        hasMismatch: true,
        isOverAge: true,
        isUnderAgeForOverCategory: false,
        isGenderMismatch,
        turningAge: effectiveAge,
        ageOnJan1: years,
        calculatedAgeYears: years,
        calculatedAgeLabel: shortLabel,
        calculatedAgeFull: fullLabel,
        effectiveAge,
        cutoffDate,
        expectedCategory: natural.category,
        expectedClubNumber: natural.clubnumber,
        inputClubNumber,
        reason,
      };
    }

    // Playing up or different club number check
    const isClubMismatch = inputClubNumber !== natural.clubnumber;
    if (isClubMismatch) {
      const reason = `Playing in higher category: Registered as ${inputCategory} (Club #${inputClubNumber}), but age ${fullLabel} on ${cutoffDate} corresponds to ${natural.category} (Club #${natural.clubnumber}).`;
      return {
        isValid: true, // Playing up is legal in chess, but flagged as a difference
        hasMismatch: true,
        isOverAge: false,
        isUnderAgeForOverCategory: false,
        isGenderMismatch,
        turningAge: effectiveAge,
        ageOnJan1: years,
        calculatedAgeYears: years,
        calculatedAgeLabel: shortLabel,
        calculatedAgeFull: fullLabel,
        effectiveAge,
        cutoffDate,
        expectedCategory: natural.category,
        expectedClubNumber: natural.clubnumber,
        inputClubNumber,
        reason,
      };
    }

    return {
      isValid: true,
      hasMismatch: isGenderMismatch,
      isOverAge: false,
      isUnderAgeForOverCategory: false,
      isGenderMismatch,
      turningAge: effectiveAge,
      ageOnJan1: years,
      calculatedAgeYears: years,
      calculatedAgeLabel: shortLabel,
      calculatedAgeFull: fullLabel,
      effectiveAge,
      cutoffDate,
      expectedCategory: inputCategory,
      expectedClubNumber: inputClubNumber,
      inputClubNumber,
    };
  }

  // 2. Over X categories (e.g. Over 11 Open, Over 13 Open)
  if (parsedInput.type === 'over') {
    const minAge = parsedInput.age;
    if (effectiveAge < minAge) {
      const ageDesc = isJan1
        ? `Player turns ${effectiveAge} in ${cutoffYear} (age ${fullLabel} on ${cutoffDate}, born ${birthday})`
        : `Age on cutoff ${cutoffDate} is ${fullLabel} (born ${birthday})`;
      const reason = `Under-age for ${inputCategory}: ${ageDesc}. Minimum age is ${minAge}. Eligible for ${natural.category} (Club #${natural.clubnumber}).`;
      return {
        isValid: false,
        hasMismatch: true,
        isOverAge: false,
        isUnderAgeForOverCategory: true,
        isGenderMismatch,
        turningAge: effectiveAge,
        ageOnJan1: years,
        calculatedAgeYears: years,
        calculatedAgeLabel: shortLabel,
        calculatedAgeFull: fullLabel,
        effectiveAge,
        cutoffDate,
        expectedCategory: natural.category,
        expectedClubNumber: natural.clubnumber,
        inputClubNumber,
        reason,
      };
    }

    return {
      isValid: true,
      hasMismatch: isGenderMismatch,
      isOverAge: false,
      isUnderAgeForOverCategory: false,
      isGenderMismatch,
      turningAge: effectiveAge,
      ageOnJan1: years,
      calculatedAgeYears: years,
      calculatedAgeLabel: shortLabel,
      calculatedAgeFull: fullLabel,
      effectiveAge,
      cutoffDate,
      expectedCategory: inputCategory,
      expectedClubNumber: inputClubNumber,
      inputClubNumber,
    };
  }

  // 3. Open Category (no age restriction)
  return {
    isValid: true,
    hasMismatch: isGenderMismatch,
    isOverAge: false,
    isUnderAgeForOverCategory: false,
    isGenderMismatch,
    turningAge: effectiveAge,
    ageOnJan1: years,
    calculatedAgeYears: years,
    calculatedAgeLabel: shortLabel,
    calculatedAgeFull: fullLabel,
    effectiveAge,
    cutoffDate,
    expectedCategory: inputCategory,
    expectedClubNumber: inputClubNumber,
    inputClubNumber,
  };
}
