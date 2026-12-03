/**
 * SwissNat SL - Type Definitions
 * Targeting Swiss-Manager National Rating / Player List Import (RatingNat.DAT)
 */

export interface RawPlayerRow {
  id?: string;
  timestamp?: string;
  fullName?: string;
  birthday?: string;
  gender?: string;
  category?: string;
  school?: string;
  fideId?: string;
  rating?: string;
  title?: string;
  kFactor?: string;
  [key: string]: any;
}

export type SplitMode = 'surname_first' | 'initials_first';

export type TournamentType = 'individual' | 'team';

export type AgeGroupPreset = 'even' | 'odd' | 'auto' | 'custom';

export type CustomCategoryGender = 'both' | 'boys' | 'girls';

export interface CustomAgeCategory {
  id: string; // e.g. 'under_15_both', 'over_15_boys', 'open_both'
  type: 'under' | 'over' | 'open';
  age: number; // Numeric limit for 'under'/'over', 0 for 'open'
  gender: CustomCategoryGender; // 'both' splits into Boys/Girls automatically; 'boys' = Boys/Open; 'girls' = Girls only
  label: string; // Canonical label, e.g. 'Under 15', 'Under 15 Boys', 'Over 15 Open', 'Open Category'
}

export interface TournamentConfig {
  /** Whether this tournament is an Individual event or a Team event */
  tournamentType: TournamentType;
  /** Cutoff date in YYYY-MM-DD format used for Age = Cutoff Date - Player's Birthday */
  cutoffDate: string;
  /** Age bracket preset: 'even' (U6-U20), 'odd' (U7-U19), 'auto', or 'custom' */
  ageGroupPreset: AgeGroupPreset;
  /** User-defined age categories used when ageGroupPreset === 'custom' */
  customCategories?: CustomAgeCategory[];
  /** When true, always assigns Category & Clubnumber from Cutoff Date - Birthday (overriding sheet category) */
  autoAssignFromCutoff?: boolean;
}

export interface NatRecord {
  id: string; // Internal unique id
  ID_No: string; // Col 1: Max 10 chars (Sequential integer 1, 2, 3... or national ID)
  LastName: string; // Col 2: Full Last Name (all letters included)
  FirstName: string; // Col 3: Full First Name (all letters included)
  Sex: string; // Col 4: 'f' for female, blank for male
  Fed: string; // Col 5: Default 'SRI'
  Clubnumber: string; // Col 6: Club Number (max 4 digits in Swiss-Manager)
  ClubName: string; // Col 7: Full School / Club / Team Name (all letters included)
  Birthday: string; // Col 8: YYYYMMDD
  Rtg_Nat: string; // Col 9: National Rating
  Fide_No: string; // Col 10: FIDE ID
  Rtg_Int: string; // Col 11: International Rating
  Title: string; // Col 12: GM, IM, FM, CM, WGM, WIM, WFM, WCM
  K: string; // Col 13: 40, 30, 20, 10
  Category: string; // Extra field for division filtering (e.g. Under 08 Boys)
  rawName: string; // Original raw name for arbiter transparency
  rawSchool: string; // Original school / team input
  rawCategory?: string; // Original category from imported sheet (if any)
  rawClubnumber?: string; // Original explicit club number from imported sheet (if any)
  teamRowId?: string; // Unique source team row identifier (prevents mixing separate team rows)
  boardNumber?: number; // Optional board order (1, 2, 3, 4, Reserve...) for Team Events
  boardLabel?: string; // Display label for board (e.g. 'Board 1', 'Reserve')
  teamName?: string; // Optional team designation (e.g. 'Team A')
  flags: string[]; // Sanitization audit notes (e.g. 'Transliterated', 'NIC Rejected')
  calculatedAgeYears?: number; // Completed years on cutoff date (Cutoff Date - Birthday)
  calculatedAgeLabel?: string; // Short age string on cutoff date (e.g. '9y 7m')
  calculatedAgeFull?: string; // Full age string on cutoff date (e.g. '9y 7m 20d')
  effectiveAge?: number; // Effective Under-X integer age threshold on cutoff date
  dobCategory?: string; // Natural category derived from Cutoff Date - Birthday
  dobClubnumber?: string; // Natural Club Number derived from Cutoff Date - Birthday
  ageMismatchReason?: string; // Detailed audit reason for age category discrepancy
  isOverAge?: boolean; // Strictly over the age limit for the registered category
}

export interface ColumnMapping {
  fullName: string;
  firstName?: string;
  lastName?: string;
  birthday: string;
  gender: string;
  category: string;
  event?: string; // Playing event column (Blitz only / Rapid only / Both)
  school: string;
  teamName?: string; // Team name / Team A/B column for Team Events
  boardNumber?: string; // Board number column for Team Events
  fideId: string;
  rating: string;
  nationalRating?: string;
  title?: string;
  kFactor?: string;
  clubnumber?: string;
}

export interface QATestResult {
  testId: string;
  sourceRow: string;
  rawInput: Record<string, string>;
  expected: Record<string, string>;
  actual: Record<string, string>;
  passed: boolean;
  notes?: string;
}
