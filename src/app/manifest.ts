import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Mi Día · Organización personal',
    short_name: 'Mi Día',
    description: 'Tu vida tiene muchas cosas importantes. Nosotros te ayudamos a organizarlas.',
    lang: 'es-CL',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#f5f2ec',
    theme_color: '#2f6f6a',
    categories: ['productivity', 'lifestyle'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Anotar algo', short_name: 'Anotar', url: '/?anotar=1', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'Calendario', url: '/calendario', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
      { name: 'Listas', url: '/listas', icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }] },
    ],
  };
}
