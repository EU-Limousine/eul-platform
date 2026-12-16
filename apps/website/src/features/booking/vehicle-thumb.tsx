'use client';

import { useState } from 'react';
import Image from 'next/image';
import { Car } from 'lucide-react';

/** Same file as the Fleet page: public/images/site/fleet-<code>.jpg (PREMIUM_MINIVAN → fleet-premium-minivan.jpg). */
const photoFor = (code: string) => `/images/site/fleet-${code.toLowerCase().replace(/_/g, '-')}.jpg`;

/** Car photo on a vehicle option; a car icon when the class has no photo yet. */
export function VehicleThumb({ code }: { code: string }) {
  const [missing, setMissing] = useState(false);
  return (
    <span className="relative grid aspect-[16/10] w-24 shrink-0 place-items-center self-start overflow-hidden rounded-control border border-border bg-white sm:w-32">
      {missing ? (
        <Car size={22} aria-hidden className="text-text-muted" />
      ) : (
        <Image src={photoFor(code)} alt="" fill sizes="128px" className="object-cover" onError={() => setMissing(true)} />
      )}
    </span>
  );
}
