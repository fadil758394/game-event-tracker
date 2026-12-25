'use client';

import { useState } from 'react';

interface EventBannerImageProps {
  src?: string;
  alt: string;
  className?: string;
  style?: React.CSSProperties;
}

const PROXIED_HOSTS = new Set([
  'static.wikia.nocookie.net',
  'vignette.wikia.nocookie.net',
]);

function resolveImageSrc(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:' && PROXIED_HOSTS.has(parsed.hostname)) {
      return `/api/banner?url=${encodeURIComponent(rawUrl)}`;
    }
  } catch {
    // fallback to original URL
  }
  return rawUrl;
}

/**
 * Menampilkan gambar banner event dari URL eksternal dengan fallback aman:
 * - Gambar dari Fandom/Wikia otomatis melewati proxy /api/banner agar tidak diblokir header CORP same-origin.
 * - Jika URL gagal dimuat, komponen otomatis menghilang tanpa menampilkan ikon gambar rusak.
 */
export function EventBannerImage({
  src,
  alt,
  className = '',
  style,
}: EventBannerImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const trimmed = src?.trim();
  if (!trimmed || failedSrc === trimmed) {
    return null;
  }

  const resolvedSrc = resolveImageSrc(trimmed);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={resolvedSrc}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(trimmed)}
      className={className}
      style={style}
    />
  );
}
