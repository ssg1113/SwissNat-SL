import { describe, it, expect } from 'vitest';
import {
  calculateAgeAtCutoff,
  getNaturalCategoryForAge,
  validatePlayerAge,
  detectAgeGroupPreset,
} from '../src/core/ageValidator';
import {
  autoDetectColumns,
  reapplyTournamentConfig,
  assignTeamClubNumbers,
} from '../src/core/sanitizer';
import { buildRecordsFromRows } from '../src/core/sheetImport';
import { buildNatWorkbook, NAT_HEADERS } from '../src/core/natBuilder';
import type { TournamentConfig } from '../src/core/types';
import * as XLSX from 'xlsx';

describe('Cutoff Date Age Calculation (Age = Cutoff Date - Birthday)', () => {
  it('calculates exact years, months, and days on custom cutoff date', () => {
    // Cutoff: 2026-05-15, Birthday: 2016-08-20 -> 9 years, 8 months, 25 days
    const res = calculateAgeAtCutoff('20160820', '2026-05-15');
    expect(res).not.toBeNull();
    expect(res?.years).toBe(9);
    expect(res?.months).toBe(8);
    expect(res?.days).toBe(25);
    expect(res?.shortLabel).toBe('9y 8m');
    expect(res?.fullLabel).toBe('9y 8m 25d');
    expect(res?.effectiveAge).toBe(10); // Eligible for Under 10
  });

  it('enforces exact boundary rule: 10y 0m 0d is Under 10, while 10y 0m 1d moves to next group', () => {
    // Sri Lanka Schools Jan 31 cutoff: 2026-01-31
    const exact10 = calculateAgeAtCutoff('20160131', '2026-01-31');
    expect(exact10?.years).toBe(10);
    expect(exact10?.months).toBe(0);
    expect(exact10?.days).toBe(0);
    expect(exact10?.effectiveAge).toBe(10);

    const valExact10 = validatePlayerAge('Under 10 Boys', '20160131', '', '2026-01-31');
    expect(valExact10.isValid).toBe(true);
    expect(valExact10.isOverAge).toBe(false);

    // 1 day older: born 2016-01-30 -> 10y 0m 1d on 2026-01-31 -> Over-age for Under 10!
    const oneDayOver = calculateAgeAtCutoff('20160130', '2026-01-31');
    expect(oneDayOver?.years).toBe(10);
    expect(oneDayOver?.months).toBe(0);
    expect(oneDayOver?.days).toBe(1);
    expect(oneDayOver?.effectiveAge).toBe(11);

    const valOver10 = validatePlayerAge('Under 10 Boys', '20160130', '', '2026-01-31', undefined, 'even');
    expect(valOver10.isValid).toBe(false);
    expect(valOver10.isOverAge).toBe(true);
    expect(valOver10.expectedCategory).toBe('Under 12 Boys');
    expect(valOver10.expectedClubNumber).toBe('121');
  });

  it('handles leap-year birthdays (Feb 29) accurately across Feb 28 and Mar 1 cutoffs', () => {
    const onFeb28 = calculateAgeAtCutoff('20160229', '2026-02-28');
    expect(onFeb28?.effectiveAge).toBe(10); // Still <= 10 on Feb 28, 2026

    const onMar01 = calculateAgeAtCutoff('20160229', '2026-03-01');
    expect(onMar01?.effectiveAge).toBe(11); // Already past 10th birthday on Mar 1, 2026
  });

  it('supports both Even (U06-U20) and Odd (U07-U19) age group brackets', () => {
    // Effective age 9:
    // - In Even brackets -> Under 10 Boys (#101)
    // - In Odd brackets  -> Under 09 Boys (#91)
    const evenCat = getNaturalCategoryForAge(9, '', undefined, undefined, 'even');
    expect(evenCat.category).toBe('Under 10 Boys');
    expect(evenCat.clubnumber).toBe('101');

    const oddCat = getNaturalCategoryForAge(9, '', undefined, undefined, 'odd');
    expect(oddCat.category).toBe('Under 09 Boys');
    expect(oddCat.clubnumber).toBe('91');

    const oddGirl = getNaturalCategoryForAge(14, 'f', undefined, undefined, 'odd');
    expect(oddGirl.category).toBe('Under 15 Girls');
    expect(oddGirl.clubnumber).toBe('152');

    expect(detectAgeGroupPreset(['Under 07 Boys', 'Under 09 Girls', 'Under 13 Boys'])).toBe('odd');
    expect(detectAgeGroupPreset(['Under 08 Boys', 'Under 10 Girls', 'Under 12 Boys'])).toBe('even');
  });
});

describe('Individual Event - Cutoff Age & Club Number Assignment', () => {
  it('calculates age and assigns Age Group & Clubnumber when sheet has no Category column', () => {
    const rawRows = [
      {
        'Player Name': 'K.G.Banuja Binuwara',
        'Date of Birth': '2018-06-15',
        Gender: 'Male',
        School: 'Rahula College Matara',
      },
      {
        'Player Name': 'H A D Bisakya',
        'Date of Birth': '2016-03-10',
        Gender: 'Female',
        School: 'Sujatha Vidyalaya Matara',
        'Playing Event': 'Rapid Event Only',
      },
    ];

    const config: TournamentConfig = {
      tournamentType: 'individual',
      cutoffDate: '2026-01-01',
      ageGroupPreset: 'even',
      autoAssignFromCutoff: true,
    };

    const { records } = buildRecordsFromRows(rawRows, 'surname_first', undefined, config.cutoffDate, config);
    expect(records).toHaveLength(2);

    // Player 1: 2026-01-01 - 2018-06-15 = 7y 6m 17d -> Under 08 Boys -> Club #81
    expect(records[0].calculatedAgeLabel).toBe('7y 6m');
    expect(records[0].Category).toBe('Under 08 Boys');
    expect(records[0].Clubnumber).toBe('81');

    // Player 2: 2026-01-01 - 2016-03-10 = 9y 9m 22d -> Under 10 Girls - Rapid Event Only -> Club #1022
    expect(records[1].calculatedAgeLabel).toBe('9y 9m');
    expect(records[1].Category).toBe('Under 10 Girls - Rapid Event Only');
    expect(records[1].Clubnumber).toBe('1022');
  });

  it('recalculates categories & Clubnumbers when cutoff date shifts by 1 year', () => {
    const rawRows = [
      {
        'Player Name': 'M.D. Thisath Nethmika',
        'Date of Birth': '2016-05-12',
        Gender: 'Boys',
        Category: 'Under 10 Boys',
        School: 'Godapitiya National School',
      },
    ];

    const config2026: TournamentConfig = {
      tournamentType: 'individual',
      cutoffDate: '2026-01-01',
      ageGroupPreset: 'even',
      autoAssignFromCutoff: true,
    };

    const { records } = buildRecordsFromRows(rawRows, 'surname_first', undefined, config2026.cutoffDate, config2026);
    expect(records[0].Category).toBe('Under 10 Boys');
    expect(records[0].Clubnumber).toBe('101');

    // Shift cutoff date to 2027-01-01 -> player is now 10y 7m 20d -> Under 12 Boys (#121)!
    const updated2027 = reapplyTournamentConfig(records, {
      ...config2026,
      cutoffDate: '2027-01-01',
    });
    expect(updated2027[0].calculatedAgeLabel).toBe('10y 7m');
    expect(updated2027[0].Category).toBe('Under 12 Boys');
    expect(updated2027[0].Clubnumber).toBe('121');
  });
});

describe('Team Event - Teammate Grouping, Board Ordering & 4-Digit Club Numbers', () => {
  it('auto-detects School, Team, and Board No. columns', () => {
    const headers = ['Timestamp', 'Player Full Name', 'Date of Birth', 'Gender', 'School', 'Team', 'Board No', 'Age Group'];
    const mapping = autoDetectColumns(headers);
    expect(mapping.school).toBe('School');
    expect(mapping.teamName).toBe('Team');
    expect(mapping.boardNumber).toBe('Board No');
  });

  it('groups interleaved teammates together, orders by Board 1..Reserve, and assigns unique <=4-digit Team Clubnumbers', () => {
    // Interleaved Google Form responses from multiple schools & teams
    const rawRows = [
      {
        'Player Name': 'Sahan Perera',
        Birthday: '2012-04-10',
        Gender: 'Boys',
        School: 'Royal College Colombo',
        Team: 'Team A',
        'Board No': 'Board 2',
        Category: 'Under 15 Boys',
      },
      {
        'Player Name': 'Nimal Fernando',
        Birthday: '2012-08-19',
        Gender: 'Boys',
        School: 'Ananda College Colombo',
        Team: 'A',
        'Board No': '1',
        Category: 'Under 15 Boys',
      },
      {
        'Player Name': 'Kasun Silva',
        Birthday: '2011-11-05',
        Gender: 'Boys',
        School: 'Royal College Colombo',
        Team: 'A', // Slight variation ("A" vs "Team A") - must normalize to same team!
        'Board No': '1',
        Category: 'Under 15 Boys',
      },
      {
        'Player Name': 'Ruwan Jayasinghe',
        Birthday: '2013-07-22', // Younger player (12y) playing up on U15 team!
        Gender: 'Boys',
        School: 'Royal College Colombo',
        Team: 'Team A',
        'Board No': 'Reserve 1',
        Category: 'Under 15 Boys',
      },
      {
        'Player Name': 'Dinesh Bandara',
        Birthday: '2012-02-14',
        Gender: 'Boys',
        School: 'Royal College Colombo',
        Team: 'B', // Team B of same school -> MUST get distinct Clubnumber!
        'Board No': '1',
        Category: 'Under 15 Boys',
      },
      {
        'Player Name': 'Shenumi Vihansa',
        Birthday: '2012-08-11',
        Gender: 'Girls',
        School: 'Visakha Vidyalaya Colombo',
        Team: 'A',
        'Board No': '1',
        Category: 'Under 15 Girls',
      },
    ];

    const teamConfig: TournamentConfig = {
      tournamentType: 'team',
      cutoffDate: '2026-01-31',
      ageGroupPreset: 'odd',
      autoAssignFromCutoff: false,
    };

    const { records } = buildRecordsFromRows(rawRows, 'surname_first', undefined, teamConfig.cutoffDate, teamConfig);
    expect(records).toHaveLength(6);

    // Every Clubnumber must be strictly <= 4 digits (Swiss-Manager ClubNo max 4-digits rule)
    for (const r of records) {
      expect(r.Clubnumber.length).toBeGreaterThanOrEqual(3);
      expect(r.Clubnumber.length).toBeLessThanOrEqual(4);
      expect(Number(r.Clubnumber)).toBeLessThanOrEqual(9999);
    }

    // Royal College Team A has 3 players (Kasun Board 1, Sahan Board 2, Ruwan Reserve 1)
    const royalTeamA = records.filter(r => r.ClubName.includes('Royal College') && r.ClubName.includes('Team A'));
    expect(royalTeamA).toHaveLength(3);
    expect(royalTeamA[0].Clubnumber).toBe('1501');
    expect(royalTeamA[1].Clubnumber).toBe('1501');
    expect(royalTeamA[2].Clubnumber).toBe('1501');

    // Verify Board ordering inside Royal College Team A: Board 1 -> Board 2 -> Reserve 1
    expect(royalTeamA[0].LastName).toBe('Silva'); // Board 1
    expect(royalTeamA[1].LastName).toBe('Perera'); // Board 2
    expect(royalTeamA[2].LastName).toBe('Jayasinghe'); // Reserve 1 (younger player stays on Team #1501!)

    // Ananda College Team A gets #1502, Royal College Team B gets #1503
    const anandaTeamA = records.find(r => r.ClubName.includes('Ananda College'))!;
    const royalTeamB = records.find(r => r.ClubName.includes('Royal College') && r.ClubName.includes('Team B'))!;
    expect(anandaTeamA.Clubnumber).toBe('1502');
    expect(royalTeamB.Clubnumber).toBe('1503');

    // Visakha Vidyalaya (Under 15 Girls -> prefix 50 + 15 = 65 -> #6501)
    const visakha = records.find(r => r.ClubName.includes('Visakha'))!;
    expect(visakha.Clubnumber).toBe('6501');

    // Sequential ID_No 1..6 after team & board sorting
    expect(records.map(r => r.ID_No)).toEqual(['1', '2', '3', '4', '5', '6']);

    // Verify exported NAT workbook still has exact 13 Swiss-Manager columns
    const wb = buildNatWorkbook(records);
    const natRows = XLSX.utils.sheet_to_json<any[]>(wb.Sheets['Nat'], { header: 1 });
    expect(natRows[0]).toEqual(NAT_HEADERS);
    expect(natRows[0]).toHaveLength(13);
  });

  it('flags missing team/school name in Team Event without merging unrelated blank rows', () => {
    const records: any[] = [
      {
        id: '1',
        ID_No: '1',
        LastName: 'Perera',
        FirstName: 'Kasun',
        Sex: '',
        Fed: 'SRI',
        Clubnumber: '',
        ClubName: '',
        Birthday: '20140510',
        Rtg_Nat: '',
        Fide_No: '',
        Rtg_Int: '',
        Title: '',
        K: '',
        Category: 'Under 13 Boys',
        rawName: 'Kasun Perera',
        rawSchool: '',
        flags: [],
      },
    ];
    const assigned = assignTeamClubNumbers(records);
    expect(assigned[0].Clubnumber).toBe('');
    expect(assigned[0].flags).toContain('Missing Team Name');
  });
});
