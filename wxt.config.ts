import { defineConfig } from 'wxt';
import { SITE_MATCH_PATTERNS } from './src/adapters/hosts';

// Permissions volontairement minimales : uniquement les sites pris en charge.
// Aucune requête réseau sortante (MVP 100 % local).
export default defineConfig({
  srcDir: '.',
  entrypointsDir: 'entrypoints',
  // Manifest V3 partout, y compris Firefox (WXT génère du V2 par défaut pour Firefox).
  manifestVersion: 3,
  manifest: {
    name: 'VraiPrix',
    description:
      "Historique des prix et vérification des promotions (règle des 30 jours, art. L112-1-1 C. conso).",
    // IndexedDB ne demande aucune permission : seules les host_permissions sont déclarées.
    permissions: [],
    host_permissions: SITE_MATCH_PATTERNS,
    browser_specific_settings: {
      gecko: {
        id: 'vraiprix@extension',
        strict_min_version: '115.0',
        // MVP 100 % local : aucune donnée collectée ni transmise.
        data_collection_permissions: { required: ['none'] },
      },
    },
  },
});
