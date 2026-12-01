import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/', name: 'MidPointLink', short_name: 'MidPointLink',
    description: 'Property services and visitor access.',
    start_url: '/', scope: '/', display: 'standalone',
    background_color: '#f4f5ef', theme_color: '#122c2c',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
