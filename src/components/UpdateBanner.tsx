import { useRegisterSW } from 'virtual:pwa-register/react';
import type { Dict } from '../lib/locales/types';

interface UpdateBannerProps {
  t: Dict;
}

export default function UpdateBanner({ t }: UpdateBannerProps) {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  return (
    <div
      data-update-available={needRefresh ? 'true' : 'false'}
      hidden={!needRefresh}
      className="fixed inset-x-3 z-50 mx-auto flex max-w-xl flex-wrap items-center justify-between gap-3 rounded-[14px] border-2 border-tcs-blue bg-surface px-4 py-3 text-ink shadow-lg"
      style={{ bottom: 'calc(4.75rem + env(safe-area-inset-bottom))' }}
      role="status"
    >
      <span className="min-w-0 text-base font-bold [overflow-wrap:anywhere]">{t.updateAvailable}</span>
      <button
        className="min-h-11 cursor-pointer rounded-[10px] border-2 border-tcs-blue bg-tcs-blue px-4 py-2 text-base font-bold text-white"
        type="button"
        onClick={() => void updateServiceWorker(true)}
      >
        {t.updateNow}
      </button>
    </div>
  );
}
