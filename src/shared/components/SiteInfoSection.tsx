import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  FileSpreadsheet,
  Languages,
  FileCheck2,
  Zap,
  Layers,
  ShieldCheck,
  Smartphone,
  BadgeCheck,
  Lock,
  Hash,
  ArrowRight,
  Calendar,
  Users,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

const TRUST_POINTS = [
  'Built by a National Arbiter for Individual & Team chess tournaments',
  'No installation or account needed',
  'Works on PC and phone, even with poor internet',
];

const FEATURE_BLOCKS: { icon: LucideIcon; color: string; title: string; body: string }[] = [
  {
    icon: FileSpreadsheet,
    color: 'var(--accent-gold)',
    title: 'Turn Individual & Team Sheets Into a Clean NAT List',
    body:
      'Upload the Excel (.xlsx, .xls) or CSV export from your Google Form, paste rows straight from Google Sheets, or ' +
      'load a shared sheet link. SwissNat SL detects English and Sinhala headers automatically, and in Team Event mode ' +
      'expands 1-row-per-team sheets (e.g. Name - Player 1..7, FIDE ID - Player 1..7) into 1 row per player in exact ' +
      'board order without mixing teams.',
  },
  {
    icon: Calendar,
    color: 'var(--accent-cyan)',
    title: 'Cutoff Date Age Calculation & Custom Categories',
    body:
      'In Individual Events, enter your tournament Age Cutoff Date (FIDE Jan 1, Schools Jan 31, or any custom date) and ' +
      'SwissNat SL calculates Age = Cutoff Date − Player\'s Birthday. Choose Even (U06–U20), Odd (U07–U19), Auto-Detect, ' +
      'or Custom Categories—by pasting unorganized text from WhatsApp/PDFs/Forms or adding divisions one by one—to ' +
      'assign Club Numbers or flag over-age and category mismatches.',
  },
  {
    icon: Languages,
    color: 'var(--accent-emerald)',
    title: 'Sri Lankan Names, Split the Right Way',
    body:
      'Initials are cleaned without being merged ("S.S.Gayashan" becomes "S S Gayashan"), compound surnames like ' +
      '"De Silva" are recognized, and Sinhala or Tamil names and school names are converted to English. Anything ' +
      'that looks wrong can be swapped or edited in one click.',
  },
  {
    icon: FileCheck2,
    color: 'var(--accent-cyan)',
    title: 'Files That Import Into Swiss-Manager First Time',
    body:
      'Swiss-Manager is strict: exact column names and order, an 8-digit YYYYMMDD birthday, a 32-character name limit, ' +
      'a 35-character club name limit, max 4-digit Club Numbers, and the old Excel 97-2003 format. SwissNat SL builds ' +
      'the .xls file with both Nat and Help sheets in exactly that structure.',
  },
];

const STEPS = [
  'Select Individual Event (set your Age Cutoff Date and pick Even, Odd, Auto-Detect, or Custom Categories) or Team Event in Step 1.',
  'Import registrations: upload an Excel or CSV file (including 1-row-per-team Player 1..7 sheets), paste rows, or load a shared Google Sheet link.',
  'Review players in the table — check calculated ages or board order, group by Club# or Team, fix flagged rows in one click, or edit any cell.',
  'Download the master .xls or pick a specific age division to export separately (or share it directly from your phone).',
  'In Swiss-Manager, open Specials → Options → Rating lists → Import rating list, choose "NAT rating list", and import the .xls file.',
];

const BENEFIT_CARDS: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: Zap,
    title: 'Ready in Seconds, Not Hours',
    body: 'Hundreds of registrations are cleaned at once, so you only check the few rows that need a human eye.',
  },
  {
    icon: Calendar,
    title: 'Cutoff Date & Custom Age Groups',
    body: 'Calculates Age = Cutoff Date − Birthday and supports Even, Odd, Auto-Detect, or pasted/custom age brackets.',
  },
  {
    icon: Users,
    title: '1-Row Team Sheet Expansion',
    body: 'Converts wide team sheets (Player 1..7) into 1 row per player in exact board order while keeping every team separate.',
  },
  {
    icon: Hash,
    title: 'Club Numbers for Individual & Team Events',
    body: 'Assigns Individual codes (61, 62, 611–613) by division/event, and unique max-4-digit Team codes (e.g. 801, 5801).',
  },
  {
    icon: Languages,
    title: 'Sinhala & Tamil Support',
    body: 'Player and school names in Sinhala, Tamil, or mixed English are converted to standard English text.',
  },
  {
    icon: Layers,
    title: 'Separate Files per Division',
    body: 'Download one master file, or a separate NAT file for Under-08, Under-10, Under-15, Open, and other categories.',
  },
  {
    icon: BadgeCheck,
    title: 'Clean FIDE IDs, Ratings & Birthdays',
    body: 'NIC numbers, "No", and "නැත" entries are removed from FIDE IDs, combined cells like "1416 blitz" split cleanly, and dates become YYYYMMDD.',
  },
  {
    icon: Smartphone,
    title: 'Works on Any Device',
    body: 'Use it on PC, install the PWA to your home screen, or use the Android APK at venues with weak internet.',
  },
  {
    icon: Lock,
    title: 'Your Data Stays on Your Device',
    body: 'Files are processed locally in your browser or app. Player details are not uploaded to a SwissNat SL server.',
  },
];

const FAQS: { q: string; a: string }[] = [
  {
    q: 'Is SwissNat SL free to use?',
    a: 'Yes. It is free and you do not need to create an account or sign in.',
  },
  {
    q: 'What is the difference between Individual Event and Team Event?',
    a: 'Individual Event uses your Age Cutoff Date and bracket settings (Even, Odd, Auto-Detect, or Custom Categories) to calculate ages, flag mismatches, and assign division Club Numbers. Team Event hides the Cutoff Date, automatically expands 1-row-per-team sheets into 1 row per player in exact board order without mixing teams, and assigns a unique 3–4 digit Club Number to each team.',
  },
  {
    q: 'How does the Age Cutoff Date work in Individual Events?',
    a: 'SwissNat SL calculates Age = Cutoff Date − Player\'s Birthday using presets like Jan 1 (FIDE), Jan 31 (Schools), or any custom date you pick. You can either assign every player\'s Age Group & Club# automatically from their birthday, or keep the sheet\'s registered division while flagging over-age and mismatch players for 1-click correction.',
  },
  {
    q: 'Can I enter custom age group categories?',
    a: 'Yes. Choose "Custom Categories" in Step 1, then either paste messy/unorganized text from WhatsApp circulars, PDFs, or Google Forms (for example "Under 06, U08, U10, U12, U15, Over 15 Open" or "6, 8, 10, 12, 15"), add categories one by one with Under/Over/Open and gender options, or load a starter template.',
  },
  {
    q: 'How do Team Event spreadsheets work when one row holds a whole team?',
    a: 'Sheets with columns such as School Name, Age Group, Name - Player 1..7, and FIDE ID - Player 1..7 expand automatically into 1 row per player in board order. Blank or placeholder slots like "No", "0", or "-" are skipped, and separate teams from the same school (such as A Team and B Team, or same-named rows) never get mixed together.',
  },
  {
    q: 'How are club numbers assigned for Individual and Team events?',
    a: 'For Individual Events, Under divisions use Age + 1 for boys/open or 2 for girls (Under 06 Boys = 61, Under 06 Girls = 62, Under 10 Boys = 101); Over divisions use 200 + age + 1/2 (Over 15 Open = 216); and an optional 3rd digit separates Playing Events (1 = Blitz only, 2 = Rapid only, 3 = Both events, e.g. 611, 612, 613). For Team Events, each team gets a unique 3–4 digit Club Number grouped by division and gender (for example U08 Boys = 801, 802…, U08 Girls = 5801, 5802…, U15 Boys = 1501, 1502…, U15 Girls = 6501, 6502…), shared by every player on that team.',
  },
  {
    q: 'Which file types can I import?',
    a: 'Excel (.xlsx and .xls) and .csv files — for both standard 1-row-per-player lists and 1-row-per-team wide sheets. You can also paste rows copied from Google Sheets, or load a Google Sheet shared as "Anyone with the link can view".',
  },
  {
    q: 'My form has a separate "Playing Event" column. Will it be used?',
    a: 'Yes. A column such as "Playing Event" or "ක්‍රීඩා කරන ඉසව්ව" is detected automatically and added to the category, for example "Under 10 Open (2016 & 2017) - Rapid Event Only". Each event then gets its own club number and can be downloaded as its own file.',
  },
  {
    q: 'Should I download .xls or .xlsx?',
    a: 'Use .xls for Swiss-Manager. It is the Excel 97-2003 format Swiss-Manager expects. The .xlsx file is only for viewing or editing in modern Excel.',
  },
  {
    q: 'My Google Sheet link does not load. What should I do?',
    a: 'Check that the sheet is shared as "Anyone with the link can view". If it still fails, open the sheet, press Ctrl+A and Ctrl+C, and paste the rows using the "Paste from Clipboard" option.',
  },
  {
    q: 'A name was split the wrong way round. How do I fix it?',
    a: 'Use the swap button on that row to switch Last Name and First Name, or swap all filtered rows at once. You can also edit any cell directly in the table.',
  },
  {
    q: 'Can I use it without internet?',
    a: 'Yes. Once the site has loaded (or after installing the PWA to your home screen or installing the Android APK), cleaning and exporting work offline. Loading a Google Sheet link still needs a connection.',
  },
  {
    q: 'Can I trust the results without checking them?',
    a: 'Please always review before exporting. Some names are ambiguous, and a valid-looking FIDE ID may not belong to that player. The tool does the heavy lifting; the arbiter has the final say.',
  },
];

interface SiteInfoSectionProps {
  onGetStarted?: () => void;
}

export const SiteInfoSection: React.FC<SiteInfoSectionProps> = ({ onGetStarted }) => {
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  return (
    <div className="site-info">
      {/* Intro */}
      <section className="site-info-intro">
        <h2 className="site-info-h2">Free Swiss-Manager NAT File Generator</h2>
        <p className="site-info-lead">
          SwissNat SL turns Individual and Team chess registration sheets into a clean, ready-to-import NAT player
          list for Swiss-Manager, so arbiters spend less time fixing spreadsheets and more time running the tournament.
        </p>
        <ul className="site-info-trust">
          {TRUST_POINTS.map(point => (
            <li key={point}>
              <CheckCircle2 size={16} color="var(--accent-emerald)" />
              <span>{point}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Alternating feature blocks */}
      <section className="site-info-features">
        {FEATURE_BLOCKS.map(({ icon: Icon, color, title, body }, i) => (
          <div key={title} className={`site-info-feature${i % 2 === 1 ? ' reverse' : ''}`}>
            <div className="site-info-feature-art">
              <Icon size={64} color={color} strokeWidth={1.4} />
            </div>
            <div className="site-info-feature-text">
              <h3 className="site-info-h3">{title}</h3>
              <p>{body}</p>
            </div>
          </div>
        ))}
      </section>

      {/* How to */}
      <section className="site-info-panel">
        <h2 className="site-info-h2">How To Create a Swiss-Manager NAT File</h2>
        <ol className="site-info-steps">
          {STEPS.map((step, i) => (
            <li key={step}>
              <span className="site-info-step-num">{i + 1}</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* Benefit cards */}
      <section>
        <h2 className="site-info-h2" style={{ textAlign: 'center' }}>Built for Tournament Day</h2>
        <div className="site-info-grid">
          {BENEFIT_CARDS.map(({ icon: Icon, title, body }) => (
            <div key={title} className="site-info-card">
              <Icon size={22} color="var(--accent-gold)" />
              <h3 className="site-info-h3 small">{title}</h3>
              <p>{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="site-info-panel">
        <h2 className="site-info-h2">SwissNat SL FAQs</h2>
        <div>
          {FAQS.map((item, i) => {
            const isOpen = openFaq === i;
            return (
              <div key={item.q} className="site-info-faq">
                <button type="button" onClick={() => setOpenFaq(isOpen ? null : i)} aria-expanded={isOpen}>
                  <span>{item.q}</span>
                  <ChevronDown
                    size={18}
                    style={{ flexShrink: 0, transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease' }}
                  />
                </button>
                {isOpen && <p className="animate-fade-in">{item.a}</p>}
              </div>
            );
          })}
        </div>
      </section>

      {/* Closing banner */}
      <section className="site-info-cta">
        <ShieldCheck size={32} color="#ffffff" />
        <h2>Spend Less Time on Spreadsheets</h2>
        <p>Prepare your next tournament's player list in minutes, on any device.</p>
        {onGetStarted && (
          <button type="button" onClick={onGetStarted}>
            Start Importing <ArrowRight size={16} />
          </button>
        )}
      </section>
    </div>
  );
};
