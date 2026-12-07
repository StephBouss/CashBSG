# Sauvegarde et restauration de la base

La sauvegarde est faite de deux parties :
- **Le schéma** : il est dans `supabase/migrations`, versionné dans git.
- **Les données** : elles sont exportées en JSON par `scripts/backup-data.mjs`.

La restauration reconstruit les deux dans un projet Supabase **vierge**. Aucune des deux étapes n'a besoin de Docker ni de `pg_dump`.

## 1. Sauvegarder

```bash
node --env-file=.env.test scripts/backup-data.mjs
```

- La sortie va dans `backups/<date-heure>/` : un fichier JSON par table, plus `auth_users.json`.
- Ce dossier est **ignoré par git**. Il contient des données personnelles : ne le commite pas et ne le partage pas.
- La liste des tables est dans `scripts/backup-tables.mjs`. Ajoute-y chaque nouvelle table. La restauration refuse de démarrer si une table du schéma manque à cette liste.

## 2. Restaurer

1. Crée un projet Supabase **vide**, dans la même région (eu-west-1), et note son mot de passe de base de données.
2. Récupère sa chaîne de connexion « Session pooler » (Dashboard → Connect). Elle a cette forme :
   `postgresql://postgres.<ref>:<mot de passe>@aws-1-eu-west-1.pooler.supabase.com:5432/postgres`
3. Recrée le schéma :
   ```bash
   npx supabase db push --db-url "<chaîne de connexion>" --yes
   ```
4. Recharge les données :
   ```bash
   RESTORE_DB_URL="<chaîne de connexion>" node scripts/restore-data.mjs backups/<date-heure>
   ```
   Le script affiche `✓ table : n/n` pour chaque table, puis `Restauration complète.`
5. Côté projet, reconfigure ce que la base ne contient pas (voir les limites ci-dessous).

Garde-fous du script :
- Il **refuse de viser la production** (`undjmorjdxzmenjgxccu`).
- Il travaille dans une seule transaction : en cas d'erreur, rien n'est écrit.
- Les triggers sont désactivés pendant le chargement. Sans ça, ils recréeraient les profils et les catégories par défaut, ou compteraient deux fois les versements sur les objectifs.

## Limites connues

| Élément | Restauré ? | Que faire |
|---|---|---|
| Données des 23 tables | Oui, à l'identique | — |
| Comptes, e-mails, métadonnées | Oui | — |
| Connexion Google | Oui | Reconfigurer le fournisseur Google dans Auth |
| **Mots de passe** (comptes e-mail) | **Non** : l'API d'administration ne les exporte pas | Chaque utilisateur passe par « Mot de passe oublié » |
| Fonctions Edge (ai-advisor…) | Non | `npx supabase functions deploy` |
| Secrets (DEEPSEEK…, ALLOWED_ORIGINS) | Non | `npx supabase secrets set` |
| Réglages Auth (URL, redirections, longueur du mot de passe) | Non | Dashboard → Authentication |

## Test du 7 décembre 2026

Réalisé avec l'accord de Steph, sur un projet temporaire (`IwaduCash_RestoreTest`, offre gratuite, eu-west-1), supprimé à la fin du test.

| Étape | Résultat |
|---|---|
| Sauvegarde de la production | 23 tables, 8 comptes |
| `db push` des 56 migrations sur la base vierge | OK, aucune erreur |
| Restauration des données | Tous les volumes identiques (8 comptes, 72 catégories, 45 dépenses…) |
| Empreinte md5 du contenu de chaque table, production vs copie | **24/24 identiques** |
| RLS, avec un utilisateur simulé | Il ne voit que ses 18 dépenses et son profil |
| API publique | `get_plan_catalog` répond ; l'accès anonyme aux dépenses est refusé (401) |

Problèmes trouvés et corrigés pendant le test :
- **7 tables étaient absentes de la sauvegarde** : `ai_usage`, `ai_monthly_reviews`, `app_settings`, `free_month_credits`, `referral_codes`, `referrals`, `spending_challenges`. Elles sont maintenant dans `scripts/backup-tables.mjs`, et la restauration vérifie que la liste est complète.
- `expense_tracker`, supprimée par la migration d'hygiène, a été retirée de la liste.
- `ai_usage` et `ai_monthly_reviews` ont un identifiant de type `identity always` : le script insère maintenant avec `overriding system value`.

**Fréquence recommandée** : une sauvegarde avant chaque `db push` en production et au moins une par semaine. Un test de restauration à refaire après chaque changement de schéma important.
