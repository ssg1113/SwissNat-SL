import { describe, it, expect } from 'vitest';
import { parseSheetText, buildRecordsFromRows, detectWideTeamColumns } from '../src/core/sheetImport';
import { buildNatWorkbook, NAT_HEADERS } from '../src/core/natBuilder';
import type { TournamentConfig } from '../src/core/types';
import * as XLSX from 'xlsx';

const SAMPLE_WIDE_TEAM_CSV = `Timestamp,Email Address,School Name,Age Group,Name - Player 1 ,"FIDE ID - Player 1 (If No FIDE ID Type ""NO"")",Name - Player 2,"FIDE ID - Player 2 (If No FIDE ID Type ""NO"")",Name - Player 3,"FIDE ID - Player 3 (If No FIDE ID Type ""NO"")","Name - Player 4
","FIDE ID - Player 4 (If No FIDE ID Type ""NO"")",Name - Player 5,"FIDE ID - Player 5 (If No FIDE ID Type ""NO"")",Name - Player 6,"FIDE ID - Player 6 (If No FIDE ID Type ""NO"")",Name - Player 7,"FIDE ID - Player 7 (If No FIDE ID Type ""NO"")"
2026-10-27 20:30:47,ddcgrangiz92918@gmail.com,Ananda College - Colombo 10,Under 08 Boys,R.A.S.D.  Bometh Ranawaka,80862195,W.O.C. premarathna,80897142,A.P. Pannigalagamage,80872212,M.B.T. Thedasvin,80877940,S.A.C. Sasmika,No,W.M.S.T.B. Wijesinghe,No,G.S.A.De Alwis,No
2026-10-29 17:29:34,madusankasrisenadilankara@gmail.com,Asian Grammar School - Colombo,Under 08 Boys,M.D. Owen Nithisanda  ,N0,H.A Okindu Jevin  ,NO,K.D Yuvin Vinmeth   ,NO,G.G Dilana Udeesha   ,NO,Vonal S.Thenabadu   ,NO,J.A Sayum Dinsith,no,no,no
2026-10-29 14:44:23,bwinternationalschool@gmail.com,"British Way International School, Nittambuwa ",Under 08 Boys,W. Mihin Veemansa ,NO,Yusala Nethvidu Rajapaksha ,NO,Naqeeb Mohamed Najad,NO,Nirwan Daviththra Weerakoon,NO,Vidwan Bawaththra Weerakoon,NO,K. V. Sithika Sasvindu,NO,-,-
2026-10-29 19:33:48,careycollege.colombo8@gmail.com,Carey College,Under 08 Boys,Sasviru Dihen Senevirathne,0,M.Reyan Roshon,0,D.P.Euan Eathan,0,Dinal Prabashevere Aananda,0,Chenul Yensitha Kariyawasam,0,0,0,0,0
2026-10-28 15:00:31,kirillawala.pv@gmail.com,Kirilawala Primary School,Under 08 Boys,K.D.Navod Dhrmadasa,NO,2\tK.L.G.N.Abhises Gamage,NO,D.I.Methusha Samarawickrama ,NO,K.S.N.Lakmal ,NO,J.Sathsillu Wijesinghe ,NO,P.N.Nenuka Fernando,NO,T.Damsara ,NO
2026-10-29 16:56:15,lakminit92@gmail.com,NG Harishchandra college ,Under 08 Boys,T.D.THENUPA YEVON ,NO FIDE ID ,K.T.UMANDA FERNANDO,NO FIDE ID,H.R.DANUJA SENUMITHA,NO FIDE ID,K.T.V.DINUWARA KOLOMBATHANTHRI,NO FIDE ID,I. YUWEN  GAMAGE ,NO FIDE ID,G.L.A.RUSANDU KETHNULA,NO FIDE ID,M.DAHAM NETHSARA ,NO FIDE ID 
2026-10-29 21:18:22,sahasrasasindu200@gmail.com,Sri Parakrama Maha Vidyalaya,Under 08 Boys,Tharuk Damsara,No,A Rehindu Reshmina De Alvis,No,M Julitha Gaveen Fernando,No,M Lohithya Ganindu,No,Mithum  Hasaranga,No,T Thewiru Sanketh,No,No Player,No
,,,,,,,,,,,,,,,,,
2026-10-28 17:54:14,ishanvithanage.m@gmail.com,Agamethi Balika Maha Vidyalaya - Panadura ,Under 08 Girls,B L Thinuli Akenya,NO,W M Senuri Umangana,No,K Dinuki Diyamga,No,K Yasara Ranuki Sayanjana Perera,No,H A Sanithi Yenara,No,J A Vinuki Ayasari,No,G W Thinuli Kethani Sehansa Gunathilaka,No
2026-10-28 13:50:24,panaduramethodist@gamail.com,"Methodist Primary School, Panadura",Under 08 Girls,G.L.Devli Dahamya,575013088,B.H.Dinithi Sandara,No,A. Sanuki Pawanya,No,W. Senuli Sehansa,No,N.G. Jesandi Udamya,No,U.A. Binaya Mandulee,No,K.L.Dehansa Nimsadi,No
2026-10-28 15:03:34,chithrauoc21447@gmail.com,"Methodist Primary School, Panadura.",Under 08 Girls,G.L. Devli Dahamya,575013088,B.H. Dinithi Sandara,No,I.A. Sanuki Pawanya,No,W. Senuli Sehansa,No,N.G. Jesandi Udamya,No,U.A. Binaya Mandulee,No,K.L. Dehansa Nimsadi,No
2026-10-29 09:23:07,cha.950531@gmail.com,"ST.PETER\`S COLLEGE, NEGOMBO.",Under 08 Girls,Anne Rashini Promodya Fernando,NO,W Senushi Dinaya Fernando ,NO,W Sanushi Diyana Fernando,NO,M A Rishmi Gaveshi Mallawaarachchi ,NO,R M D Pinidi Aradya ,NO,K Romeli Mishael Perera ,NO,NO PLAYER,NO
`;

describe('Wide 1-Row-Per-Team Sheet Import (Real Sri Lankan Inter-School Team Format)', () => {
  const teamConfig: TournamentConfig = {
    tournamentType: 'team',
    cutoffDate: '2026-01-01',
    ageGroupPreset: 'even',
    autoAssignFromCutoff: false,
  };

  it('detects all 7 numbered player slots even with newlines and quotes in headers', () => {
    const rawRows = parseSheetText(SAMPLE_WIDE_TEAM_CSV);
    const headers = Object.keys(rawRows[0]);
    const detection = detectWideTeamColumns(headers);

    expect(detection.isWideTeamFormat).toBe(true);
    expect(detection.schoolHeader).toBe('School Name');
    expect(detection.categoryHeader).toBe('Age Group');
    expect(detection.slots).toHaveLength(7);
    expect(detection.slots.map(s => s.displayNumber)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(detection.slots.every(s => Boolean(s.nameHeader && s.fideIdHeader))).toBe(true);
  });

  it('expands 1 row per team into 1 row per player, skips placeholders, never mixes teams, and assigns Age Group + Team sequence Clubnumbers', () => {
    const rawRows = parseSheetText(SAMPLE_WIDE_TEAM_CSV);
    const result = buildRecordsFromRows(rawRows, 'surname_first', undefined, undefined, teamConfig);

    expect(result.wasWideTeamSheet).toBe(true);
    // 7 Under 08 Boys teams + 4 Under 08 Girls teams = 11 valid teams (blank row skipped)
    expect(result.teamCount).toBe(11);

    // Expected player counts per team:
    // Boys: Ananda (7) + Asian Grammar (6, "no" skipped) + British Way (6, "-" skipped) + Carey (5, "0" skipped)
    //       + Kirilawala (7) + NG Harishchandra (7) + Sri Parakrama (6, "No Player" skipped) = 44 boys
    // Girls: Agamethi (7) + Methodist row 1 (7) + Methodist row 2 (7) + St. Peter's (6, "NO PLAYER" skipped) = 27 girls
    // Total = 71 players
    expect(result.records).toHaveLength(71);

    // 1. Ananda College - Colombo 10: Team 1 in Under 08 Boys -> Clubnumber "801"
    const anandaPlayers = result.records.slice(0, 7);
    expect(anandaPlayers.every(p => p.Clubnumber === '801')).toBe(true);
    expect(anandaPlayers.every(p => p.ClubName === 'Ananda College - Colombo 10')).toBe(true);
    expect(anandaPlayers.every(p => p.Sex === '')).toBe(true);
    expect(anandaPlayers[0].LastName).toBe('Ranawaka');
    expect(anandaPlayers[0].FirstName).toBe('R A S D Bometh');
    expect(anandaPlayers[0].Fide_No).toBe('80862195');
    expect(anandaPlayers[4].Fide_No).toBe(''); // "No" cleared

    // 2. Asian Grammar School: Team 2 in Under 08 Boys -> Clubnumber "802", 6 players, "N0" cleared
    const asianGrammar = result.records.filter(r => r.Clubnumber === '802');
    expect(asianGrammar).toHaveLength(6);
    expect(asianGrammar[0].Fide_No).toBe(''); // "N0" cleared cleanly without Invalid FIDE flag
    expect(asianGrammar[0].flags).toHaveLength(0);

    // 3. Carey College: Team 4 in Under 08 Boys -> Clubnumber "804", 5 players ("0" slots skipped)
    const carey = result.records.filter(r => r.Clubnumber === '804');
    expect(carey).toHaveLength(5);

    // 4. Kirilawala Primary School: Team 5 -> Clubnumber "805", leading "2\t" stripped from Player 2
    const kirilawala = result.records.filter(r => r.Clubnumber === '805');
    expect(kirilawala).toHaveLength(7);
    expect(kirilawala[1].LastName).toBe('Gamage');
    expect(kirilawala[1].FirstName).toBe('K L G N Abhises');

    // 5. NG Harishchandra College: Team 6 -> Clubnumber "806", "NO FIDE ID" cleared cleanly
    const harishchandra = result.records.filter(r => r.Clubnumber === '806');
    expect(harishchandra).toHaveLength(7);
    expect(harishchandra.every(p => p.Fide_No === '')).toBe(true);

    // 6. Girls Division: Agamethi Balika -> Team 1 in Under 08 Girls -> Clubnumber "5801", Sex "f"
    const agamethi = result.records.filter(r => r.Clubnumber === '5801');
    expect(agamethi).toHaveLength(7);
    expect(agamethi.every(p => p.Sex === 'f')).toBe(true);

    // 7. CRITICAL: Two separate rows of "Methodist Primary School, Panadura" MUST NOT BE MIXED!
    // Row 1 gets #5802 (7 players) and Row 2 gets #5803 (7 players)
    const methodistRow1 = result.records.filter(r => r.Clubnumber === '5802');
    const methodistRow2 = result.records.filter(r => r.Clubnumber === '5803');
    expect(methodistRow1).toHaveLength(7);
    expect(methodistRow2).toHaveLength(7);
    expect(methodistRow1[2].FirstName).toBe('A Sanuki');
    expect(methodistRow2[2].FirstName).toBe('I A Sanuki');

    // 8. ST.PETER`S COLLEGE, NEGOMBO. -> Clubnumber "5804", cleaned to "St. Peter's College - Negombo", 6 players
    const stPeters = result.records.filter(r => r.Clubnumber === '5804');
    expect(stPeters).toHaveLength(6);
    expect(stPeters[0].ClubName).toBe("St. Peter's College - Negombo");

    // 9. Export workbook check: exact 13 columns, sequential ID_No 1..71
    expect(result.records.map(r => r.ID_No)).toEqual(
      Array.from({ length: 71 }, (_, i) => String(i + 1))
    );
    const wb = buildNatWorkbook(result.records);
    const aoa = XLSX.utils.sheet_to_json<any[]>(wb.Sheets['Nat'], { header: 1 });
    expect(aoa[0]).toEqual(NAT_HEADERS);
    expect(aoa).toHaveLength(72); // 1 header + 71 player rows
  });

  it('handles >100 teams in a single Age Group with 4-digit Swiss-Manager-safe Clubnumbers', () => {
    const manyTeams = Array.from({ length: 120 }, (_, idx) => ({
      'School Name': `School Team ${idx + 1}`,
      'Age Group': 'Under 08 Boys',
      'Name - Player 1': `K.G. Player One`,
      'FIDE ID - Player 1': 'No',
      'Name - Player 2': `M.D. Player Two`,
      'FIDE ID - Player 2': 'No',
    }));

    const { records, teamCount } = buildRecordsFromRows(manyTeams, 'surname_first', undefined, undefined, teamConfig);
    expect(teamCount).toBe(120);
    expect(records).toHaveLength(240);

    // Team 1 -> 801, Team 99 -> 899, Team 100 -> 2800, Team 120 -> 2820
    expect(records[0].Clubnumber).toBe('801');
    expect(records[98 * 2].Clubnumber).toBe('899');
    expect(records[99 * 2].Clubnumber).toBe('2800');
    expect(records[119 * 2].Clubnumber).toBe('2820');

    // Every single team has a distinct <=4-digit Clubnumber
    const uniqueClubNos = new Set(records.map(r => r.Clubnumber));
    expect(uniqueClubNos.size).toBe(120);
    for (const c of uniqueClubNos) {
      expect(c.length).toBeLessThanOrEqual(4);
    }
  });
});
