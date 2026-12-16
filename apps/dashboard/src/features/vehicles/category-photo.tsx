import { useState } from 'react';
import { Car } from 'lucide-react';

/** Same file names as the website (`fleet-<code>.jpg`, e.g. PREMIUM_MINIVAN → fleet-premium-minivan.jpg). */
export const categoryPhotoUrl = (code: string) => `/fleet/fleet-${code.toLowerCase().replace(/_/g, '-')}.jpg`;

/** Small photo of a vehicle class; a car icon when the class has no photo (e.g. a new class). */
export function CategoryPhoto({ code }: { code: string }) {
  const [missing, setMissing] = useState(false);
  return (
    <span className="grid aspect-[16/10] w-20 place-items-center overflow-hidden rounded-md border border-border bg-white">
      {missing ? (
        <Car size={18} aria-hidden className="text-text-muted" />
      ) : (
        <img src={categoryPhotoUrl(code)} alt="" loading="lazy" className="size-full object-cover" onError={() => setMissing(true)} />
      )}
    </span>
  );
}
