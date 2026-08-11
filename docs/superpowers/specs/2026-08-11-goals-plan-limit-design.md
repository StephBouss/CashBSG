# C6.1 — Plafond d'objectifs financiers par plan

Date : 2026-08-11
Statut : Approuvé par l'utilisateur

## 1. Contexte et problème

`canAccessGoals()` (`src/lib/plan.ts`) bloque aujourd'hui l'intégralité de la
page Objectifs pour le plan Free : `GoalsPage.tsx` affiche une `UpsellCard` à
la place de la galerie, et le gating est désactivé en dur (`return true;`)
depuis une décision produit antérieure documentée dans le commentaire de la
fonction.

`CORRECTIONS-IWADU-CASH.md` (C6.1) fixe un nouveau découpage : Free doit avoir
un accès réel mais plafonné à **2 objectifs**, Essentiel/Pro/Business illimité
— un modèle de quota, pas de blocage total. C'est exactement le pattern déjà
en place et éprouvé pour les comptes d'épargne (`plan_catalog.savings_epargne_limit`
+ `enforce_savings_account_limit()` + `SavingsSection.tsx`), que cette
correction reprend à l'identique pour les objectifs.

## 2. Périmètre

Inclus :
- Colonne `goals_limit` sur `plan_catalog` + trigger serveur `enforce_goals_limit()`
- Exposition du champ dans `usePlanCatalog()`
- Remplacement du blocage total de `GoalsPage.tsx` par un plafond numérique
  (bouton désactivé + message d'incitation), au même endroit que la galerie
- Suppression de `canAccessGoals()` et de ses usages (devenu obsolète : plus
  de blocage booléen, seulement un quota comme pour le Tracker/l'IA/l'épargne)
- Ajout de `goals_limit` à la matrice de monotonicité déjà existante dans
  `security.integration.test.ts`

Hors périmètre :
- Tout autre plafond de C6.1 (Revenus/dépenses, Historique, Messages IA,
  Comptes d'épargne, Export/rapports) — déjà en place ou traités séparément
- Les messages marketing/CGU mentionnant les objectifs (non trouvés comme
  dépendant du gating actuel lors de l'exploration du code)
- Toute UI de type badge de remplacement (cf. décision ci-dessous : le badge
  est retiré, pas reformulé)

## 3. Base de données

Nouvelle migration `supabase/migrations/20260811100000_goals_limit.sql`, même
style que `20260806120000_plan_catalog.sql` (en-tête, constat, rollback en
commentaire) :

```sql
alter table public.plan_catalog add column goals_limit integer; -- null = illimité

update public.plan_catalog set goals_limit = 2 where plan = 'free';
-- essentiel/pro/business restent NULL (illimité)

create or replace function public.enforce_goals_limit()
returns trigger
language plpgsql
as $$
declare
  v_plan text;
  v_limit integer;
  v_count integer;
begin
  v_plan := public.effective_plan();
  select goals_limit into v_limit from public.plan_catalog where plan = v_plan;

  if v_limit is not null then
    select count(*) into v_count
    from public.goals
    where user_id = new.user_id and deleted_at is null;

    if v_count >= v_limit then
      raise exception 'Limite de % objectif(s) atteinte pour votre formule.', v_limit;
    end if;
  end if;

  return new;
end;
$$;

create trigger goals_enforce_limit
  before insert on public.goals
  for each row execute function public.enforce_goals_limit();
```

Copie conforme de `enforce_savings_account_limit()` (même structure, même
usage de `effective_plan()` et `deleted_at is null`). Rollback documenté en
commentaire d'en-tête : `drop trigger`, `drop function`, `alter table ...
drop column goals_limit`.

Défense en profondeur : le trigger protège même si l'UI est contournée
(insertion directe via l'API Supabase depuis le client, comme le fait déjà
`createGoal()`).

## 4. Catalogue client

`src/hooks/usePlanCatalog.ts` : ajoute `goalsLimit: number | null` à
`PlanCatalogEntry`, `goals_limit: number | null` à `PlanCatalogRow`, et le
mapping correspondant — même traitement que les 4 champs de limite existants.

## 5. UI

**`src/pages/GoalsPage.tsx`** :
- Supprime l'import et l'usage de `canAccessGoals` et de `UpsellCard`
- Ajoute `usePlanCatalog()`
- Calcule, comme `SavingsSection.tsx` :
  ```ts
  const plan = profile ? effectivePlan(profile.plan, profile.planExpiresAt) : "free";
  const entry = catalog?.find((c) => c.plan === plan);
  const limit = entry?.goalsLimit ?? null;
  const limitReached = limit !== null && goals.length >= limit;
  ```
- Rend toujours `GoalsGallery` (plus de branche `UpsellCard`), en lui passant
  `limit` et `limitReached`

**`src/components/goals/GoalsGallery.tsx`** :
- Nouvelles props `limit: number | null`, `limitReached: boolean`
- Bouton « Nouvel objectif » : `disabled={limitReached}` (même style
  `disabled:opacity-50` que le bouton de `SavingsSection.tsx`)
- Message inline sous le bouton quand `limitReached`, même formulation/style
  que `SavingsSection.tsx` :
  ```
  Vous avez atteint la limite de {limit} objectif(s) pour votre formule.
  Passez à un plan supérieur. (lien vers /app/mise-a-niveau)
  ```

## 6. Nettoyage (code devenu mort)

- `src/lib/plan.ts` : suppression de `canAccessGoals()` et de son
  commentaire — plus de blocage booléen à documenter
- `src/pages/GoalsPage.tsx` était l'unique appelant de `UpsellCard`
  (`src/components/plan/UpsellCard.tsx`) — une fois retiré, le composant
  n'a plus aucun usage dans le dépôt : suppression complète du fichier
- `src/components/layout/Sidebar.tsx` : retire l'import de `canAccessGoals`
  et remplace `showProBadgeOn` par `[]` — le mécanisme générique du badge
  (prop de `SidebarContent`) reste en place pour d'éventuels usages futurs,
  seul ce point d'alimentation disparaît
- `src/lib/plan.test.ts` : retire le `describe("canAccessGoals", ...)`
  (lignes 10-16) et son import

## 7. Tests

`src/lib/security.integration.test.ts`, bloc `IC-010 — plan_catalog est la
seule source de vérité exécutable des quotas/limites` : ajoute
`expect(rank(curr.goals_limit)).toBeGreaterThanOrEqual(rank(prev.goals_limit));`
à la boucle de monotonicité existante (même niveau de couverture que
`tracker_limit`/`savings_epargne_limit`/`savings_investissement_limit`).

Pas de test fonctionnel dédié au trigger `enforce_goals_limit()` lui-même :
aucun n'existe non plus pour `enforce_savings_account_limit()`, on ne
sur-couvre pas la nouvelle limite par rapport au pattern existant.

## 8. Critère d'acceptation

Un compte Free avec 2 objectifs actifs voit le bouton « Nouvel objectif »
désactivé et le message d'incitation ; une tentative d'insertion directe en
base au-delà de la limite échoue avec l'exception du trigger. Un compte
Essentiel/Pro/Business n'est jamais bloqué. La matrice de monotonicité
confirme qu'aucun plan supérieur n'est plus restrictif que Free sur
`goals_limit`.
