/**
 * SwissNat SL - Shared spreadsheet import helpers
 *
 * Supports both:
 * 1. Standard 1-row-per-player registration sheets (Individual & Team events)
 * 2. Wide 1-row-per-team Google Form / Excel sheets (e.g. School Name, Age Group,
 *    Name - Player 1..7, FIDE ID - Player 1..7), expanding each team row into
 *    1 row per player in exact player order without ever mixing teams.
 */

import * as XLSX from 'xlsx';
import {
  autoDetectColumns,
  sanitizePlayerRow,
  detectTournamentYear,
  assignTeamClubNumbers,
  sortTeamRecordsByClubAndBoard,
  normalizeCutoffDate,
} from './sanitizer';
import type { ColumnMapping, NatRecord, RawPlayerRow, SplitMode, TournamentConfig } from './types';

export interface ImportResult {
  records: NatRecord[];
  rows: RawPlayerRow[];
  mapping: ColumnMapping;
  detectedYear?: number;
  cutoffDate?: string;
  wasWideTeamSheet?: boolean;
  teamCount?: number;
}

export interface WidePlayerSlot {
  slotKey: number; // 1..50 for Player/Board 1..50; 101..120 for Reserve 1..20
  displayNumber: number; // 1, 2, 3...
  isReserve: boolean;
  nameHeader?: string;
  fideIdHeader?: string;
  ratingHeader?: string;
  birthdayHeader?: string;
  genderHeader?: string;
}

export interface WideTeamDetection {
  isWideTeamFormat: boolean;
  schoolHeader: string;
  teamHeader: string;
  categoryHeader: string;
  eventHeader: string;
  genderHeader: string;
  timestampHeader: string;
  clubnumberHeader: string;
  slots: WidePlayerSlot[];
}

/** Removes rows where every cell is blank (or only commas/whitespace). */
export function filterEmptyRows(rows: any[]): any[] {
  return rows.filter(row => {
    const values = Object.values(row ?? {})
      .map(v => String(v ?? '').trim())
      .filter(Boolean);
    return values.length > 0;
  });
}

/**
 * Cleans raw sheet rows: drops blank rows and, when the first row is a
 * title/banner row with the real headers in row 2, re-keys rows by those headers.
 */
export function normalizeImportedRows(rawRows: any[]): any[] {
  const rows = filterEmptyRows(rawRows);
  if (rows.length < 2) return rows;

  const row0Keys = Object.keys(rows[0]);
  const isDefaultEmptyKeys = row0Keys.some(k => k.startsWith('__EMPTY'));

  if (isDefaultEmptyKeys) {
    const isHeaderList = (vals: any[]) =>
      vals.some(v => {
        const s = String(v || '').toLowerCase();
        return (
          s.includes('name') ||
          s.includes('player') ||
          s.includes('school') ||
          s.includes('birth') ||
          s.includes('fide') ||
          s.includes('last') ||
          s.includes('first') ||
          s.includes('නම') ||
          s.includes('පාසල')
        );
      });

    const buildUniqueHeaders = (rawVals: any[]) => {
      const seen = new Map<string, number>();
      return rawVals.map(v => {
        const base = String(v || '').replace(/[\r\n]+/g, ' ').trim();
        if (!base) return '';
        const count = seen.get(base) || 0;
        seen.set(base, count + 1);
        return count === 0 ? base : `${base} (${count + 1})`;
      });
    };

    // Case 1: Row 0 is a title/banner row and Row 1 contains the actual column headers
    if (rows.length > 2 && isHeaderList(Object.values(rows[1]))) {
      const customHeaders = buildUniqueHeaders(Object.values(rows[1]));
      const shiftedRows = rows.slice(2).map(r => {
        const newObj: Record<string, any> = {};
        const vals = Object.values(r);
        customHeaders.forEach((h, i) => {
          if (h) newObj[h] = vals[i] ?? '';
        });
        return newObj;
      });
      return filterEmptyRows(shiftedRows);
    }

    // Case 2: Row 0 itself contains the column headers
    if (isHeaderList(Object.values(rows[0]))) {
      const customHeaders = buildUniqueHeaders(Object.values(rows[0]));
      const shiftedRows = rows.slice(1).map(r => {
        const newObj: Record<string, any> = {};
        const vals = Object.values(r);
        customHeaders.forEach((h, i) => {
          if (h) newObj[h] = vals[i] ?? '';
        });
        return newObj;
      });
      return filterEmptyRows(shiftedRows);
    }
  }

  return rows;
}

/** Collects header names from the first few rows (some rows omit empty columns). */
export function collectHeaders(rows: any[]): string[] {
  const headerSet = new Set<string>();
  for (const r of rows.slice(0, 10)) {
    Object.keys(r).forEach(k => headerSet.add(k));
  }
  return Array.from(headerSet);
}

/**
 * Checks whether a cell in a player-name slot is blank or a placeholder
 * such as "No", "NO", "0", "-", "No Player", "None", "N/A", or "නැත".
 */
export function isPlaceholderPlayerName(val: any): boolean {
  if (val === undefined || val === null) return true;
  const trimmed = String(val).replace(/[\r\n\t]+/g, ' ').trim();
  if (!trimmed) return true;

  // Must contain at least one alphabetic, Sinhala, or Tamil letter (rejects "0", "-", "1", "...")
  if (!/[A-Za-z\u0D80-\u0DFF\u0B80-\u0BFF]/.test(trimmed)) return true;

  const normalized = trimmed
    .toLowerCase()
    .replace(/[.!?,;:'"`\-_/()[\]]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const placeholders = new Set([
    'no',
    'n0',
    'none',
    'nil',
    'na',
    'n a',
    'null',
    'empty',
    'blank',
    'no player',
    'no players',
    'no reserve',
    'no reserves',
    'no board',
    'not applicable',
    'not available',
    'no name',
    'none player',
    'no fide',
    'no fide id',
    'නැත',
    'නැ',
    'අදාළ නොවේ',
    'illai',
  ]);

  return placeholders.has(normalized);
}

/**
 * Detects wide 1-row-per-team spreadsheets where each team row contains multiple numbered player columns,
 * e.g. `Name - Player 1`, `FIDE ID - Player 1 (...)`, `Name - Player 2`, ..., `Name - Player 7`.
 */
export function detectWideTeamColumns(headers: string[]): WideTeamDetection {
  let schoolHeader = '';
  let teamHeader = '';
  let categoryHeader = '';
  let eventHeader = '';
  let genderHeader = '';
  let timestampHeader = '';
  let clubnumberHeader = '';

  const slotMap = new Map<number, WidePlayerSlot>();

  const getOrCreateSlot = (slotKey: number, displayNumber: number, isReserve: boolean): WidePlayerSlot => {
    let slot = slotMap.get(slotKey);
    if (!slot) {
      slot = { slotKey, displayNumber, isReserve };
      slotMap.set(slotKey, slot);
    }
    return slot;
  };

  for (const raw of headers) {
    const clean = raw
      .replace(/[\r\n]+/g, ' ')
      .toLowerCase()
      .trim()
      .replace(/['"’`]/g, '')
      .replace(/\s+/g, ' ');

    if (!clean || clean.startsWith('__empty')) continue;

    // 1. Check if this header refers to a numbered Player / Board / Reserve slot
    let slotKey: number | null = null;
    let displayNum = 0;
    let isReserve = false;

    const reserveMatch =
      clean.match(/\b(?:reserve|res|sub|අතිරේක)(?:\s*player)?[\s#\-_.:]*0?(\d{1,2})\b/i) ||
      clean.match(/\b0?(\d{1,2})(?:st|nd|rd|th)?\s*(?:reserve|අතිරේක)\b/i);

    const playerMatch =
      clean.match(/\b(?:player|board|plr|brd|ක්‍රීඩකයා|ක්‍රීඩිකාව|තරඟකරු|පුවරු|පුවරුව)[\s#\-_.:]*0?(\d{1,2})\b/i) ||
      clean.match(/\b0?(\d{1,2})(?:st|nd|rd|th)?\s*(?:player|board|ක්‍රීඩකයා|ක්‍රීඩිකාව|පුවරුව)\b/i);

    if (reserveMatch) {
      displayNum = parseInt(reserveMatch[1], 10);
      slotKey = 100 + displayNum;
      isReserve = true;
    } else if (playerMatch) {
      displayNum = parseInt(playerMatch[1], 10);
      slotKey = displayNum;
      isReserve = false;
    } else if (/\b(?:reserve\s*player|reserve\s*name|name\s*-\s*reserve)\b/i.test(clean)) {
      displayNum = 1;
      slotKey = 101;
      isReserve = true;
    }

    if (slotKey !== null && displayNum >= 1 && displayNum <= 30) {
      const slot = getOrCreateSlot(slotKey, displayNum, isReserve);
      const hasFide = clean.includes('fide') || clean.includes('fid');
      const hasRating = clean.includes('rating') || clean.includes('rtg') || clean.includes('elo') || clean.includes('ශ්‍රේණිගත');
      const hasBirth = clean.includes('birth') || clean.includes('dob') || clean.includes('bday') || clean.includes('උපන්');
      const hasGender = clean.includes('gender') || clean.includes('sex') || clean.includes('ස්ත්‍රී') || clean.includes('පුරුෂ');
      const hasName = clean.includes('name') || clean.includes('නම');
      const isNonNatExtra =
        clean.includes('nic') ||
        clean.includes('phone') ||
        clean.includes('contact') ||
        clean.includes('whatsapp') ||
        clean.includes('email') ||
        clean.includes('admission') ||
        clean.includes('grade') ||
        clean.includes('photo');

      if (hasFide && hasRating) {
        if (!slot.fideIdHeader) slot.fideIdHeader = raw;
        if (!slot.ratingHeader) slot.ratingHeader = raw;
      } else if (hasFide) {
        if (!slot.fideIdHeader) slot.fideIdHeader = raw;
      } else if (hasRating) {
        if (!slot.ratingHeader) slot.ratingHeader = raw;
      } else if (hasBirth) {
        if (!slot.birthdayHeader) slot.birthdayHeader = raw;
      } else if (hasGender) {
        if (!slot.genderHeader) slot.genderHeader = raw;
      } else if (!isNonNatExtra && (hasName || /^(?:player|board|reserve|res)[\s#\-_.:]*0?\d{1,2}$/i.test(clean))) {
        if (!slot.nameHeader) slot.nameHeader = raw;
      }
      continue;
    }

    // 2. Team-level metadata columns (non-numbered)
    if (!timestampHeader && clean.includes('timestamp')) {
      timestampHeader = raw;
      continue;
    }

    if (
      !clubnumberHeader &&
      (clean === 'clubnumber' ||
        clean === 'club number' ||
        clean === 'club no' ||
        clean === 'team no' ||
        clean === 'team number')
    ) {
      clubnumberHeader = raw;
      continue;
    }

    const isEventCol =
      clean.includes('playing event') ||
      clean.includes('ඉසව්ව') ||
      clean.includes('blitz') ||
      clean.includes('rapid') ||
      clean.includes('time control');
    if (!eventHeader && isEventCol) {
      eventHeader = raw;
      continue;
    }

    if (
      !categoryHeader &&
      !isEventCol &&
      (clean.includes('age group') ||
        clean.includes('age category') ||
        clean.includes('category') ||
        clean.includes('division') ||
        clean.includes('section') ||
        clean === 'age' ||
        clean.includes('කාණ්ඩය'))
    ) {
      categoryHeader = raw;
      continue;
    }

    if (
      !genderHeader &&
      (clean.includes('gender') || clean.includes('sex') || clean.includes('ස්ත්‍රී') || clean.includes('පුරුෂ'))
    ) {
      genderHeader = raw;
      continue;
    }

    const hasSchoolWord =
      clean.includes('school') ||
      clean.includes('club') ||
      clean.includes('college') ||
      clean.includes('academy') ||
      clean.includes('institution') ||
      clean.includes('පාසල');
    const hasTeamWord =
      clean === 'team' ||
      clean.includes('team name') ||
      clean.includes('team letter') ||
      /\bteam\b/.test(clean) ||
      clean.includes('කණ්ඩායම') ||
      clean.includes('කණ්ඩායම්');

    if (!schoolHeader && hasSchoolWord) {
      schoolHeader = raw;
    } else if (!teamHeader && hasTeamWord && !hasSchoolWord) {
      teamHeader = raw;
    }
  }

  if (!schoolHeader && teamHeader) {
    schoolHeader = teamHeader;
    teamHeader = '';
  }

  const orderedSlots = Array.from(slotMap.values())
    .filter(s => Boolean(s.nameHeader))
    .sort((a, b) => a.slotKey - b.slotKey);

  return {
    isWideTeamFormat: orderedSlots.length >= 2,
    schoolHeader,
    teamHeader,
    categoryHeader,
    eventHeader,
    genderHeader,
    timestampHeader,
    clubnumberHeader,
    slots: orderedSlots,
  };
}

/**
 * Expands wide 1-row-per-team rows into individual player rows (1 row per valid player).
 * Each source team row gets a distinct `__teamRowId` so separate team rows are NEVER mixed,
 * even when a school submits multiple teams or rows with similar names.
 */
export function expandWideTeamRows(
  teamRows: any[],
  detection: WideTeamDetection
): { expandedRows: RawPlayerRow[]; mapping: ColumnMapping; teamCount: number } {
  const expandedRows: RawPlayerRow[] = [];
  let validTeamCount = 0;

  teamRows.forEach((row, rowIdx) => {
    const rawSchool = detection.schoolHeader ? String(row[detection.schoolHeader] ?? '').trim() : '';
    const rawTeam = detection.teamHeader ? String(row[detection.teamHeader] ?? '').trim() : '';
    const rawCategory = detection.categoryHeader ? String(row[detection.categoryHeader] ?? '').trim() : '';
    const rawEvent = detection.eventHeader ? String(row[detection.eventHeader] ?? '').trim() : '';
    const rawTeamGender = detection.genderHeader ? String(row[detection.genderHeader] ?? '').trim() : '';
    const rawTimestamp = detection.timestampHeader ? String(row[detection.timestampHeader] ?? '').trim() : '';
    const rawClubNo = detection.clubnumberHeader ? String(row[detection.clubnumberHeader] ?? '').trim() : '';

    // Collect valid players for this single team row in exact Player 1..N order
    const rowPlayers: RawPlayerRow[] = [];

    detection.slots.forEach((slot, slotIdx) => {
      const rawPlayerName = slot.nameHeader ? row[slot.nameHeader] : '';
      if (isPlaceholderPlayerName(rawPlayerName)) {
        return; // Skip empty / "No" / "0" / "-" / "No Player" slot
      }

      const rawFide = slot.fideIdHeader ? row[slot.fideIdHeader] : '';
      const rawRating = slot.ratingHeader ? row[slot.ratingHeader] : '';
      const rawBirthday = slot.birthdayHeader ? row[slot.birthdayHeader] : '';
      const rawGender = (slot.genderHeader ? row[slot.genderHeader] : '') || rawTeamGender;

      const boardOrder = slotIdx + 1;
      const boardLabel = slot.isReserve
        ? `Reserve ${slot.displayNumber}`
        : `Player ${slot.displayNumber}`;

      rowPlayers.push({
        fullName: String(rawPlayerName).replace(/[\r\n]+/g, ' ').trim(),
        fideId: rawFide !== undefined && rawFide !== null ? String(rawFide).trim() : '',
        rating: rawRating !== undefined && rawRating !== null ? String(rawRating).trim() : '',
        birthday: rawBirthday !== undefined && rawBirthday !== null ? String(rawBirthday).trim() : '',
        gender: rawGender ? String(rawGender).trim() : '',
        school: rawSchool,
        teamName: rawTeam,
        category: rawCategory,
        event: rawEvent,
        timestamp: rawTimestamp,
        clubnumber: rawClubNo,
        boardNumber: String(boardOrder),
        __teamRowId: `team_${rowIdx + 1}`,
        __boardLabel: boardLabel,
      });
    });

    if (rowPlayers.length > 0) {
      validTeamCount++;
      expandedRows.push(...rowPlayers);
    }
  });

  const playerHeadersSummary =
    detection.slots.length > 0
      ? `${detection.slots[0].nameHeader?.trim()} … ${detection.slots[detection.slots.length - 1].nameHeader?.trim()} (${detection.slots.length} boards)`
      : 'Player 1..N';

  const fideHeadersSummary = detection.slots.some(s => s.fideIdHeader)
    ? `FIDE ID - Player 1..${detection.slots.length}`
    : '';

  // Synthetic mapping where keys match expanded row properties + readable labels for UI display
  const mapping: ColumnMapping = {
    fullName: 'fullName',
    firstName: '',
    lastName: '',
    birthday: detection.slots.some(s => s.birthdayHeader) ? 'birthday' : '',
    gender: 'gender',
    category: detection.categoryHeader ? 'category' : '',
    event: detection.eventHeader ? 'event' : '',
    school: detection.schoolHeader ? 'school' : '',
    teamName: detection.teamHeader ? 'teamName' : '',
    boardNumber: 'boardNumber',
    fideId: fideHeadersSummary ? 'fideId' : '',
    rating: detection.slots.some(s => s.ratingHeader) ? 'rating' : '',
    nationalRating: '',
    title: '',
    kFactor: '',
    clubnumber: detection.clubnumberHeader ? 'clubnumber' : '',
  };

  // Attach human-readable summary metadata as non-breaking properties for UI display if inspected
  (mapping as any).__wideSummary = {
    playerColumns: playerHeadersSummary,
    schoolColumn: detection.schoolHeader || '(Team / School)',
    categoryColumn: detection.categoryHeader || '(Age Group)',
    fideColumns: fideHeadersSummary || '(None)',
    teamCount: validTeamCount,
  };

  return { expandedRows, mapping, teamCount: validTeamCount };
}

/**
 * Turns raw sheet rows into sanitized NAT records.
 * Automatically expands wide 1-row-per-team sheets into 1-row-per-player records
 * without mixing teams, and assigns division/team Club Numbers.
 */
export function buildRecordsFromRows(
  rawRows: any[],
  splitMode: SplitMode,
  mappingOverride?: ColumnMapping,
  tournamentYearOverride?: number | string,
  tournamentConfig?: TournamentConfig
): ImportResult {
  const normalizedRows = normalizeImportedRows(rawRows);
  if (normalizedRows.length === 0) {
    throw new Error('No valid data rows found in the file, pasted text, or link.');
  }

  const headers = collectHeaders(normalizedRows);
  const wideDetection = !mappingOverride ? detectWideTeamColumns(headers) : null;

  // Wide 1-row-per-team expansion (e.g. School Name, Age Group, Name - Player 1..7, FIDE ID - Player 1..7)
  if (wideDetection && wideDetection.isWideTeamFormat) {
    const { expandedRows, mapping, teamCount } = expandWideTeamRows(normalizedRows, wideDetection);
    if (expandedRows.length === 0) {
      throw new Error('No valid player names were found inside the team columns.');
    }

    const effectiveTeamConfig: TournamentConfig = {
      tournamentType: tournamentConfig?.tournamentType || 'team',
      cutoffDate: normalizeCutoffDate(tournamentConfig?.cutoffDate ?? tournamentYearOverride),
      ageGroupPreset: tournamentConfig?.ageGroupPreset || 'auto',
      // For wide team sheets with explicit Age Group and no birthdays, keep the team's Age Group intact
      autoAssignFromCutoff: Boolean(tournamentConfig?.autoAssignFromCutoff && mapping.birthday),
    };

    const categoriesInSheet = Array.from(
      new Set(expandedRows.map(r => String(r.category || '')).filter(Boolean))
    );

    let records = expandedRows.map((row, idx) =>
      sanitizePlayerRow(
        row,
        idx,
        mapping,
        splitMode,
        effectiveTeamConfig.cutoffDate,
        categoriesInSheet,
        effectiveTeamConfig
      )
    );

    if (effectiveTeamConfig.tournamentType === 'team') {
      // Assign unique Age-Group-prefixed Clubnumbers per team row (e.g. 801, 802...; 5801, 5802...)
      // Keep the exact expanded team-by-team & Player 1..N order without mixing teams!
      records = assignTeamClubNumbers(records, false).map((r, idx) => ({
        ...r,
        ID_No: String(idx + 1),
      }));
    }

    return {
      records,
      rows: expandedRows,
      mapping,
      detectedYear: detectTournamentYear(expandedRows),
      cutoffDate: effectiveTeamConfig.cutoffDate,
      wasWideTeamSheet: true,
      teamCount,
    };
  }

  // Standard 1-row-per-player processing
  const mapping = mappingOverride || autoDetectColumns(headers);
  const detectedYear = detectTournamentYear(normalizedRows);
  const cutoffDate = normalizeCutoffDate(
    tournamentConfig?.cutoffDate ?? tournamentYearOverride ?? detectedYear
  );
  const categoriesInSheet = Array.from(
    new Set(
      normalizedRows.map(r => (mapping.category ? String(r[mapping.category] || '') : '')).filter(Boolean)
    )
  );

  let records = normalizedRows.map((row, idx) =>
    sanitizePlayerRow(
      row,
      idx,
      mapping,
      splitMode,
      cutoffDate,
      categoriesInSheet,
      tournamentConfig
    )
  );

  if (tournamentConfig?.tournamentType === 'team') {
    records = assignTeamClubNumbers(records, Boolean(tournamentConfig.autoAssignFromCutoff));
    records = sortTeamRecordsByClubAndBoard(records);
  }

  return { records, rows: normalizedRows, mapping, detectedYear, cutoffDate, wasWideTeamSheet: false };
}

/** Parses an uploaded .xlsx / .xls / .csv file (ArrayBuffer) into JSON rows. */
export function parseWorkbookBuffer(buffer: ArrayBuffer): any[] {
  const workbook = XLSX.read(new Uint8Array(buffer), { type: 'array' });
  const worksheet = workbook.Sheets[workbook.SheetNames[0]];
  return XLSX.utils.sheet_to_json(worksheet, { defval: '' });
}

/** Parses pasted TSV (copied from Google Sheets/Excel) or CSV text into JSON rows. */
export function parseSheetText(text: string): any[] {
  const workbook = XLSX.read(text, { type: 'string' });
  const worksheet = workbook.Sheets[workbook.SheetNames[0]];
  return XLSX.utils.sheet_to_json(worksheet, { defval: '' });
}

// ---------------------------------------------------------------------------
// Google Sheets
// ---------------------------------------------------------------------------

export interface GoogleSheetLinkInfo {
  kind: 'sheet' | 'published' | 'apps-script';
  /** Spreadsheet ID, or the published "2PACX-..." ID */
  id?: string;
  /** Tab (worksheet) ID, if the link points to a specific tab */
  gid?: string;
  /** The cleaned URL */
  url: string;
}

/**
 * Pulls the first http(s) URL out of whatever the user pasted.
 * Mobile "Share → Copy link" often adds extra text around the link.
 */
export function extractUrl(input: string): string {
  const trimmed = (input || '').trim();
  const match = trimmed.match(/https?:\/\/[^\s<>"']+/i);
  return match ? match[0] : trimmed;
}

/** Recognises Google Sheet edit/view links, "Publish to web" links, and Apps Script web apps. */
export function parseGoogleSheetLink(input: string): GoogleSheetLinkInfo | null {
  const url = extractUrl(input);
  if (!url) return null;

  if (/script\.google(usercontent)?\.com/i.test(url)) {
    return { kind: 'apps-script', url };
  }

  const gidMatch = url.match(/[#&?]gid=(\d+)/);
  const gid = gidMatch ? gidMatch[1] : undefined;

  // "File → Share → Publish to web" links: /spreadsheets/d/e/2PACX-.../pubhtml
  const published = url.match(/\/spreadsheets\/d\/e\/([a-zA-Z0-9-_]+)/);
  if (published) {
    return { kind: 'published', id: published[1], gid, url };
  }

  // Normal links: /spreadsheets/d/<id>/edit, /view, /htmlview, /u/0/d/<id> ...
  const normal = url.match(/\/spreadsheets\/(?:u\/\d+\/)?d\/([a-zA-Z0-9-_]{20,})/);
  if (normal) {
    return { kind: 'sheet', id: normal[1], gid, url };
  }

  return null;
}

/** Candidate CSV endpoints for a sheet link, most reliable first. */
export function getGoogleSheetCsvUrls(info: GoogleSheetLinkInfo): string[] {
  if (!info.id) return [];
  const gidParam = info.gid ? `&gid=${info.gid}` : '';

  if (info.kind === 'published') {
    return [`https://docs.google.com/spreadsheets/d/e/${info.id}/pub?output=csv${gidParam}`];
  }

  return [
    // gviz endpoint sends CORS headers, so it works from browsers and phones
    `https://docs.google.com/spreadsheets/d/${info.id}/gviz/tq?tqx=out:csv&headers=1${gidParam}`,
    `https://docs.google.com/spreadsheets/d/${info.id}/export?format=csv${gidParam}`,
  ];
}

/** Direct CSV download link to show the user if automatic fetching fails. */
export function getGoogleSheetCsvDownloadLink(input: string): string | null {
  const info = parseGoogleSheetLink(input);
  if (!info || !info.id) return null;
  const gidParam = info.gid ? `&gid=${info.gid}` : '';
  return info.kind === 'published'
    ? `https://docs.google.com/spreadsheets/d/e/${info.id}/pub?output=csv${gidParam}`
    : `https://docs.google.com/spreadsheets/d/${info.id}/export?format=csv${gidParam}`;
}

function looksLikeHtml(text: string): boolean {
  const head = text.slice(0, 500).trim().toLowerCase();
  return head.startsWith('<!doctype html') || head.startsWith('<html') || head.includes('<head');
}

/** Converts an Apps Script JSON payload (array of arrays or array of objects) into rows. */
function rowsFromAppsScriptJson(data: any): any[] {
  const payload = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : null;
  if (!payload || payload.length === 0) {
    throw new Error('The Apps Script link did not return any rows.');
  }
  if (Array.isArray(payload[0])) {
    const headers: string[] = payload[0].map((h: any) => String(h ?? '').trim());
    return payload.slice(1).map((row: any[]) => {
      const obj: Record<string, any> = {};
      headers.forEach((h, i) => {
        if (h) obj[h] = row[i] ?? '';
      });
      return obj;
    });
  }
  return payload;
}

/**
 * Downloads the rows of a Google Sheet from a share link.
 * The sheet must be shared as "Anyone with the link can view" (or published),
 * or be exposed through a Google Apps Script web app.
 */
export async function fetchGoogleSheetRows(input: string, fetchImpl: typeof fetch = fetch): Promise<any[]> {
  const info = parseGoogleSheetLink(input);
  if (!info) {
    throw new Error('This does not look like a Google Sheets link. Open the sheet, tap Share → Copy link, and paste it here.');
  }

  if (info.kind === 'apps-script') {
    const response = await fetchImpl(info.url);
    if (!response.ok) throw new Error(`Apps Script returned HTTP ${response.status}.`);
    const text = await response.text();
    try {
      return rowsFromAppsScriptJson(JSON.parse(text));
    } catch {
      if (looksLikeHtml(text)) throw new Error('The Apps Script link returned a web page instead of data. Deploy it with access "Anyone".');
      return parseSheetText(text);
    }
  }

  let sawPrivate = false;
  let lastError: unknown = null;

  for (const csvUrl of getGoogleSheetCsvUrls(info)) {
    try {
      const response = await fetchImpl(csvUrl);
      if (!response.ok) {
        if (response.status === 401 || response.status === 403 || response.status === 404) sawPrivate = true;
        continue;
      }
      const text = await response.text();
      if (looksLikeHtml(text)) {
        sawPrivate = true;
        continue;
      }
      const rows = parseSheetText(text);
      if (filterEmptyRows(rows).length > 0) return rows;
    } catch (err) {
      lastError = err;
    }
  }

  if (sawPrivate) {
    throw new Error('This Google Sheet is private. In Google Sheets tap Share → General access → "Anyone with the link" (Viewer), then try again.');
  }
  if (lastError) {
    throw new Error('Could not reach Google Sheets. Check your internet connection, or download the sheet as CSV and upload the file instead.');
  }
  throw new Error('The Google Sheet appears to be empty.');
}
