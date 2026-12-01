import fs from 'node:fs';
import path from 'node:path';
import Image, { type ImageProps } from 'next/image';

// `public/` seen from `npm run dev/build` (cwd = apps/website) and from the standalone server (cwd = /app).
const PUBLIC_DIRS = [path.join(process.cwd(), 'public'), path.join(process.cwd(), 'apps/website/public')];

/** True when a file under /public exists (server only). */
export function photoExists(src: string): boolean {
  const clean = src.split('?')[0] ?? src;
  return PUBLIC_DIRS.some((dir) => {
    try {
      return fs.existsSync(path.join(dir, clean));
    } catch {
      return false;
    }
  });
}

/**
 * next/image for photos in /public that may not be there yet (see docs/website-images.md).
 * A missing file renders a quiet dark placeholder instead of a broken image, so a photo goes live
 * as soon as its file is added with the right name — no code change. Same props as next/image.
 * Server component only (it checks the file system).
 */
export default function SitePhoto(props: ImageProps) {
  const { src, fill, width, height, className, style } = props;
  const missing = typeof src === 'string' && (src === '' || (src.startsWith('/') && !photoExists(src)));
  if (!missing) return <Image {...props} />;
  return (
    <span
      aria-hidden="true"
      className={`site-photo-fallback ${className ?? ''}`}
      style={fill ? { position: 'absolute', inset: 0, ...style } : { display: 'block', width, height, ...style }}
    />
  );
}
