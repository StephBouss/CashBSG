# Phase de test (14 décembre 2026 → 15 janvier 2027)

Validé avec Stéphane le 14 décembre 2026.

## Objectif

Pendant un mois, Iwadu Cash ne vend rien : les tarifs et la demande de formule sont masqués, tout le monde
teste gratuitement, et chaque testeur peut laisser un avis qui alimente une mini étude de marché par pays.
Après le 15 janvier, les comptes repassent en Gratuit et une offre de lancement à -30 % est proposée.

## Réglage unique côté serveur

Ligne `app_settings.beta_test` (aucune valeur en dur dans le front) :

| Clé | Valeur |
|---|---|
| `enabled` | `true` |
| `ends_at` | `2027-01-15T23:59:59+01:00` (dernier jour de test, heure de Libreville) |
| `ai_weekly_limit` | `5` |
| `offer_discount_pct` | `30` |
| `offer_months` | `3` |
| `offer_plans` | `["essentiel", "pro"]` |
| `offer_valid_until` | `2027-01-31T23:59:59+01:00` |

RPC publique `get_beta_test()` (anon + authenticated) : `active`, `ends_at`, `ai_weekly_limit`,
`offer_active`, `offer_discount_pct`, `offer_months`, `offer_plans`, `offer_valid_until`.
Remettre les tarifs = passer `enabled` à `false` (ou attendre la date de fin).

## 1. Accès pendant le test

- Inscription pendant le test : `handle_new_user` attribue `plan = 'pro'`, `plan_expires_at = ends_at`
  (côté serveur, garde-fou `protect_profile_insert` inchangé).
- Comptes existants non admin en formule Gratuite : même attribution par la migration.
- Le 15 janvier, l'expiration existante (`downgrade_expired_plans`, `effective_plan`) les ramène en Gratuit,
  données conservées.
- IA : en plus des plafonds de la formule, **5 questions par semaine** (lundi → dimanche, heure de Libreville)
  tant que le test est actif, admin exclu. Appliqué dans `reserve_ai_usage` (motif `week`) et exposé par
  `ai_usage_status` (`week_used`, `week_limit`). Les bilans mensuels restent hors quota.

## 2. Tarifs remplacés par la section Test

- Accueil : la section « Tarifs » (`#tarifs`) est remplacée par « Phase de test » (`#test`) : gratuit jusqu'au
  15 janvier, tout débloqué, 5 questions IA par semaine, boutons « Créer mon compte » et « Donner mon avis ».
  L'ancienne section « Bêta privée » est masquée pendant le test (doublon).
- Barre de navigation : « Tarifs » et « Bêta » sont remplacés par un bouton **Test** visuellement distinct
  (pastille colorée avec point animé), en version ordinateur et mobile. Pied de page : « Tarifs » → « Test ».
- Application : la page Mise à niveau affiche une carte « Phase de test » au lieu des formules ; le bouton
  « Mettre à niveau » de la barre latérale est remplacé par « Donner mon avis ».
- Rien n'est supprimé : tout revient automatiquement quand le test n'est plus actif.

## 3. Formulaire d'avis

- Page publique `/avis` (sans compte) et page `/app/avis` (préremplie avec le nom et le pays du profil).
- Champs : nom, pays, impressions, à modifier ou ajouter, note /5, recommandation 0-10, profil, outils de
  budget actuels, moyens de paiement préférés, prix acceptable par mois.
- Adapté au pays : devise et tranches de prix (FCFA : < 1 000 / 1 000-2 500 / 2 500-5 000 / 5 000-10 000 /
  > 10 000 ; autres devises : tranches équivalentes arrondies), moyens de paiement du pays (Airtel/Moov au
  Gabon, Wave/Orange au Sénégal, carte/PayPal en Europe…).
- Enregistrement via la RPC `submit_beta_feedback` (security definer) dans `beta_feedback` ; aucune lecture
  directe de la table par les utilisateurs.
- Anti-spam : champ piège invisible ; 5 avis par jour par compte ; sans compte, 3 par heure par adresse
  (empreinte hachée, jamais l'adresse en clair) et 60 par heure au total.

## 4. Étude de marché dans l'Admin

- RPC `admin_list_beta_feedback()` réservée à l'admin.
- Section « Avis des testeurs » : synthèse par pays (nombre d'avis, note moyenne, score de recommandation,
  tranche de prix la plus citée, moyens de paiement et outils les plus cités), liste des avis, export CSV.
- Calculs faits dans une fonction pure testée (`src/lib/betaMarketStudy.ts`).

## 5. Après le 15 janvier

- Bandeau dans l'application (comptes créés pendant le test, formule Gratuite, jusqu'au 31 janvier) :
  « Essentiel et Pro à -30 % pendant 3 mois ».
- Page Mise à niveau : prix barrés et prix réduits pour Essentiel et Pro.
- La demande garde le circuit actuel (activation manuelle par l'admin) ; un trigger serveur marque la demande
  `offer_code = 'beta30'` si elle est éligible (le client ne peut pas l'imposer). L'Admin affiche le montant
  réduit à encaisser.

## 6. Tests

- Unitaires : tranches de prix et moyens de paiement par pays, synthèse par pays, `quotaBlock` (motif semaine).
- Sécurité (base réelle) : un visiteur ne lit pas `beta_feedback` ; un non-admin ne peut pas appeler
  `admin_list_beta_feedback` ; `get_beta_test` est lisible sans compte.

## 7. Données personnelles

Politique de confidentialité : ajout des avis de test (nom, pays, réponses), finalité (amélioration du produit,
étude de marché), conservation 12 mois.
