/**
 * SwissNat SL - Chess Age Category & Birthday Validator
 * 
 * In official FIDE and CFSL (Chess Federation of Sri Lanka) tournaments,
 * player age category eligibility is determined as of January 1st of the
 * tournament year.
 * 
 * Rules:
 * - "Under X" (e.g. Under 06, 08, 10, 12, 14, 16, 18, 20):
 *   Player must not have reached age X before January 1 of the tournament year.
 *   Eligible if TurningAge (TournamentYear - BirthYear) <= X.
 *   If TurningAge > X, player is strictly OVER-AGE for that category.
 * 
 * - "Over X" (e.g. Over 11 Open, Over 13 Open/Boys):
 *   Player must have reached age X, so TurningAge >= X.
 *   If TurningAge < X, player is UNDER-AGE for that Over category.
 * 
 * - "Open Category":
 *   Open to players of any age.
 * 
 * - Club Numbers:
 *   - Under X Boys/Open: ${X}1 (e.g. Under 08 Boys -> 81, Under 10 -> 101)
 *   - Under X Girls: ${X}2 (e.g. Under 08 Girls -> 82, Under 10 -> 102)
 *   - Over X Boys/Open: 200 + X + 1 (e.g. Over 11 -> 212, Over 13 -> 214)
 *   - Over X Girls: 200 + X + 2 (e.g. Over 11 -> 213, Over 13 -> 215)
 *   - Open Boys: 1, Open Girls: 2
 *   - Event suffix (optional 3rd/4th digit): Blitz -> 1, Rapid -> 2, Both -> 3
 */

import { getClubNumberForCategory } from './sanitizer';

export interface CategoryInfo {
  type: 'under' | 'over' | 'open';
  age: number;
  isGirl: boolean;
  eventDigit: string;
  rawEventText: string;
}

export interface AgeValidationResult {
  isValid: boolean;
  hasMismatch: boolean;
  isOverAge: boolean;
  isUnderAgeForOverCategory: boolean;
  isGenderMismatch: boolean;
  turningAge: number | null;
  ageOnJan1: number | null;
  expectedCategory: string;
  expectedClubNumber: string;
  inputClubNumber: string;
  reason?: string;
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
    return { type: 'under', age, isGirl, eventDigit, rawEventText };
  }

  // 3. Open Category
  return { type: 'open', age: 0, isGirl, eventDigit, rawEventText };
}

/**
 * Computes age on Jan 1st and turning age in the given tournament year.
 * Birthday must be in YYYYMMDD format.
 */
export function getAgeDetailsFromBirthday(birthday: string, tournamentYear: number): {
  birthYear: number;
  birthMonth: number;
  birthDay: number;
  turningAge: number;
  ageOnJan1: number;
} | null {
  if (!birthday || typeof birthday !== 'string') return null;
  const cleaned = birthday.replace(/\D/g, '');
  if (cleaned.length !== 8) return null;

  const birthYear = parseInt(cleaned.substring(0, 4), 10);
  const birthMonth = parseInt(cleaned.substring(4, 6), 10);
  const birthDay = parseInt(cleaned.substring(6, 8), 10);

  if (isNaN(birthYear) || birthYear < 1920 || birthYear > tournamentYear + 1) return null;
  if (isNaN(birthMonth) || birthMonth < 1 || birthMonth > 12) return null;
  if (isNaN(birthDay) || birthDay < 1 || birthDay > 31) return null;

  const turningAge = tournamentYear - birthYear;
  // If born on Jan 1st, they reach turningAge on Jan 1st. If born after, they were turningAge - 1 on Jan 1st.
  const ageOnJan1 = (birthMonth === 1 && birthDay === 1) ? turningAge : turningAge - 1;

  return { birthYear, birthMonth, birthDay, turningAge, ageOnJan1 };
}

/**
 * Determines the natural age category and club number for a player given their turning age.
 * Takes available tournament categories into account if provided.
 */
export function getNaturalCategoryForAge(
  turningAge: number,
  sex: string,
  eventText?: string,
  tournamentCategories?: string[]
): { category: string; clubnumber: string } {
  const isGirl = sex === 'f';
  const genderLabel = isGirl ? 'Girls' : 'Boys';

  // If available tournament categories are known, check if any category matches
  if (tournamentCategories && tournamentCategories.length > 0) {
    // 1. Check for Under categories in tournamentCategories
    const underCategories: { age: number; original: string }[] = [];
    let hasOverCategory = false;
    let overCategoryAge = 0;
    let overCategoryOriginal = '';

    for (const cat of tournamentCategories) {
      const parsed = parseCategoryString(cat, sex);
      // Filter for matching gender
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

    // Find the closest Under category that fits (smallest age >= turningAge)
    const matchedUnder = underCategories.find(c => c.age >= turningAge);
    if (matchedUnder) {
      return {
        category: matchedUnder.original,
        clubnumber: getClubNumberForCategory(matchedUnder.original, sex),
      };
    }

    // If player is older than all Under categories and an Over category exists
    if (hasOverCategory && turningAge >= overCategoryAge) {
      return {
        category: overCategoryOriginal,
        clubnumber: getClubNumberForCategory(overCategoryOriginal, sex),
      };
    }
  }

  // Standard 2-year youth brackets convention in Sri Lanka & FIDE
  let baseAgeCategory = '';
  if (turningAge <= 6) {
    baseAgeCategory = `Under 06 ${genderLabel}`;
  } else if (turningAge <= 8) {
    baseAgeCategory = `Under 08 ${genderLabel}`;
  } else if (turningAge <= 10) {
    baseAgeCategory = `Under 10 ${genderLabel}`;
  } else if (turningAge <= 12) {
    baseAgeCategory = `Under 12 ${genderLabel}`;
  } else if (turningAge <= 14) {
    baseAgeCategory = `Under 14 ${genderLabel}`;
  } else if (turningAge <= 16) {
    baseAgeCategory = `Under 16 ${genderLabel}`;
  } else if (turningAge <= 18) {
    baseAgeCategory = `Under 18 ${genderLabel}`;
  } else if (turningAge <= 20) {
    baseAgeCategory = `Under 20 ${genderLabel}`;
  } else {
    baseAgeCategory = isGirl ? 'Open Girls' : 'Open Category';
  }

  const fullCategory = eventText && !baseAgeCategory.includes(eventText)
    ? `${baseAgeCategory} - ${eventText}`
    : baseAgeCategory;

  const clubnumber = getClubNumberForCategory(fullCategory, sex);

  return { category: fullCategory, clubnumber };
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
          // In standard 2-year brackets: turningAge is either equal to category age or age - 1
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
 * Validates a player's age category against their birthday.
 * Checks whether the player is over-age, under-age for an Over category, or playing up.
 */
export function validatePlayerAge(
  inputCategory: string,
  birthday: string,
  sex: string,
  tournamentYear?: number,
  tournamentCategories?: string[]
): AgeValidationResult {
  const year = tournamentYear || new Date().getFullYear();
  const inputClubNumber = getClubNumberForCategory(inputCategory, sex);

  const ageDetails = getAgeDetailsFromBirthday(birthday, year);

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
      expectedCategory: inputCategory || '',
      expectedClubNumber: inputClubNumber || '',
      inputClubNumber,
    };
  }

  const { turningAge, ageOnJan1 } = ageDetails;
  const eventText = extractEventSuffix(inputCategory);
  const natural = getNaturalCategoryForAge(turningAge, sex, eventText, tournamentCategories);

  // If input category is blank: natural category is assigned from birthday
  if (!inputCategory.trim()) {
    return {
      isValid: true,
      hasMismatch: false,
      isOverAge: false,
      isUnderAgeForOverCategory: false,
      isGenderMismatch: false,
      turningAge,
      ageOnJan1,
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
    // Over-age check: TurningAge > maxAge
    if (turningAge > maxAge) {
      const reason = `Over-age for ${inputCategory}: Player turns ${turningAge} in ${year} (born ${birthday}). Age limit is ${maxAge}. Eligible for ${natural.category} (Club #${natural.clubnumber}).`;
      return {
        isValid: false,
        hasMismatch: true,
        isOverAge: true,
        isUnderAgeForOverCategory: false,
        isGenderMismatch,
        turningAge,
        ageOnJan1,
        expectedCategory: natural.category,
        expectedClubNumber: natural.clubnumber,
        inputClubNumber,
        reason,
      };
    }

    // Playing up or different club number check
    const isClubMismatch = inputClubNumber !== natural.clubnumber;
    if (isClubMismatch) {
      const reason = `Playing in higher category: Registered as ${inputCategory} (Club #${inputClubNumber}), but birthday corresponds to ${natural.category} (Club #${natural.clubnumber}).`;
      return {
        isValid: true, // Playing up is legal in chess, but flagged as a difference
        hasMismatch: true,
        isOverAge: false,
        isUnderAgeForOverCategory: false,
        isGenderMismatch,
        turningAge,
        ageOnJan1,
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
      turningAge,
      ageOnJan1,
      expectedCategory: inputCategory,
      expectedClubNumber: inputClubNumber,
      inputClubNumber,
    };
  }

  // 2. Over X categories (e.g. Over 11 Open, Over 13 Open)
  if (parsedInput.type === 'over') {
    const minAge = parsedInput.age;
    if (turningAge < minAge) {
      const reason = `Under-age for ${inputCategory}: Player turns ${turningAge} in ${year} (born ${birthday}). Minimum age is ${minAge}. Eligible for ${natural.category} (Club #${natural.clubnumber}).`;
      return {
        isValid: false,
        hasMismatch: true,
        isOverAge: false,
        isUnderAgeForOverCategory: true,
        isGenderMismatch,
        turningAge,
        ageOnJan1,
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
      turningAge,
      ageOnJan1,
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
    turningAge,
    ageOnJan1,
    expectedCategory: inputCategory,
    expectedClubNumber: inputClubNumber,
    inputClubNumber,
  };
}
