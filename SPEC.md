# VraiPrix — Cahier des charges

## Objectif
Sur une fiche produit, afficher l'historique du prix et dire si la promotion est réelle. En France, le prix de référence d'une réduction doit être le plus bas pratiqué dans les 30 jours précédents (article L112-1-1 du Code de la consommation). L'extension vérifie cette règle.

## Technique
- Manifest V3, TypeScript, WXT (Chrome et Firefox)
- Script de contenu : détecte la fiche, extrait les données, affiche le badge
- Service worker : stocke l'historique dans IndexedDB et calcule le verdict
- Popup : produits suivis et prix cibles
- Tests : Vitest pour la logique, Playwright pour l'extension
- MVP 100 % local, aucune donnée envoyée. Permissions limitées aux sites listés.

## Sites (un adaptateur par site)
Amazon.fr, Fnac, Darty, Cdiscount, Boulanger, Zalando.

Extraction : nom, prix actuel, prix barré, EAN/SKU. D'abord via le JSON-LD schema.org/Product, puis avec des sélecteurs propres au site en secours.

## Fonctionnalités du MVP
1. Enregistrer la date et le prix à chaque visite d'une fiche
2. Badge : vert « vraie promo », orange « promo légère », rouge « prix gonflé », gris « pas assez de données »
3. Mini-graphique dépliable sur 30, 90 et 365 jours
4. Contrôle de la règle des 30 jours

## Règles du verdict (à couvrir par des tests unitaires)
- **Prix gonflé** : prix barré supérieur de plus de 5 % au plus bas des 30 jours, OU prix actuel au-dessus de la médiane des 90 jours
- **Promo légère** : prix actuel entre 0 et 10 % sous la médiane des 90 jours
- **Vraie promo** : plus de 10 % sous la médiane des 90 jours ET au plus bas des 30 jours
- **Pas assez de données** : moins de 3 relevés ou historique de moins de 14 jours

Le badge précise toujours « selon nos relevés ».

## Plus tard (ne pas coder maintenant)
- V2 : base partagée anonyme (Cloudflare Workers + D1), alertes de baisse, comparaison par EAN.
- V3 : relevé automatique quotidien.

## Critères de réussite
- Prix bien extrait sur 95 % des fiches testées
- Badge affiché en moins de 500 ms

## Ordre de travail
Commencer par les adaptateurs Fnac et Darty, avec des tests sur des pages HTML enregistrées, puis les règles du verdict avec leurs tests.

## Décisions d'implémentation

Précisions apportées aux règles ci-dessus, validées avant le développement.

### Verdict
- **Ordre d'évaluation** : pas assez de données → prix gonflé → vraie promo → promo légère. « Prix gonflé » l'emporte donc sur « vraie promo » quand le prix barré est trompeur.
- **Trou dans les règles** : plus de 10 % sous la médiane des 90 jours mais pas au plus bas des 30 jours → **promo légère**.
- **Pas de prix barré affiché** : verdict calculé sur le prix seul ; la règle des 30 jours est « sans objet ».
- **Relevés** : un seul par produit et par jour (le dernier). Le relevé du jour compte pour atteindre 3 relevés, mais médiane et plus bas sont calculés sur les jours **précédents** uniquement (la loi parle des 30 jours *précédents*).
- **« Au plus bas des 30 jours »** : tolérance de 1 %.
- **Limites** : exactement 5 % au-dessus du plus bas = conforme ; exactement 10 % sous la médiane = promo légère (il faut *plus* de 10 %) ; 3 relevés sur 14 jours = suffisant.
- **Aucun relevé dans les 30 jours précédents** : règle des 30 jours « inconnue », pas de vraie promo possible.
- Les comparaisons se font en centimes entiers ; les jours sont des jours calendaires en heure locale.

### Extraction
- JSON-LD : on prend la **première** offre (offre principale du site), pas la moins chère (souvent de l'occasion marketplace). Les blocs JSON-LD mal formés courants (virgules finales, retours à la ligne) sont tolérés.
- Seuls les Product de premier niveau (racine, `@graph`, `mainEntity`) sont pris en compte, pour ne pas confondre une page catégorie (ItemList) avec une fiche.
- Un prix barré inférieur ou égal au prix actuel est ignoré.

### Technique
- Manifest V3 aussi pour Firefox ; aucune permission hormis les host_permissions des 6 sites ; `data_collection_permissions: none` pour Firefox.
- Les fixtures HTML sont pour l'instant **synthétiques** (sites inaccessibles depuis l'environnement de développement), voir `tests/fixtures/README.md`.
- Tests Playwright automatisés sur Chromium uniquement ; Firefox est construit mais testé à la main.
