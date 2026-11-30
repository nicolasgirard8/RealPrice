import { handleRequest } from '../src/messaging/handler';
import { openDatabase, PriceStore, type Database } from '../src/storage/db';

/**
 * Service worker : stocke l'historique dans IndexedDB et calcule le verdict.
 * Aucune requête réseau : tout reste sur l'appareil.
 */
export default defineBackground(() => {
  // Ouverture paresseuse, réutilisée tant que le service worker reste éveillé.
  let db: Promise<Database> | null = null;
  const store = async () => {
    db ??= openDatabase().catch((e) => {
      db = null;
      throw e;
    });
    return new PriceStore(await db);
  };

  browser.runtime.onMessage.addListener((message, sender) => {
    // On n'accepte que les messages de l'extension elle-même (script de contenu, popup).
    if (sender.id !== browser.runtime.id) return undefined;
    return store().then(
      (s) => handleRequest(s, message),
      (e: unknown) => ({ ok: false, error: `Base indisponible : ${String(e)}` }),
    );
  });
});
