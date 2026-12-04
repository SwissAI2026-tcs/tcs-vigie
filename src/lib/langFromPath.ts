import type { Lang } from './i18n';
import { LANG_IDS } from './i18n';

export function langFromPath(pathname: string): Lang {
  const first = pathname.split('/')[1];
  return (LANG_IDS as string[]).includes(first) ? (first as Lang) : 'fr';
}
