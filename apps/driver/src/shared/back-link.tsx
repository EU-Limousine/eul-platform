import { ChevronLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { navigate } from './router';

export function BackLink() {
  const { t } = useTranslation();
  return (
    <button type="button" onClick={() => navigate('/')} className="-ml-2 flex min-h-12 items-center gap-1 px-2 text-on-dark-muted hover:text-on-dark">
      <ChevronLeft className="h-5 w-5" aria-hidden />
      {t('common.home')}
    </button>
  );
}
