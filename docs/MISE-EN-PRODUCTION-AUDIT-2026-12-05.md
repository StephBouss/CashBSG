# Mise en production — corrections de l'audit du 5 décembre 2026

Ce document liste ce qui a été corrigé dans le code et les étapes à faire de ton côté pour que ces corrections prennent effet en production.

> **Statut** : rien n'est commité ni déployé. Le lint (0 erreur), le build et les 58 tests unitaires passent en local. Les migrations SQL et les tests de sécurité n'ont pas encore tourné contre une vraie base (voir étapes 2 et 4).

---

## 1. Ce qui a été fait dans le code

### Sécurité

| Constat de l'audit | Correction |
|---|---|
| 🔴 Auto-promotion administrateur | Migration `20261205100000` : un utilisateur ne peut plus supprimer ni recréer son profil, seulement le lire et le modifier. Un garde-fou à la création force admin = non et plan = Free. |
| 🟠 Plafond Tracker contournable | Même migration : la date de création d'une dépense est fixée par le serveur. Le type (`source`) et la date de création ne peuvent plus être modifiés ensuite. |
| 🟠 Mots de passe faibles | 8 caractères minimum à l'inscription, à la réinitialisation et dans `supabase/config.toml`. La connexion accepte toujours les anciens mots de passe de 6 caractères. |
| 🟡 Conseiller IA | Le modèle se règle par le secret `DEEPSEEK_MODEL`. L'utilisateur voit un message neutre au lieu de l'erreur technique. Si l'appel échoue, la question n'est pas décomptée. |
| 🟡 Restes à nettoyer | Migration `20261205101000` : fonctions internes retirées aux visiteurs non connectés, table `expense_tracker` supprimée seulement si elle est vide. |
| 🟡 Intégration continue rouge | `errorLogging.test.ts` est isolé et passe sans variables d'environnement. |
| 🟠 Vulnérabilités npm | `npm audit fix` les fait passer de 23 à 4. |
| 🟡 Charte et contraste | Thème par défaut en vert profond `#0F5F51`. Le contraste du texte blanc passe d'environ 2,5:1 à 7,9:1. |

Tests de non-régression ajoutés dans `src/lib/security.integration.test.ts` :
- suppression de son propre profil ;
- recréation du profil en admin ;
- date de création antidatée ;
- changement du type d'une dépense ;
- activation de formule par un non-admin ;
- export limité à ses propres données.

### Pages légales (éditeur : Elyon Créa)

- **`src/lib/legal.ts`** : l'identité de l'éditeur est rassemblée dans ce seul fichier. Un champ vide est masqué sur le site, jamais affiché comme « À FOURNIR ».
- **Mentions légales** : éditeur, vrais hébergeurs (Vercel, et Supabase en Irlande), loi gabonaise sur les données personnelles, droit gabonais applicable.
- **Politique de confidentialité** : réécrite à partir de ce que fait réellement le code. Elle couvre :
  - le cadre légal : loi n°001/2011 modifiée par la loi n°025/2023, sous le contrôle de l'APDPVP ;
  - tous les prestataires : Supabase, Vercel, Google, DeepSeek (Chine) ;
  - les transferts hors du Gabon, soumis à l'autorisation de l'APDPVP (article 171) ;
  - les durées de conservation, les droits des utilisateurs (dont l'export en libre-service) et le recours possible auprès de l'APDPVP.
- **CGU** : éditeur ajouté, droit gabonais, règlement amiable puis tribunaux de Libreville.

### Nouvelles fonctionnalités (migration `20261205102000`)

1. **Activation des formules dans l'Admin**
   - La page Admin affiche une section « Demandes de formule en attente », avec le nombre de jours d'attente.
   - Pour chaque demande : **Activer** (1 ou 12 mois) ou **Refuser**.
   - La base revérifie que l'utilisateur est admin. Un renouvellement prolonge l'échéance en cours. L'action est journalisée et l'utilisateur reçoit une notification.
2. **Export des données** : bouton dans Paramètres, rubrique « Mes données ». Il télécharge un JSON complet (même l'historique au-delà de la fenêtre Free) et un CSV des transactions lisible dans Excel.
3. **Relances d'expiration** : elles sont générées chaque jour à 7 h par une tâche planifiée côté serveur (15, 10, 5 et 0 jours avant l'échéance), et non plus par le navigateur. L'envoi par email viendra avec le SMTP transactionnel.

---

## 2. Tes étapes, dans l'ordre

### Étape 1 — Sauvegarder la base

Le plan gratuit de Supabase ne propose pas de sauvegarde téléchargeable, et `npx supabase db dump` exige Docker. On sauvegarde donc les **données** avec un script. Le **schéma**, lui, est déjà versionné dans `supabase/migrations`.

```bash
node --env-file=.env.test scripts/backup-data.mjs
```

- Le script écrit un fichier JSON par table, plus la liste des comptes, dans `backups/<date-heure>/`.
- Il doit finir par `Sauvegarde écrite dans …` **sans** « avec des erreurs ».
- Le dossier `backups/` est ignoré par git : il contient des données personnelles, ne le commite et ne le partage jamais.
- Un avertissement sur `expense_tracker` est normal si la table a déjà été supprimée.

### Étape 2 — Appliquer les migrations

Le projet est déjà lié (`IwaduCash_BD`). Avec la CLI Supabase v3, il faut **toujours ajouter `--remote`** : sans cette option, la commande vise une base locale (Docker) et échoue avec `ECONNREFUSED 127.0.0.1:54322`.

```bash
# 1. Simulation : n'écrit rien, affiche les migrations qui partiraient
npx supabase db push --remote --dry-run

# 2. Envoi réel en production
npx supabase db push --remote
```

4 migrations partiront. Vérifie la liste que `db push` affiche avant de confirmer :

| Migration | Contenu |
|---|---|
| `20260813090000_add_daily_income_recurrence` | Ta migration, pas encore commitée |
| `20261205100000_block_profile_recreation_and_tracker_bypass` | Faille admin + plafond Tracker |
| `20261205101000_ai_quota_refund_and_cleanup` | Quota IA rendu en cas d'erreur + nettoyage |
| `20261205102000_admin_activation_export_expiry_reminders` | Activation Admin, export, relances |

Si une migration échoue, `db push` s'arrête : copie l'erreur et envoie-la-moi.

### Étape 3 — Redéployer les fonctions serveur

```bash
npx supabase functions deploy ai-advisor
npx supabase functions deploy admin-dashboard
npx supabase functions delete smart-processor
```

La dernière commande supprime la fonction « Hello world » signalée par l'audit. Elle n'existe pas dans le dépôt.

### Étape 4 — Vérifier la sécurité en conditions réelles

```bash
npm run test:security
```

Ces tests utilisent ton `.env.test`. Ils créent puis suppriment 2 comptes de test.

### Étape 5 — Régler le tableau de bord Supabase

`config.toml` ne s'applique qu'en local, donc ces réglages se font à la main :

- [ ] **Authentication → Providers → Email** : longueur minimale du mot de passe = **8**.
- [ ] **Authentication → Attack Protection** : activer la protection contre les mots de passe divulgués. Elle n'est peut-être disponible qu'avec le plan Pro de Supabase, à vérifier sur ton projet.
- [ ] **Ton compte Supabase → Security** : activer la double authentification (2FA).
- [ ] *Optionnel* — **Edge Functions → Secrets** : `DEEPSEEK_MODEL`, seulement après avoir vérifié dans la documentation DeepSeek le nom du modèle actuel. Sans ce secret, la fonction utilise `deepseek-flash` (nom actuel ; `deepseek-v4-flash` est un alias retiré).

### Étape 6 — Mettre l'application en ligne

Commit puis push sur `main` : Vercel redéploie automatiquement. Je peux préparer le commit et la pull request si tu veux.

### Étape 7 — Compléter l'identité d'Elyon Créa

Dans `src/lib/legal.ts`, renseigne :

- [ ] `legalForm` : forme juridique (SARL, SUARL, entreprise individuelle…)
- [ ] `rccm` : numéro RCCM
- [ ] `nif` : numéro d'identification fiscale
- [ ] `address` : adresse du siège social
- [ ] `publicationManager` : nom du responsable de la publication

Chaque champ rempli apparaît automatiquement sur les pages légales.

### Étape 8 — Démarches auprès de l'APDPVP

Contact : [apdpvp.ga](https://www.apdpvp.ga), contact@apdpvp.ga, BP 23 859 Libreville.

- [ ] Déclarer le traitement des données des utilisateurs d'Iwadu Cash.
- [ ] Demander l'**autorisation de transfert** hors du Gabon (article 171), avec un sous-formulaire par pays de destination :
  - Irlande : Supabase (base de données) ;
  - États-Unis : Vercel (hébergement), Google (connexion) ;
  - Chine : DeepSeek (assistant IA).

La politique de confidentialité indique déjà qu'Elyon Créa « accomplit les formalités » : il faut donc réellement les lancer. Un échange avec un juriste gabonais reste conseillé.

### Étape 9 — Traiter la demande Essentiel en attente

La demande attend depuis le 13 août. Une fois le paiement reçu : page Admin → section « Demandes de formule en attente » → **Activer**.

### Étape 10 — Plus tard

- [ ] Mettre à jour zod 4 et vitest 4 pour supprimer les 4 vulnérabilités npm restantes. Ce sont des mises à jour majeures, à faire sur une branche dédiée.

---

## 3. Points de l'audit encore ouverts (hors code)

Ils dépendent de tes décisions :

- **Domaine** : acheter `iwaducash.com` et le brancher, puis ajouter le domaine au secret `ALLOWED_ORIGINS`. Sans ça, l'IA et l'Admin seront bloqués sur le nouveau domaine.
- **Hébergement** : Vercel Pro (environ 20 $ par mois) ou Cloudflare Pages. L'offre gratuite de Vercel interdit l'usage commercial.
- **Emails transactionnels** : Resend ou Brevo, avec SPF et DKIM sur le domaine. Ils permettront aussi d'envoyer les relances d'expiration par email.
- **Préproduction et sauvegarde** : un second projet Supabase, et une restauration testée au moins une fois.
- **Paiement** : SingPay, Airtel Money ou Moov Money. En attendant, l'activation manuelle depuis l'Admin fonctionne.
- **Grille tarifaire** : Pro ne se distingue d'Essentiel que par le quota IA. Faut-il garder Business visible ?

---

## Sources

- [Loi n°025/2023 — Journal officiel du Gabon](https://journal-officiel.ga/20085-025-2023-/)
- [Texte de la loi sur le site de l'APDPVP](https://www.apdpvp.ga/wp-content/uploads/2025/01/Gabon-Loi-025-2023-du-12-juillet-2023-portant-modification-de-la-loi-001-2011-du-25-septembre-relative-a-la-protection-des-donnees-a-caractere-personnel.pdf)
- [Exemple d'autorisation de transfert délivrée par l'APDPVP](https://www.apdpvp.ga/wp-content/uploads/2024/12/AUTORISATION-DE-TRANSFERT-STARTIMES-MEDIA-GABON-26-SEPTEMBRE-2023.pdf)
- [Africa Cybersecurity Mag — promulgation de la loi](https://cybersecuritymag.africa/protection-donnees-gabon-promulgation-nouvelle-loi/)
- [Mentions légales de Gabon Media Time (pratique locale)](https://gabonmediatime.com/mentions-legales/)
