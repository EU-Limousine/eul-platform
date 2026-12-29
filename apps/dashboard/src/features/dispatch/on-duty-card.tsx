import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Card } from '@/shared/ui/card';
import { EmptyState, ErrorState, SkeletonRows } from '@/shared/ui/states';
import { useOnDutyDrivers } from './api';

/** Who can get offers right now: drivers who switched to on duty in the driver app. */
export function OnDutyCard() {
  const { t } = useTranslation();
  const drivers = useOnDutyDrivers();
  const count = drivers.data?.total ?? 0;
  return (
    <Card title={drivers.data ? t('dispatch.onDutyCount', { count }) : t('dispatch.onDuty')}>
      {drivers.isPending ? (
        <SkeletonRows rows={3} />
      ) : drivers.isError ? (
        <ErrorState error={drivers.error} onRetry={() => void drivers.refetch()} />
      ) : drivers.data.items.length === 0 ? (
        <EmptyState message={t('dispatch.nobodyOnDuty')} />
      ) : (
        <ul className="divide-y divide-border">
          {drivers.data.items.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              <Link to="/drivers/$driverId" params={{ driverId: d.id }} className="font-medium underline-offset-2 hover:underline">
                {d.name}
              </Link>
              <span className="text-text-muted">{d.vehicle ? `${d.vehicle.categoryName} · ${d.vehicle.plate}` : t('dispatch.noVehicle')}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
