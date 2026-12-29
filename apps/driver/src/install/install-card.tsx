import { Download, Share, SquarePlus, EllipsisVertical } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button, Card } from '@/shared/ui';
import { useInstall } from './use-install';

/** "Add to home screen" help. Hidden once the app runs from the home screen. */
export function InstallCard() {
  const { t } = useTranslation();
  const { help, install } = useInstall();
  if (help === 'installed') return null;

  return (
    <Card className="border-gold/60">
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <Download className="h-5 w-5 text-gold" aria-hidden />
        {t('install.title')}
      </h2>
      <p className="mt-1 text-on-dark-muted">{t('install.why')}</p>
      {help === 'android-prompt' && (
        <Button className="mt-4" onClick={() => void install()}>
          {t('install.button')}
        </Button>
      )}
      {help === 'android-menu' && (
        <ol className="mt-3 list-decimal space-y-1 pl-5">
          <li>
            {t('install.androidMenu1')} <EllipsisVertical className="inline h-4 w-4" aria-label={t('install.menuIcon')} />
          </li>
          <li>{t('install.androidMenu2')}</li>
        </ol>
      )}
      {help === 'iphone-safari' && (
        <ol className="mt-3 list-decimal space-y-1 pl-5">
          <li>
            {t('install.iphone1')} <Share className="inline h-4 w-4" aria-label={t('install.shareIcon')} />
          </li>
          <li>
            {t('install.iphone2')} <SquarePlus className="inline h-4 w-4" aria-hidden />
          </li>
          <li>{t('install.iphone3')}</li>
        </ol>
      )}
      {help === 'iphone-other-browser' && <p className="mt-3">{t('install.iphoneUseSafari')}</p>}
      {help === 'desktop' && <p className="mt-3">{t('install.desktop')}</p>}
    </Card>
  );
}
