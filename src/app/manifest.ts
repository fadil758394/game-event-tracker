import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Game Event Calendar & Priority Tracker',
    short_name: 'Game Events',
    description:
      'Pantau jadwal event dan countdown prioritas WIB untuk Genshin Impact, Honkai: Star Rail, Arknights: Endfield, dan Silver Palace.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#090b10',
    theme_color: '#090b10',
    lang: 'id',
    categories: ['games', 'productivity', 'utilities'],
    icons: [
      {
        src: '/icons/icon-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
