# Fixtures HTML

Pages de fiches produit utilisées par les tests des adaptateurs.

**Ces pages sont synthétiques.** Fnac et Darty n'étaient pas accessibles depuis
l'environnement de développement : elles reproduisent la structure connue des
sites (JSON-LD schema.org/Product, classes CSS des blocs prix) mais ne sont pas
des copies de vraies pages. À remplacer ou compléter par de vraies fiches
enregistrées (Ctrl+S → « Page web, complète ») pour mesurer le critère des 95 %.

Pour ajouter une vraie page :
1. l'enregistrer sous `tests/fixtures/<site>/<nom>.html` (le dossier `_files` est inutile) ;
2. ajouter une entrée dans `tests/unit/adapters/<site>.test.ts` avec l'URL et les valeurs attendues.
