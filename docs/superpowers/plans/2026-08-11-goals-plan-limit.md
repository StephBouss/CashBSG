# C6.1 — Plafond d'objectifs financiers par plan — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remplacer le blocage total de la page Objectifs pour le plan Free par un plafond numérique de 2 objectifs (illimité pour Essentiel/Pro/Business), appliqué à la fois en base et côté UI.

**Architecture:** Reprend à l'identique le pattern déjà en production pour les comptes d'épargne : une colonne `plan_catalog.goals_limit` lue par un trigger `before insert` sur `goals` (défense en profondeur serveur) et par `usePlanCatalog()` côté client, qui pilote un bouton désactivé + message d'incitation dans `GoalsGallery`. `canAccessGoals()` et `UpsellCard` (son seul appelant) deviennent morts et sont supprimés.

**Tech Stack:** Supabase Postgres (migration SQL, trigger plpgsql), React + TypeScript (Vite), TanStack Query, Vitest.

**Spec de référence :** `docs/superpowers/specs/2026-08-11-goals-plan-limit-design.md`

## Global Constraints

- Toutes les valeurs de limite vivent dans `plan_catalog` (base) — jamais de table de valeurs dupliquée côté client (`src/lib/plan.ts` ne garde que des types/helpers purs, comme documenté dans le commentaire IC-010 de ce fichier).
- Convention de nommage déjà en place : colonne SQL `snake_case` (`goals_limit`) ↔ champ TS `camelCase` (`goalsLimit`), mappé explicitement dans `usePlanCatalog.ts` (pas de mapping automatique).
- `tsconfig.app.json` a `noUnusedLocals`/`noUnusedParameters` stricts : tout import devenu inutile (ex. `canAccessGoals`, `UpsellCard`) fait échouer `npx tsc -b` — chaque tâche doit laisser le dépôt dans un état qui compile.
- Pas de tests de composants React dans ce dépôt (aucun `.test.tsx` n'existe) — seule la logique pure (`src/lib/*.test.ts`) et les policies/triggers serveur (`security.integration.test.ts`) sont testés automatiquement. Ne pas introduire de nouveau framework de test de composants pour cette tâche.
- Aucun accès CLI/DB direct à ce projet Supabase depuis cette session (pas de Supabase CLI installé, pas de connexion Postgres directe) : la migration du Task 1 doit être appliquée manuellement par l'utilisateur (tableau de bord Supabase → SQL Editor, ou `supabase db push` s'il a la CLI configurée en local) avant que le test d'intégration du Task 6 puisse réellement passer contre le projet lié.
- `npm run test:security` (Task 6) exige `.env.test` (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) déjà présent dans ce dépôt — ne jamais committer ce fichier ni afficher son contenu.

---

### Task 1: Migration — `goals_limit` sur `plan_catalog` + trigger `enforce_goals_limit`

**Files:**
- Create: `supabase/migrations/20260811100000_goals_limit.sql`

**Interfaces:**
- Produces: colonne `public.plan_catalog.goals_limit integer` (`null` = illimité), fonction `public.enforce_goals_limit()`, trigger `goals_enforce_limit` sur `public.goals`. Consommé par Task 2 (`usePlanCatalog`) et Task 6 (test de monotonicité).

- [ ] **Step 1: Écrire la migration**

```sql
-- C6.1 (CORRECTIONS-IWADU-CASH.md) — Plafond d'objectifs financiers par plan.
--
-- Constat : `canAccessGoals()` (src/lib/plan.ts) bloque aujourd'hui la
-- totalité de la page Objectifs pour Free (gating désactivé en dur, cf.
-- commentaire de la fonction), alors que le découpage produit cible un
-- accès réel mais plafonné (2 objectifs Free, illimité Essentiel/Pro/
-- Business) — même modèle que `savings_epargne_limit` /
-- `enforce_savings_account_limit()` (20260806120000_plan_catalog.sql),
-- repris ici à l'identique pour rester la seule source de vérité
-- exécutable des limites (IC-010).
--
-- Rollback :
--   drop trigger if exists goals_enforce_limit on public.goals;
--   drop function if exists public.enforce_goals_limit();
--   alter table public.plan_catalog drop column goals_limit;

alter table public.plan_catalog add column goals_limit integer; -- null = illimité

update public.plan_catalog set goals_limit = 2 where plan = 'free';
-- essentiel/pro/business restent NULL (illimité), valeur par défaut de la colonne.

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

drop trigger if exists goals_enforce_limit on public.goals;
create trigger goals_enforce_limit
  before insert on public.goals
  for each row execute function public.enforce_goals_limit();
```

- [ ] **Step 2: Relecture manuelle contre le pattern existant**

Comparer côte à côte avec `enforce_savings_account_limit()` dans
`supabase/migrations/20260806120000_plan_catalog.sql` (lignes 139-166) :
même usage de `effective_plan()`, même filtre `deleted_at is null`, même
forme de message d'exception. Aucune exécution automatisée possible dans
cette session (pas de CLI/DB liée) — la vérification effective aura lieu au
Task 6, une fois la migration appliquée manuellement par l'utilisateur.

- [ ] **Step 3: Commit**

```bash
git add supabase/migrations/20260811100000_goals_limit.sql
git commit -m "$(cat <<'EOF'
C6.1 — Colonne goals_limit + trigger enforce_goals_limit

Copie conforme d'enforce_savings_account_limit() pour les objectifs
financiers : Free plafonné à 2, illimité pour les autres plans.

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 2: Exposer `goalsLimit` dans `usePlanCatalog()`

**Files:**
- Modify: `src/hooks/usePlanCatalog.ts:1-68`

**Interfaces:**
- Consumes: colonne `goals_limit` produite par Task 1.
- Produces: `PlanCatalogEntry.goalsLimit: number | null`, consommé par Task 3 (`GoalsPage.tsx`).

- [ ] **Step 1: Ajouter le champ au type public, au type de ligne brute et au mapping**

Remplacer le contenu de `src/hooks/usePlanCatalog.ts` par :

```ts
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { REFERENCE_QUERY_OPTIONS } from "@/lib/queryConfig";
import type { Plan } from "@/types/budget";

export interface PlanCatalogEntry {
  plan: Plan;
  sortOrder: number;
  label: string;
  priceDisplay: string;
  priceMonthlyXaf: number;
  priceAnnualXaf: number;
  aiQuota: number;
  trackerLimit: number | null;
  savingsEpargneLimit: number | null;
  savingsInvestissementLimit: number | null;
  goalsLimit: number | null;
  historyWindowMonths: number | null;
  commercialisable: boolean;
}

interface PlanCatalogRow {
  plan: Plan;
  sort_order: number;
  label: string;
  price_display: string;
  price_monthly_xaf: number;
  price_annual_xaf: number;
  ai_quota: number;
  tracker_limit: number | null;
  savings_epargne_limit: number | null;
  savings_investissement_limit: number | null;
  goals_limit: number | null;
  history_window_months: number | null;
  commercialisable: boolean;
}

/**
 * IC-010 — catalogue serveur des plans
 * (supabase/migrations/20260806120000_plan_catalog.sql,
 * 20260807130000_plan_catalog_single_source.sql,
 * 20260811100000_goals_limit.sql) : seule source de vérité
 * exécutable des prix/quotas/limites. `src/lib/plan.ts` ne conserve plus
 * que des types et helpers purs (aucune table de valeurs dupliquée) — tout
 * affichage de prix/quota consomme ce hook directement.
 */
export function usePlanCatalog() {
  return useQuery({
    queryKey: ["plan-catalog"],
    ...REFERENCE_QUERY_OPTIONS,
    queryFn: async (): Promise<PlanCatalogEntry[]> => {
      const { data, error } = await supabase.rpc("get_plan_catalog");
      if (error) throw error;

      return (data as PlanCatalogRow[]).map((row) => ({
        plan: row.plan,
        sortOrder: row.sort_order,
        label: row.label,
        priceDisplay: row.price_display,
        priceMonthlyXaf: Number(row.price_monthly_xaf),
        priceAnnualXaf: Number(row.price_annual_xaf),
        aiQuota: row.ai_quota,
        trackerLimit: row.tracker_limit,
        savingsEpargneLimit: row.savings_epargne_limit,
        savingsInvestissementLimit: row.savings_investissement_limit,
        goalsLimit: row.goals_limit,
        historyWindowMonths: row.history_window_months,
        commercialisable: row.commercialisable,
      }));
    },
  });
}
```

- [ ] **Step 2: Vérifier que le projet compile**

Run: `npx tsc -b`
Expected: aucune erreur (le champ n'est pas encore consommé, ce qui est
normal — `goalsLimit` est un champ optionnel supplémentaire sur un type déjà
utilisé ailleurs sans lui).

- [ ] **Step 3: Commit**

```bash
git add src/hooks/usePlanCatalog.ts
git commit -m "$(cat <<'EOF'
C6.1 — Expose goalsLimit dans usePlanCatalog()

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 3: Plafond dans l'UI — `GoalsGallery.tsx` + `GoalsPage.tsx`

**Files:**
- Modify: `src/components/goals/GoalsGallery.tsx:1-54` (imports + interface + bouton)
- Modify: `src/pages/GoalsPage.tsx` (fichier entier)

**Interfaces:**
- Consumes: `PlanCatalogEntry.goalsLimit` (Task 2), `usePlanCatalog()`, `effectivePlan(plan, planExpiresAt)` de `@/lib/plan`.
- Produces: `GoalsGallery` accepte désormais `limit: number | null` et `limitReached: boolean` — aucune autre tâche ne consomme ces props après celle-ci.

- [ ] **Step 1: Ajouter les props `limit`/`limitReached` à `GoalsGallery` et désactiver le bouton**

Dans `src/components/goals/GoalsGallery.tsx`, ajouter l'import de `Link` et
étendre l'interface (remplacer les lignes 1-13) :

```tsx
import { useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { deleteGoal, useUnreconciledOpeningBalances } from "@/hooks/useGoals";
import { goalProgressPct, isGoalAchieved } from "@/lib/goalsProgress";
import { ContributeToGoalModal } from "@/components/goals/ContributeToGoalModal";
import type { Goal } from "@/types/budget";

interface GoalsGalleryProps {
  goals: Goal[];
  limit: number | null;
  limitReached: boolean;
  onChanged: () => void;
  onAddClick: () => void;
  onEditClick: (goal: Goal) => void;
}
```

Puis remplacer la signature du composant (ligne ~28) :

```tsx
export function GoalsGallery({ goals, onChanged, onAddClick, onEditClick }: GoalsGalleryProps) {
```

par :

```tsx
export function GoalsGallery({ goals, limit, limitReached, onChanged, onAddClick, onEditClick }: GoalsGalleryProps) {
```

Puis remplacer le bloc du bouton « Nouvel objectif » — le bloc exact
actuellement présent :

```tsx
      <div className="flex items-center justify-end mb-6 px-2">
        <button
          onClick={onAddClick}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white"
          style={{
            background: "linear-gradient(135deg, var(--color-primary) 0%, var(--color-primary-dark) 100%)",
            boxShadow: "0 4px 16px rgba(16,185,129,0.25)",
          }}
        >
          <Icon i="plus" size={14} className="text-white" />
          Nouvel objectif
        </button>
      </div>
```

par :

```tsx
      <div className="flex items-center justify-end mb-2 px-2">
        <button
          onClick={onAddClick}
          disabled={limitReached}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white disabled:opacity-50"
          style={{
            background: "linear-gradient(135deg, var(--color-primary) 0%, var(--color-primary-dark) 100%)",
            boxShadow: "0 4px 16px rgba(16,185,129,0.25)",
          }}
        >
          <Icon i="plus" size={14} className="text-white" />
          Nouvel objectif
        </button>
      </div>

      {limitReached && (
        <p className="text-xs mb-4 px-2 text-right" style={{ color: "#EF4444" }}>
          Vous avez atteint la limite de {limit} objectif{limit && limit > 1 ? "s" : ""} pour votre formule.{" "}
          <Link to="/app/mise-a-niveau" className="underline font-medium">
            Passez à un plan supérieur
          </Link>
          .
        </p>
      )}
```

- [ ] **Step 2: Recâbler `GoalsPage.tsx`**

Remplacer l'intégralité de `src/pages/GoalsPage.tsx` par :

```tsx
import { useState } from "react";
import { useGoals } from "@/hooks/useGoals";
import { useProfile } from "@/hooks/useProfile";
import { usePlanCatalog } from "@/hooks/usePlanCatalog";
import { effectivePlan } from "@/lib/plan";
import { GoalsGallery } from "@/components/goals/GoalsGallery";
import { NewGoalModal } from "@/components/goals/NewGoalModal";
import type { Goal } from "@/types/budget";

export default function GoalsPage() {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const { data: goals = [], refetch } = useGoals();
  const { data: profile } = useProfile();
  const { data: catalog } = usePlanCatalog();

  const plan = profile ? effectivePlan(profile.plan, profile.planExpiresAt) : "free";
  const entry = catalog?.find((c) => c.plan === plan);
  const limit = entry?.goalsLimit ?? null;
  const limitReached = limit !== null && goals.length >= limit;

  const closeModal = () => {
    setModalOpen(false);
    setEditingGoal(null);
  };

  return (
    <div className="flex flex-col min-w-0">
      <div className="mb-6">
        <h1 className="text-2xl font-headings font-semibold text-foreground">Objectifs financiers</h1>
        <p className="text-sm text-muted-foreground mt-0.5">Suivi de votre épargne</p>
      </div>

      <GoalsGallery
        goals={goals}
        limit={limit}
        limitReached={limitReached}
        onChanged={() => refetch()}
        onAddClick={() => setModalOpen(true)}
        onEditClick={(goal) => setEditingGoal(goal)}
      />
      {(modalOpen || editingGoal) && (
        <NewGoalModal goal={editingGoal ?? undefined} onClose={closeModal} onCreated={() => refetch()} />
      )}
    </div>
  );
}
```

Cette version ne référence plus `canAccessGoals` ni `UpsellCard`.

- [ ] **Step 3: Vérifier que le projet compile**

Run: `npx tsc -b`
Expected: aucune erreur.

- [ ] **Step 4: Vérification manuelle dans le navigateur**

Lancer `npm run dev`, se connecter avec un compte Free ayant déjà 2
objectifs (ou en créer 2 depuis l'UI), ouvrir `/app/objectifs` : la galerie
s'affiche (plus d'écran de blocage), le bouton « Nouvel objectif » est grisé
et le message avec le lien « Passez à un plan supérieur » apparaît. Avec un
compte Essentiel/Pro ou un compte Free à moins de 2 objectifs, le bouton
reste actif.

- [ ] **Step 5: Commit**

```bash
git add src/components/goals/GoalsGallery.tsx src/pages/GoalsPage.tsx
git commit -m "$(cat <<'EOF'
C6.1 — Plafond de 2 objectifs Free dans l'UI (au lieu du blocage total)

GoalsPage affiche désormais la galerie pour tous les plans ; GoalsGallery
désactive le bouton d'ajout et affiche un message d'incitation une fois
goalsLimit atteint, même pattern que SavingsSection.

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 4: Retirer `canAccessGoals` du Sidebar

**Files:**
- Modify: `src/components/layout/Sidebar.tsx:5,175`

**Interfaces:**
- Consumes: rien de nouveau.
- Produces: plus aucun import de `canAccessGoals` dans ce fichier — dernière étape avant sa suppression au Task 5.

- [ ] **Step 1: Retirer l'import et figer `showProBadgeOn` à `[]`**

Supprimer la ligne `import { canAccessGoals } from "@/lib/plan";` (ligne 5).

Remplacer la ligne 175 :

```tsx
  const showProBadgeOn = profile && !canAccessGoals(profile.plan) ? ["/app/objectifs"] : [];
```

par :

```tsx
  const showProBadgeOn: string[] = [];
```

Le mécanisme générique du badge (prop `showProBadgeOn` de `SidebarContent`,
ligne 27) reste en place pour d'éventuels usages futurs — seul ce point
d'alimentation disparaît, plus aucune route n'active de badge « Pro »
aujourd'hui.

- [ ] **Step 2: Vérifier que le projet compile**

Run: `npx tsc -b`
Expected: aucune erreur.

- [ ] **Step 3: Vérification manuelle dans le navigateur**

Avec `npm run dev`, se connecter avec un compte Free et ouvrir le sidebar :
l'entrée « Objectifs » n'affiche plus de badge « Pro ».

- [ ] **Step 4: Commit**

```bash
git add src/components/layout/Sidebar.tsx
git commit -m "$(cat <<'EOF'
C6.1 — Retire le badge Pro sur Objectifs (Free a désormais un accès réel)

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 5: Supprimer `canAccessGoals`, `UpsellCard` et le test devenu obsolète

**Files:**
- Modify: `src/lib/plan.ts:17-25`
- Modify: `src/lib/plan.test.ts:1-16`
- Delete: `src/components/plan/UpsellCard.tsx`

**Interfaces:**
- Consumes: confirmation que Task 3 (GoalsPage) et Task 4 (Sidebar) ont déjà retiré tous les appelants de `canAccessGoals` et `UpsellCard`.
- Produces: rien — fin de la chaîne de nettoyage.

- [ ] **Step 1: Vérifier qu'il ne reste aucun appelant**

Run: `grep -rn "canAccessGoals\|UpsellCard" src --include=*.ts --include=*.tsx`
Expected: uniquement des correspondances dans `src/lib/plan.ts` (la
définition) et `src/lib/plan.test.ts` (le test) — aucune dans
`GoalsPage.tsx`, `Sidebar.tsx` ou ailleurs.

- [ ] **Step 2: Retirer `canAccessGoals` de `plan.ts`**

Dans `src/lib/plan.ts`, supprimer ce bloc (lignes 17-25 actuelles, entre
`upgradeOptions` et `canAccessFullHistory`) :

```ts
/** Objectifs financiers illimités : réservé aux offres payantes (voir tarifs).
 * Temporairement désactivé à la demande — accessible à tous les plans pour
 * l'instant. Remettre `return plan !== "free";` pour réactiver le gating. */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function canAccessGoals(_plan: Plan): boolean {
  return true;
}

```

Le fichier passe directement de `upgradeOptions` à
`canAccessFullHistory`, séparés par une seule ligne vide.

- [ ] **Step 3: Retirer le test obsolète de `plan.test.ts`**

Remplacer les 16 premières lignes de `src/lib/plan.test.ts` :

```ts
import { describe, expect, it } from "vitest";
import { canAccessGoals, canAccessFullHistory, effectivePlan, PLAN_LABELS, PLAN_ORDER } from "@/lib/plan";

// P1.2 — ce test contredisait l'implémentation réelle (canAccessGoals
// renvoie toujours true, cf. le commentaire dans plan.ts : gating désactivé
// "à la demande"). Règle produit la plus récente = le code, pas l'audit
// daté : le test est aligné dessus. DÉCISION PRODUIT REQUISE : si le gating
// doit être réactivé (return plan !== "free"), remettre `false` ici et
// ajuster à nouveau les mentions marketing/CGU qui n'en parlent plus.
describe("canAccessGoals", () => {
  it("allows every plan while the gate is disabled by product request", () => {
    for (const plan of PLAN_ORDER) {
      expect(canAccessGoals(plan)).toBe(true);
    }
  });
});

describe("canAccessFullHistory", () => {
```

par :

```ts
import { describe, expect, it } from "vitest";
import { canAccessFullHistory, effectivePlan, PLAN_LABELS, PLAN_ORDER } from "@/lib/plan";

describe("canAccessFullHistory", () => {
```

- [ ] **Step 4: Supprimer `UpsellCard.tsx`**

```bash
git rm src/components/plan/UpsellCard.tsx
```

- [ ] **Step 5: Lancer la suite de tests unitaires**

Run: `npm run test`
Expected: tous les tests passent (en particulier `src/lib/plan.test.ts`),
aucune référence résiduelle à `canAccessGoals`.

- [ ] **Step 6: Vérifier que le projet compile**

Run: `npx tsc -b`
Expected: aucune erreur (confirme qu'aucun fichier ne référence plus
`UpsellCard` ni `canAccessGoals`).

- [ ] **Step 7: Commit**

```bash
git add src/lib/plan.ts src/lib/plan.test.ts
git commit -m "$(cat <<'EOF'
C6.1 — Supprime canAccessGoals et UpsellCard, devenus morts

Le plafond d'objectifs est désormais géré par goalsLimit (plan_catalog),
plus par un blocage booléen de page. UpsellCard n'avait plus d'appelant.

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
EOF
)"
```

---

### Task 6: Étendre la matrice de monotonicité à `goals_limit`

**Files:**
- Modify: `src/lib/security.integration.test.ts:653-673`

**Interfaces:**
- Consumes: colonne `plan_catalog.goals_limit` (Task 1, doit être appliquée sur le projet Supabase lié avant que ce test puisse passer).
- Produces: rien — dernière tâche du plan.

- [ ] **Step 1: Étendre la boucle de monotonicité**

Dans `src/lib/security.integration.test.ts`, dans le `describe("IC-010 —
plan_catalog est la seule source de vérité exécutable des quotas/limites",
...)`, remplacer la boucle `for` du premier test :

```ts
    for (let i = 1; i < (catalog ?? []).length; i++) {
      const prev = catalog![i - 1];
      const curr = catalog![i];
      expect(curr.ai_quota).toBeGreaterThanOrEqual(prev.ai_quota);
      expect(rank(curr.tracker_limit)).toBeGreaterThanOrEqual(rank(prev.tracker_limit));
      expect(rank(curr.savings_epargne_limit)).toBeGreaterThanOrEqual(rank(prev.savings_epargne_limit));
      expect(rank(curr.savings_investissement_limit)).toBeGreaterThanOrEqual(rank(prev.savings_investissement_limit));
    }
```

par :

```ts
    for (let i = 1; i < (catalog ?? []).length; i++) {
      const prev = catalog![i - 1];
      const curr = catalog![i];
      expect(curr.ai_quota).toBeGreaterThanOrEqual(prev.ai_quota);
      expect(rank(curr.tracker_limit)).toBeGreaterThanOrEqual(rank(prev.tracker_limit));
      expect(rank(curr.savings_epargne_limit)).toBeGreaterThanOrEqual(rank(prev.savings_epargne_limit));
      expect(rank(curr.savings_investissement_limit)).toBeGreaterThanOrEqual(rank(prev.savings_investissement_limit));
      expect(rank(curr.goals_limit)).toBeGreaterThanOrEqual(rank(prev.goals_limit));
    }
```

- [ ] **Step 2: Confirmer que la migration du Task 1 est appliquée sur le projet lié**

Avant d'exécuter ce test, vérifier auprès de l'utilisateur que
`supabase/migrations/20260811100000_goals_limit.sql` a bien été appliquée
sur le projet Supabase référencé par `.env.test`. Si ce n'est pas le cas, le
Step 3 échouera avec une erreur Postgres `column "goals_limit" does not
exist` — ce n'est pas un bug de ce test, c'est un pré-requis d'infra externe
à cette session (voir Global Constraints).

- [ ] **Step 3: Lancer le test de sécurité**

Run: `npm run test:security`
Expected: `IC-010 — plan_catalog est la seule source de vérité exécutable
des quotas/limites` passe, y compris la nouvelle assertion `goals_limit`.

- [ ] **Step 4: Commit**

```bash
git add src/lib/security.integration.test.ts
git commit -m "$(cat <<'EOF'
C6.1 — Ajoute goals_limit à la matrice de monotonicité des plans

Co-Authored-By: Claude Sonnet 5 <noreply@anthropic.com>
EOF
)"
```
