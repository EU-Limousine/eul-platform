import type { MetadataRoute } from 'next';

/** Web app manifest: name and colours when the site is saved to a phone's home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'EU Limousine',
    short_name: 'EU Limousine',
    start_url: '/',
    display: 'browser',
    background_color: '#0a1520',
    theme_color: '#0a1520',
    // TODO(content): add icons (192 and 512 px) once the final logo exists (D-11).
  };
}
