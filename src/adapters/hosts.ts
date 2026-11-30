import type { SiteId } from '../core/types';

/**
 * Motifs de correspondance par site. Sert à la fois aux host_permissions du
 * manifeste et aux « matches » du script de contenu : l'extension n'a accès
 * à aucun autre site.
 */
export const SITE_HOSTS: Record<SiteId, string[]> = {
  amazon: ['*://www.amazon.fr/*'],
  fnac: ['*://www.fnac.com/*'],
  darty: ['*://www.darty.com/*'],
  cdiscount: ['*://www.cdiscount.com/*'],
  boulanger: ['*://www.boulanger.com/*'],
  zalando: ['*://www.zalando.fr/*'],
};

export const SITE_MATCH_PATTERNS: string[] = Object.values(SITE_HOSTS).flat();
