import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractReleaseDateText,
  extractVersionLabel,
  isPatchArticleTitle,
  parseArticleHtmlToPatchNote,
  parsePlainTextToPatchStructure,
} from '../src/lib/patchNotes';

test('isPatchArticleTitle detects official patch, DEV Comm, and special program titles', () => {
  assert.equal(isPatchArticleTitle("[The Pallid's End] Version DEV Comm"), true);
  assert.equal(isPatchArticleTitle('Version 5.6 Update Details: Paralogism'), true);
  assert.equal(isPatchArticleTitle('Rincian Pembaruan Versi 3.2 Honkai: Star Rail'), true);
  assert.equal(isPatchArticleTitle('Version 3.3 Special Program Preview'), true);
  assert.equal(isPatchArticleTitle('Catatan Versi 2.0 & Hadiah Anniversary'), true);

  // Non-patch articles should be rejected
  assert.equal(isPatchArticleTitle('Character Demo - Arlecchino: Lullaby'), false);
  assert.equal(isPatchArticleTitle('Official Wallpaper Collection Vol. 4'), false);
  assert.equal(isPatchArticleTitle('Fan Art Contest Winners Announcement'), false);
  assert.equal(isPatchArticleTitle(''), false);
});

test('extractVersionLabel extracts normalized version badges', () => {
  assert.equal(
    extractVersionLabel(
      "[The Pallid's End] Version DEV Comm",
      'Version 2.0 [The Pallid\'s End] is set to launch on Jan. 7, 2027.'
    ),
    'v2.0'
  );
  assert.equal(extractVersionLabel('Rincian Pembaruan Versi 5.6'), 'v5.6');
  assert.equal(extractVersionLabel('Patch Notes Ver. 3.2.1'), 'v3.2.1');
  assert.equal(extractVersionLabel('Developer Discussion: QoL Changes'), 'Dev Notes');
  assert.equal(extractVersionLabel('Acara Khusus Livestream Preview'), 'Livestream');
});

test('extractReleaseDateText finds English and Indonesian release dates', () => {
  assert.equal(
    extractReleaseDateText('Version 2.0 is set to launch on Jan. 7, 2027.'),
    'Jan. 7, 2027'
  );
  assert.equal(
    extractReleaseDateText('Pembaruan akan dirilis pada 15 Februari 2027.'),
    '15 Februari 2027'
  );
});

test('parseArticleHtmlToPatchNote structures headings, bullets, summary, and highlights', () => {
  const sampleHtml = `
    <article>
      <p>Dear Endministrator, Version 2.0 [The Pallid's End] is set to launch on Jan. 7, 2027.</p>
      <p>In this DEV Comm, we walk through the new content and adjustments.</p>
      <h2>AIC Factory Updates And Improvements</h2>
      <p>A new management simulation mode arrives in Gypsosia.</p>
      <ul>
        <li>Habsite Development: build settlements and earn Tasselite.</li>
        <li>AIC Factory Running Mode: up to 2 regions in Live-Run, others in Auto-Run.</li>
      </ul>
      <h2>1st Anniversary Gifts</h2>
      <p>Endministrators can obtain over 18500 Oroberyls and 15 Headhunting Permits plus a free 6★ operator of choice.</p>
    </article>
  `;

  const parsed = parseArticleHtmlToPatchNote(sampleHtml, {
    id: 'endfield_patch_3821',
    gameId: 'endfield',
    title: "[The Pallid's End] Version DEV Comm",
    sourceUrl: 'https://endfield.gryphline.com/en-us/news/3821',
    publishedAt: Date.UTC(2026, 11, 29, 10, 30, 0),
  });

  assert.equal(parsed.versionLabel, 'v2.0');
  assert.equal(parsed.releaseDateText, 'Jan. 7, 2027');
  assert.equal(parsed.source, 'scraper');
  assert.equal(parsed.userEdited, false);
  assert.ok(parsed.summary.includes('Version 2.0'));
  assert.equal(parsed.sections.length, 2);
  assert.equal(parsed.sections[0].heading, 'AIC Factory Updates And Improvements');
  assert.equal(parsed.sections[0].bullets.length, 2);
  assert.ok(
    parsed.highlights.some((h) => h.includes('18500 Oroberyls')),
    'Should extract anniversary Oroberyl reward into highlights'
  );
});

test('parsePlainTextToPatchStructure handles plain text bulletins with dot bullets', () => {
  const plain = [
    'Dear Trailblazer, Version 3.4 launches on July 2, 2027.',
    'New Gameplay Updates',
    '· Added new Simulated Universe expansion.',
    '· Claim 1600 Stellar Jade from login event.',
  ].join('\n');

  const parsed = parsePlainTextToPatchStructure(plain);
  assert.equal(parsed.releaseDateText, 'July 2, 2027');
  assert.equal(parsed.sections.length, 1);
  assert.equal(parsed.sections[0].heading, 'New Gameplay Updates');
  assert.equal(parsed.sections[0].bullets.length, 2);
  assert.ok(parsed.highlights.some((h) => h.includes('1600 Stellar Jade')));
});
