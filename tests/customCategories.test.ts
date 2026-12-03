import { describe, it, expect } from 'vitest';
import {
  parseCustomCategoriesFromText,
  createCustomAgeCategory,
  getNaturalCategoryForAge,
  validatePlayerAge,
} from '../src/core/ageValidator';
import { reapplyTournamentConfig } from '../src/core/sanitizer';
import { buildRecordsFromRows } from '../src/core/sheetImport';
import type { TournamentConfig } from '../src/core/types';

describe('Custom Age Group Categories - Unorganized Text Parsing', () => {
  it('extracts categories cleanly from a messy WhatsApp tournament circular with noise', () => {
    const whatsappText = `
      🏆 Sri Lanka Open Youth Chess Championship 2026
      Date: 2026-05-15 | 7 Rounds | Entry Fee: Rs. 1500
      Contact: 0771234567
      Age Groups:
      • Under 06 (Born 2020 or after)
      • Under 08 (2018 & 2019)
      * Under 10
      1. Under 12
      2) Under 15
      - Over 15 Open
    `;

    const parsed = parseCustomCategoriesFromText(whatsappText);
    expect(parsed.map(c => c.label)).toEqual([
      'Under 06',
      'Under 08',
      'Under 10',
      'Under 12',
      'Under 15',
      'Over 15 Open',
    ]);
    expect(parsed[0].gender).toBe('both');
    expect(parsed[4].age).toBe(15);
    expect(parsed[5].type).toBe('over');
    expect(parsed[5].gender).toBe('boys');
  });

  it('expands grouped inline shorthand and slash-separated lists', () => {
    const commaGrouped = parseCustomCategoriesFromText('Under 6, 8, 10, 12, 15 and Open');
    expect(commaGrouped.map(c => c.label)).toEqual([
      'Under 06',
      'Under 08',
      'Under 10',
      'Under 12',
      'Under 15',
      'Open Category',
    ]);

    const slashGrouped = parseCustomCategoriesFromText('U07/U09/U11/U13/U15/U17/U20');
    expect(slashGrouped.map(c => c.label)).toEqual([
      'Under 07',
      'Under 09',
      'Under 11',
      'Under 13',
      'Under 15',
      'Under 17',
      'Under 20',
    ]);
  });

  it('handles Boys & Girls combined vs separate gender-specific divisions', () => {
    const text = `
      Under 08 Boys & Girls
      Boys: U10, U12
      Girls: U10, U12
      O15 Girls
      Over 15 Open
    `;
    const parsed = parseCustomCategoriesFromText(text);
    expect(parsed.map(c => `${c.label} (${c.gender})`)).toEqual([
      'Under 08 (both)',
      'Under 10 Boys (boys)',
      'Under 10 Girls (girls)',
      'Under 12 Boys (boys)',
      'Under 12 Girls (girls)',
      'Over 15 Open (boys)',
      'Over 15 Girls (girls)',
    ]);
  });

  it('handles Over, Above, X+ and Sinhala category texts', () => {
    const enOver = parseCustomCategoriesFromText('Under 11, Over 11, Above 15, 18+');
    expect(enOver.map(c => `${c.type}:${c.age}`)).toEqual([
      'under:11',
      'over:11',
      'over:15',
      'over:18',
    ]);

    const sinhala = parseCustomCategoriesFromText('අවුරුදු 06 න් පහළ, අවුරුදු 15 න් පහළ බාලිකා, විවෘත');
    expect(sinhala.map(c => `${c.type}:${c.age}:${c.gender}`)).toEqual([
      'under:6:both',
      'under:15:girls',
      'open:0:boys',
    ]);
  });

  it('supports bare number lists while ignoring non-category noisy numbers', () => {
    const bare = parseCustomCategoriesFromText('6, 8, 10, 12, 15');
    expect(bare.map(c => c.label)).toEqual([
      'Under 06',
      'Under 08',
      'Under 10',
      'Under 12',
      'Under 15',
    ]);

    const noiseOnly = parseCustomCategoriesFromText('Fee Rs. 1500, 7 rounds, call 0771234567');
    expect(noiseOnly).toEqual([]);

    const titleWithOpen = parseCustomCategoriesFromText(
      'Sri Lanka Open Chess Championship 2026\nRegistration Open\nU08, U10, U12'
    );
    expect(titleWithOpen.map(c => c.label)).toEqual(['Under 08', 'Under 10', 'Under 12']);
  });
});

describe('Custom Age Group Categories - Cutoff Matching & Club Numbers', () => {
  const customCategories = [
    createCustomAgeCategory('under', 6, 'both'),
    createCustomAgeCategory('under', 8, 'both'),
    createCustomAgeCategory('under', 10, 'both'),
    createCustomAgeCategory('under', 12, 'both'),
    createCustomAgeCategory('under', 15, 'both'),
    createCustomAgeCategory('over', 15, 'boys', 'Over 15 Open'),
  ];

  it('matches players across custom gaps (e.g. U12 -> U15 -> Over 15 Open) with exact Clubnumbers', () => {
    // Age 13 Boy -> Under 15 Boys (#151) even though gap from U12 to U15 is 3 years
    const boy13 = getNaturalCategoryForAge(13, '', undefined, undefined, 'custom', 'even', customCategories);
    expect(boy13.category).toBe('Under 15 Boys');
    expect(boy13.clubnumber).toBe('151');

    // Age 13 Girl -> Under 15 Girls (#152)
    const girl13 = getNaturalCategoryForAge(13, 'f', undefined, undefined, 'custom', 'even', customCategories);
    expect(girl13.category).toBe('Under 15 Girls');
    expect(girl13.clubnumber).toBe('152');

    // Age 16 Boy -> Over 15 Open (#216)
    const boy16 = getNaturalCategoryForAge(16, '', undefined, undefined, 'custom', 'even', customCategories);
    expect(boy16.category).toBe('Over 15 Open');
    expect(boy16.clubnumber).toBe('216');

    // Age 16 Girl with only "Over 15 Open" defined -> Over 15 Open (#216)
    const girl16 = getNaturalCategoryForAge(16, 'f', undefined, undefined, 'custom', 'even', customCategories);
    expect(girl16.category).toBe('Over 15 Open');
    expect(girl16.clubnumber).toBe('216');

    // Preserves Playing Event suffix on custom brackets
    const rapidBoy13 = getNaturalCategoryForAge(
      13,
      '',
      'Rapid Event Only',
      undefined,
      'custom',
      'even',
      customCategories
    );
    expect(rapidBoy13.category).toBe('Under 15 Boys - Rapid Event Only');
    expect(rapidBoy13.clubnumber).toBe('1512');
  });

  it('assigns custom categories during import and updates live via reapplyTournamentConfig', () => {
    const rawRows = [
      { Name: 'K G Banuja', Birthday: '2013-06-15', Gender: 'Male' }, // 12y 6m on 2026-01-01 -> effectiveAge 13
      { Name: 'H A D Bisakya', Birthday: '2010-03-20', Gender: 'Female' }, // 15y 9m on 2026-01-01 -> effectiveAge 16
    ];

    const evenConfig: TournamentConfig = {
      tournamentType: 'individual',
      cutoffDate: '2026-01-01',
      ageGroupPreset: 'even',
      autoAssignFromCutoff: true,
    };

    const { records } = buildRecordsFromRows(rawRows, 'surname_first', undefined, evenConfig.cutoffDate, evenConfig);
    expect(records[0].Category).toBe('Under 14 Boys');
    expect(records[0].Clubnumber).toBe('141');
    expect(records[1].Category).toBe('Under 16 Girls');
    expect(records[1].Clubnumber).toBe('162');

    // Switch live to Custom Categories [U06, U08, U10, U12, U15, Over 15 Open]
    const customUpdated = reapplyTournamentConfig(records, {
      ...evenConfig,
      ageGroupPreset: 'custom',
      customCategories,
    });

    expect(customUpdated[0].Category).toBe('Under 15 Boys');
    expect(customUpdated[0].Clubnumber).toBe('151');
    expect(customUpdated[1].Category).toBe('Over 15 Open');
    expect(customUpdated[1].Clubnumber).toBe('216');
    expect(customUpdated[1].Sex).toBe('f');

    // Verify validatePlayerAge respects custom bracket upper limits
    const overAgeCheck = validatePlayerAge(
      'Under 12 Boys',
      '20130615',
      '',
      '2026-01-01',
      undefined,
      'custom',
      'even',
      customCategories
    );
    expect(overAgeCheck.isOverAge).toBe(true);
    expect(overAgeCheck.expectedCategory).toBe('Under 15 Boys');
    expect(overAgeCheck.expectedClubNumber).toBe('151');
  });
});
