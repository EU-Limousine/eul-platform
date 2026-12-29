import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { DriverRideDto } from '@eul/api-client';
import { navigate } from '@/shared/router';
import { formatPickup } from '@/shared/time';
import { STATUS_LABEL } from './ride-steps';

export function RideListItem({ ride }: { ride: DriverRideDto }) {
  const { t } = useTranslation();
  return (
    <li>
      <button
        type="button"
        onClick={() => navigate(`/rides/${ride.bookingId}`)}
        className="flex w-full items-center gap-3 rounded-xl border border-navy-700 bg-navy-850 p-4 text-left hover:border-navy-600"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-semibold">{formatPickup(ride.pickupAt)}</span>
          <span className="block truncate text-on-dark-muted">{ride.pickupAddress}</span>
          <span className="mt-1 block text-sm text-on-dark-muted">
            {t(STATUS_LABEL[ride.status] ?? 'rides.status.assigned')} · <span className="tabular">{ride.reference}</span>
          </span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-on-dark-muted" aria-hidden />
      </button>
    </li>
  );
}
