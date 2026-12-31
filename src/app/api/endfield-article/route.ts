import * as cheerio from 'cheerio';
import { NextRequest, NextResponse } from 'next/server';

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const ALLOWED_URL_RE =
  /^https:\/\/endfield\.gryphline\.com\/[a-z]{2}(?:-[a-z]{2})?\/news\/[0-9]{1,12}\/?$/i;

const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'h1',
  'h2',
  'h3',
  'h4',
  'strong',
  'b',
  'em',
  'i',
  'u',
  'ul',
  'ol',
  'li',
  'img',
  'a',
  'blockquote',
  'hr',
]);

function extractEndfieldArticleChunk(html: string): string | null {
  const matches = html.matchAll(/self\.__next_f\.push\(\[1,"([\s\S]*?)"\]\)/g);
  let best: string | null = null;

  for (const m of matches) {
    try {
      const decoded = JSON.parse(`"${m[1]}"`) as string;
      // The article body chunk contains raw HTML tags (<p>, <h1>, <img>)
      if (
        decoded.length > 300 &&
        /<(?:p|h1|h2|img)\b/i.test(decoded) &&
        !decoded.includes('self.__next_f') &&
        !decoded.startsWith('1:') &&
        !decoded.startsWith('0:')
      ) {
        if (!best || decoded.length > best.length) {
          best = decoded;
        }
      }
    } catch {
      // ignore non-string chunks
    }
  }

  return best;
}

function sanitizeArticleHtml(rawHtml: string): {
  html: string;
  imageCount: number;
} {
  const $ = cheerio.load(`<div id="root">${rawHtml}</div>`, null, false);
  const root = $('#root');

  // Remove any active/dangerous/media elements (including audio/video music)
  root.find('script, style, iframe, audio, video, object, embed, form, button, svg').remove();

  // Unwrap span/div/font tags so we strip inline colors like rgb(0, 0, 0)
  // while preserving inner text, strong, links, and images.
  root.find('span, font').each((_, el) => {
    const $el = $(el);
    $el.replaceWith($el.contents());
  });

  let imageCount = 0;

  root.find('*').each((_, el) => {
    if (el.type !== 'tag') return;
    const tag = el.tagName.toLowerCase();
    const $el = $(el);

    if (!ALLOWED_TAGS.has(tag)) {
      $el.replaceWith($el.contents());
      return;
    }

    // Strip all attributes by default, then selectively keep safe ones
    const attrs = el.attribs ? Object.keys(el.attribs) : [];
    const origSrc = el.attribs?.src ?? '';
    const origAlt = el.attribs?.alt ?? '';
    const origHref = el.attribs?.href ?? '';

    for (const attr of attrs) {
      $el.removeAttr(attr);
    }

    if (tag === 'img') {
      const cleanSrc = origSrc.trim();
      if (/^https:\/\//i.test(cleanSrc)) {
        $el.attr('src', cleanSrc);
        $el.attr('alt', origAlt.trim().slice(0, 200) || 'Endfield update image');
        $el.attr('loading', 'lazy');
        $el.attr('referrerpolicy', 'no-referrer');
        imageCount += 1;
      } else {
        $el.remove();
      }
    } else if (tag === 'a') {
      const cleanHref = origHref.trim();
      if (/^https?:\/\//i.test(cleanHref)) {
        $el.attr('href', cleanHref);
        $el.attr('target', '_blank');
        $el.attr('rel', 'noopener noreferrer');
      } else {
        $el.replaceWith($el.contents());
      }
    }
  });

  // Remove empty paragraphs containing only whitespace/&nbsp;
  root.find('p').each((_, el) => {
    const $el = $(el);
    const hasImg = $el.find('img').length > 0;
    const text = $el.text().replace(/\u00a0/g, ' ').trim();
    if (!hasImg && !text) {
      $el.remove();
    }
  });

  return {
    html: root.html() ?? '',
    imageCount,
  };
}

export async function GET(req: NextRequest) {
  const rawUrl = req.nextUrl.searchParams.get('url')?.trim() ?? '';

  if (!ALLOWED_URL_RE.test(rawUrl)) {
    return NextResponse.json(
      { error: 'URL artikel Endfield tidak valid.' },
      { status: 400 }
    );
  }

  try {
    const res = await fetch(rawUrl, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: AbortSignal.timeout(10000),
      next: { revalidate: 3600 },
    });

    if (!res.ok) {
      return NextResponse.json(
        { error: `Gagal memuat artikel resmi (HTTP ${res.status}).` },
        { status: 502 }
      );
    }

    const MAX_HTML_BYTES = 2 * 1024 * 1024;
    const contentLength = Number(res.headers.get('content-length') ?? 0);
    if (Number.isFinite(contentLength) && contentLength > MAX_HTML_BYTES) {
      return NextResponse.json(
        { error: 'Ukuran halaman artikel terlalu besar.' },
        { status: 502 }
      );
    }

    const pageHtml = await res.text();
    if (pageHtml.length > MAX_HTML_BYTES) {
      return NextResponse.json(
        { error: 'Ukuran halaman artikel terlalu besar.' },
        { status: 502 }
      );
    }
    const rawChunk = extractEndfieldArticleChunk(pageHtml);

    if (!rawChunk || rawChunk.length > 512 * 1024) {
      return NextResponse.json(
        { error: 'Isi artikel tidak ditemukan di halaman resmi.' },
        { status: 404 }
      );
    }

    const { html, imageCount } = sanitizeArticleHtml(rawChunk);

    return NextResponse.json(
      {
        html,
        imageCount,
        sourceUrl: rawUrl,
        fetchedAt: Date.now(),
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=86400',
        },
      }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal mengambil artikel.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
