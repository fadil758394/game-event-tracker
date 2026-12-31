import * as cheerio from 'cheerio';
import { GameId, PatchNote, PatchNoteSection } from '@/types/event';

const PATCH_POSITIVE_PATTERNS: RegExp[] = [
  /\bdev\s*comm\b/i,
  /\bdeveloper(?:s|'s)?\s*(?:discussion|notes|radio|comm|talk|insights)\b/i,
  /\bversion\s+\d+(?:\.\d+)?\b/i,
  /\bversi\s+\d+(?:\.\d+)?\b/i,
  /\bver\.?\s*\d+\.\d+\b/i,
  /\bpatch\s*notes?\b/i,
  /\bupdate\s*(?:details|notes|summary|overview|notice|highlights)\b/i,
  /\bversion\s*(?:update|preview|briefing|guide|overview|highlights|summary)\b/i,
  /\bspecial\s*program\b/i,
  /\bacara\s*khusus\b/i,
  /\bcatatan\s*(?:versi|pembaruan|update)\b/i,
  /\b(?:rincian|detail|penjelasan|ringkasan)\s*(?:pembaruan|update|versi)\b/i,
  /\blivestream\s*(?:recap|summary|overview)\b/i,
  /\banniversary\b.*\b(?:update|version|dev|preview|summary)\b/i,
];

const PATCH_NEGATIVE_PATTERNS: RegExp[] = [
  /\b(?:wallpaper|merchandise|cosplay|fan\s*art|ost\s*album|ep\s*release|soundtrack)\b/i,
  /\b(?:character\s*demo|collected\s*miscellany|keeping\s*up\s*with\s*star\s*rail|myriad\s*celestia)\b/i,
];

const BULLET_PREFIX_RE = /^(?:[·•○●▪◆▸►\-*※]\s*|\d+[.)]\s+)/;

export function cleanWhitespace(input: unknown, maxLen?: number): string {
  if (typeof input !== 'string') return '';
  const cleaned = input.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  if (maxLen && cleaned.length > maxLen) {
    return `${cleaned.slice(0, maxLen - 1).trimEnd()}…`;
  }
  return cleaned;
}

export function isPatchArticleTitle(title: string): boolean {
  const normalized = cleanWhitespace(title);
  if (!normalized) return false;

  const hasPositive = PATCH_POSITIVE_PATTERNS.some((re) => re.test(normalized));
  if (!hasPositive) return false;

  // Allow DEV Comm / Update Details / Patch Notes even if other words appear
  if (/\b(?:dev\s*comm|patch\s*notes?|update\s*details|catatan\s*versi)\b/i.test(normalized)) {
    return true;
  }

  return !PATCH_NEGATIVE_PATTERNS.some((re) => re.test(normalized));
}

export function extractVersionLabel(title: string, bodyText = ''): string {
  const sources = [title, bodyText.slice(0, 1200)];
  for (const src of sources) {
    const versionMatch = src.match(
      /\b(?:version|versi|ver\.?|patch)\s*(\d+\.\d+(?:\.\d+)?)\b/i
    );
    if (versionMatch?.[1]) {
      return `v${versionMatch[1]}`;
    }
    const shortVMatch = src.match(/\bv(\d+\.\d+(?:\.\d+)?)\b/i);
    if (shortVMatch?.[1]) {
      return `v${shortVMatch[1]}`;
    }
  }

  if (/\bdev\s*comm\b/i.test(title)) return 'DEV Comm';
  if (/\b(?:special\s*program|acara\s*khusus)\b/i.test(title)) return 'Livestream';
  if (/\b(?:developer|dev)\s*(?:discussion|notes|radio)\b/i.test(title)) return 'Dev Notes';
  return 'Update';
}

export function extractReleaseDateText(text: string): string | undefined {
  const sample = text.slice(0, 1800);
  const patterns = [
    /(?:launch(?:es|ing)?|release(?:d|s)?|available|update(?:d)?|begins?)\s+on\s+([A-Z][a-z]{2,8}\.?\s+\d{1,2},?\s+\d{4})/i,
    /(?:dirilis|meluncur|tersedia|mulai)\s+pada\s+(\d{1,2}\s+[A-Za-z]+\s+\d{4})/i,
    /(\d{4}[/-]\d{1,2}[/-]\d{1,2})/,
  ];
  for (const re of patterns) {
    const match = sample.match(re);
    if (match?.[1]) {
      return cleanWhitespace(match[1], 40);
    }
  }
  return undefined;
}

function isLikelyHeadingLine(text: string): boolean {
  if (text.length < 4 || text.length > 110) return false;
  if (BULLET_PREFIX_RE.test(text)) return false;
  if (/[.!?]$/.test(text) && text.length > 60) return false;
  if (/^(?:dear|halo|hai|hello|terima kasih|thank you|go\s*&\s*view|http)/i.test(text)) {
    return false;
  }
  if (/^(?:■|▌|【|\[[^\]]+\]\s*(?:is|now|page|open|updates?))/i.test(text)) {
    return true;
  }
  // Short title without trailing period
  const words = text.split(/\s+/);
  if (words.length >= 2 && words.length <= 12 && !/[.;:]$/.test(text)) {
    const capitalizedWords = words.filter((w) => /^[A-Z0-9[【]/.test(w)).length;
    if (capitalizedWords / words.length >= 0.6) {
      return true;
    }
  }
  return false;
}

export function extractHighlights(
  sections: PatchNoteSection[],
  fullText: string
): string[] {
  const highlights: string[] = [];
  const seen = new Set<string>();

  const pushUnique = (raw: string) => {
    const cleaned = cleanWhitespace(raw.replace(BULLET_PREFIX_RE, ''), 160);
    if (!cleaned || cleaned.length < 10) return;
    const key = cleaned.toLowerCase().slice(0, 60);
    if (seen.has(key)) return;
    seen.add(key);
    highlights.push(cleaned);
  };

  // 1. Look for reward / gift sentences in fullText
  const sentences = fullText
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => cleanWhitespace(s))
    .filter((s) => s.length >= 20 && s.length <= 260);

  const rewardRe =
    /\b(?:oroberyl|primogem|stellar\s*jade|headhunting\s*permit|intertwined\s*fate|star\s*rail\s*special\s*pass|free\s*(?:5|6)★|gratis|outfit|pre-register|claim\s*rewards?|anniversary|choice|selector)\b/i;

  for (const sentence of sentences) {
    if (rewardRe.test(sentence)) {
      pushUnique(sentence);
      if (highlights.length >= 3) break;
    }
  }

  // 2. Add key section headings as feature highlights
  for (const sec of sections) {
    if (highlights.length >= 6) break;
    if (sec.heading && sec.heading !== 'Ringkasan Resmi') {
      pushUnique(sec.heading);
    }
  }

  return highlights.slice(0, 6);
}

export function parsePlainTextToPatchStructure(rawText: string): {
  summary: string;
  sections: PatchNoteSection[];
  highlights: string[];
  releaseDateText?: string;
} {
  const rawLines = rawText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => cleanWhitespace(l))
    .filter((l) => l.length > 0);

  const introLines: string[] = [];
  const sections: PatchNoteSection[] = [];
  let current: PatchNoteSection | null = null;

  const commitCurrent = () => {
    if (!current) return;
    if (current.bullets.length > 0 || (current.body && current.body.length > 0)) {
      sections.push({
        heading: cleanWhitespace(current.heading, 120),
        bullets: current.bullets.slice(0, 15).map((b) => cleanWhitespace(b, 420)),
        ...(current.body ? { body: cleanWhitespace(current.body, 800) } : {}),
      });
    }
    current = null;
  };

  for (const line of rawLines) {
    if (sections.length >= 20) break;

    if (isLikelyHeadingLine(line)) {
      commitCurrent();
      current = { heading: line, bullets: [] };
      continue;
    }

    if (!current) {
      if (introLines.length < 3) {
        introLines.push(line);
      } else {
        current = { heading: 'Ringkasan Resmi', bullets: [line] };
      }
      continue;
    }

    if (BULLET_PREFIX_RE.test(line)) {
      current.bullets.push(line.replace(BULLET_PREFIX_RE, '').trim());
    } else if (!current.body && current.bullets.length === 0 && line.length <= 600) {
      current.body = line;
    } else {
      current.bullets.push(line);
    }
  }

  commitCurrent();

  const summary = cleanWhitespace(introLines.join(' '), 550);
  const fullText = rawLines.join('\n');
  const highlights = extractHighlights(sections, fullText);
  const releaseDateText = extractReleaseDateText(fullText);

  return {
    summary: summary || cleanWhitespace(fullText, 300),
    sections,
    highlights,
    releaseDateText,
  };
}

export interface ArticleParseMeta {
  id: string;
  gameId: GameId;
  title: string;
  sourceUrl: string;
  publishedAt: number;
  imageUrl?: string;
}

export function parseArticleHtmlToPatchNote(
  html: string,
  meta: ArticleParseMeta
): Omit<PatchNote, 'createdAt' | 'updatedAt'> {
  const $ = cheerio.load(html);
  $('script, style, nav, header, footer, iframe, noscript, svg, button, form').remove();

  const container =
    $('article').first().length > 0
      ? $('article').first()
      : $('[class*="article-content"], [class*="news-detail"], [class*="rich-text"], [class*="post-content"], main')
          .first().length > 0
        ? $('[class*="article-content"], [class*="news-detail"], [class*="rich-text"], [class*="post-content"], main').first()
        : $('body');

  const introLines: string[] = [];
  const sections: PatchNoteSection[] = [];
  const allTextParts: string[] = [];
  let current: PatchNoteSection | null = null;

  const commitCurrent = () => {
    if (!current) return;
    if (current.bullets.length > 0 || (current.body && current.body.length > 0)) {
      sections.push({
        heading: cleanWhitespace(current.heading, 120),
        bullets: current.bullets.slice(0, 15).map((b) => cleanWhitespace(b, 420)),
        ...(current.body ? { body: cleanWhitespace(current.body, 800) } : {}),
      });
    }
    current = null;
  };

  const blocks = container.find('h2, h3, h4, p, li');

  if (blocks.length > 0) {
    blocks.each((_, el) => {
      if (sections.length >= 20) return false;
      const tag = el.tagName?.toLowerCase() ?? '';
      const $el = $(el);

      // Skip paragraphs nested inside li to avoid duplicate text
      if (tag === 'p' && $el.closest('li').length > 0) return;

      const text = cleanWhitespace($el.text());
      if (!text || text.length < 3) return;
      if (text.toLowerCase() === meta.title.trim().toLowerCase()) return;

      allTextParts.push(text);

      const isHeadingTag = tag === 'h2' || tag === 'h3' || tag === 'h4';
      const strongText = cleanWhitespace($el.children('strong, b').first().text());
      const isStrongHeading =
        tag === 'p' &&
        strongText.length >= 4 &&
        strongText.length <= 110 &&
        strongText.length >= text.length * 0.85 &&
        !BULLET_PREFIX_RE.test(text);

      if (isHeadingTag || isStrongHeading || (tag === 'p' && isLikelyHeadingLine(text))) {
        commitCurrent();
        current = { heading: text, bullets: [] };
        return;
      }

      if (!current) {
        if (introLines.length < 3 && tag === 'p') {
          introLines.push(text);
          return;
        }
        current = { heading: 'Ringkasan Resmi', bullets: [] };
      }

      if (tag === 'li' || BULLET_PREFIX_RE.test(text)) {
        current.bullets.push(text.replace(BULLET_PREFIX_RE, '').trim());
      } else if (!current.body && current.bullets.length === 0 && text.length <= 600) {
        current.body = text;
      } else {
        current.bullets.push(text);
      }
    });
    commitCurrent();
  }

  // Fallback to plain-text parsing if HTML didn't yield structured blocks
  if (sections.length === 0) {
    const fallback = parsePlainTextToPatchStructure(container.text());
    const fullText = `${meta.title}\n${fallback.summary}\n${container.text()}`;
    return {
      id: meta.id,
      gameId: meta.gameId,
      versionLabel: extractVersionLabel(meta.title, fullText),
      title: cleanWhitespace(meta.title, 200),
      summary: fallback.summary,
      highlights: fallback.highlights,
      sections: fallback.sections,
      releaseDateText: fallback.releaseDateText,
      publishedAt: meta.publishedAt,
      sourceUrl: meta.sourceUrl,
      imageUrl: meta.imageUrl,
      source: 'scraper',
      userEdited: false,
    };
  }

  const fullText = allTextParts.join('\n');
  const summary =
    cleanWhitespace(introLines.join(' '), 550) ||
    cleanWhitespace(sections[0]?.body ?? sections[0]?.bullets[0] ?? '', 300);

  return {
    id: meta.id,
    gameId: meta.gameId,
    versionLabel: extractVersionLabel(meta.title, fullText),
    title: cleanWhitespace(meta.title, 200),
    summary,
    highlights: extractHighlights(sections, fullText),
    sections,
    releaseDateText: extractReleaseDateText(fullText),
    publishedAt: meta.publishedAt,
    sourceUrl: meta.sourceUrl,
    imageUrl: meta.imageUrl,
    source: 'scraper',
    userEdited: false,
  };
}
