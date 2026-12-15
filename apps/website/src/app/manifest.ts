import type { MetadataRoute } from 'next';

/** Web app manifest: name and colours when the site is saved to a phone's home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'EU Limousine',
    short_name: 'EU Limousine',
    description: 'Premium chauffeur service in Copenhagen and Copenhagen Airport (CPH).',
    start_url: '/',
    display: 'browser',
    background_color: '#0b1622',
    theme_color: '#0b1622',
    // Drawn from the logo's crown-and-wheel mark. Replace with the final logo files when D-11 is decided.
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
