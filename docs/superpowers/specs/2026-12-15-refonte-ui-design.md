# Refonte de la présentation de l'application — conception

Date : 15 décembre 2026 · Branche : `feat/refonte-ui`

## Objectif

Donner à toute l'application (`/app/*`) le langage visuel de la page d'accueil,
et faire ressortir clairement les informations qui demandent une action.

Choix validés avec Steph (compagnon visuel) :

- style **A · Verre émeraude** (fidèle à l'accueil) ;
- mise en avant **mixte selon l'urgence** ;
- navigation mobile **A · barre en bas avec bouton « + » central**.

## Découpage

| Lot | Contenu | PR |
|---|---|---|
| 1 | Socle visuel + navigation | 1 |
| 2 | Tableau de bord, Dépenses, Revenus, Tracker | 2 |
| 3 | Finances, Objectifs, Rapports, Iwadu, Paramètres, Mise à niveau | 3 |
| 4 | Connexion/inscription, pages légales, administration | 4 |

Ce document détaille les lots 1 et 2 ; les lots 3 et 4 appliquent les mêmes
composants sans nouvelle décision de conception.

## Lot 1 — Socle visuel

### Fond

`AppBackdrop` : le dégradé de page (`--page-gradient`) plus deux halos
radiaux animés lentement (vert en haut à gauche, bleu en bas à droite), en
`position: fixed` derrière le contenu, `pointer-events: none`. Pas d'image 3D
(`GlassBackdrop` reste réservé à l'accueil et à l'authentification).

### Couleurs

- Thème « Vert clair » : `--color-primary` passe de `#0F5F51` à `#059669`,
  `--color-primary-dark` à `#047857`. Dégradé des boutons principaux :
  `#059669 → #047857` (le `#10B981` de l'accueil ne donne que 2.5:1 avec
  du texte blanc ; il reste utilisé pour les halos, icônes et barres).
- Nouveaux jetons, communs à tous les thèmes :
  - `--accent-action-from/to` : `#EA580C → #C2410C` (orange, Tracker, défi) ;
  - `--accent-danger-from/to` : `#DC2626 → #B91C1C` ;
  - `--accent-success` : `#10B981`.
- Les 6 autres thèmes gardent leur couleur principale.

### Composants (`src/components/ui/`)

- `GlassCard` : prop `tone` = `default` | `success` | `warning` | `danger`
  (verre teinté + bordure colorée) et prop `solid` = `action` | `danger` |
  `primary` (fond plein dégradé, texte blanc, reflet animé optionnel `shine`).
  L'appel actuel sans prop reste identique visuellement au nouveau verre.
- `Button` : `variant` = `primary` (dégradé émeraude + ombre) | `glass` |
  `ghost` | `action` | `danger` ; `size` = `sm` | `md`.
- `PageHeader` : badge pilule optionnel, titre (avec un segment mis en
  couleur), sous-titre, emplacement d'action.
- `Pill` : badge arrondi.
- `Reveal` : déplacé de `landing/` vers `ui/` (réexport conservé).

### Règle de mise en avant

| Élément | Traitement |
|---|---|
| Tracker (menu, barre mobile, en-tête de page) | fond plein orange + reflet |
| Factures en retard (> 0) | fond plein rouge |
| Reste à vivre négatif | fond plein rouge |
| Bouton « Nouvelle opération » / « + » | dégradé émeraude |
| Défi 7 jours | fond plein orange |
| Mettre à niveau | fond plein (dégradé violet existant) |
| Objectifs, réussites | verre teinté vert |

### Animations

Halos, reflets et `Reveal` sont désactivés sous
`prefers-reduced-motion: reduce`.

## Lot 1 — Navigation

### Mobile (< 768 px, point de rupture `md` déjà utilisé par la barre latérale)

`BottomTabBar`, barre flottante en verre en bas, au-dessus de
`env(safe-area-inset-bottom)` :

1. Accueil (`/app`)
2. Tracker (`/app/tracker`, fond orange)
3. « + » central, rond, dégradé émeraude : ouvre `AddTransactionModal`
4. Objectifs (`/app/objectifs`)
5. Plus : ouvre `MoreSheet`, panneau du bas listant Revenus, Dépenses,
   Finances, Rapports, Iwadu, Paramètres, Mettre à niveau, Déconnexion.

Le bouton ☰ et le tiroir latéral mobile sont supprimés. Le contenu reçoit un
`padding-bottom` pour ne pas passer sous la barre.

### Tablette et ordinateur (≥ 768 px)

Barre latérale conservée, restylée en verre ; élément actif teinté émeraude ;
Tracker en fond plein orange.

## Lot 2 — Écrans

- **Tableau de bord** : `PageHeader` ; `BalanceHero` en grand chiffre,
  `solid="danger"` si le reste à vivre est négatif ; blocs révélés en
  cascade.
- **Dépenses / Revenus** : `PageHeader` ; sous 768 px, le tableau devient une
  liste de cartes ; carte « En retard » en `solid="danger"` si > 0.
- **Tracker** : `PageHeader` avec bandeau orange ; zone de saisie rapide
  mise en valeur.

## Vérifications (chaque lot)

- `npm run lint`, `npx tsc -b`, `npx vitest run`, `npm run build`.
- Tests e2e adaptés si des sélecteurs changent.
- Captures Playwright 390×844 et 1366×860, thèmes Vert clair et Vert nuit.
- Contraste du texte blanc sur les fonds pleins ≥ 4.5:1 sur la couleur
  d'arrivée du dégradé, ≥ 3:1 sur la couleur de départ (texte en gras).
  Valeurs mesurées : `#047857` 5.5, `#C2410C` 5.2, `#B91C1C` 6.5,
  `#059669` 3.8, `#EA580C` 3.6, `#DC2626` 4.8.

## Hors périmètre

Aucune modification de données, de requêtes ou de logique métier.
