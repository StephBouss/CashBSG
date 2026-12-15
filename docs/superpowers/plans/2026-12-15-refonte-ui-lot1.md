# Refonte UI — Lot 1 (socle visuel + navigation) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Donner à l'espace `/app` le style « verre émeraude » de l'accueil, une mise en avant forte des éléments d'action, et une barre de navigation mobile en bas avec bouton « + ».

**Architecture:** Les styles de surfaces (verre, verre teinté, fond plein) sont calculés par une fonction pure testée (`src/lib/ui/surfaces.ts`) et consommés par `GlassCard`/`Button`. La navigation est décrite une seule fois (`src/components/layout/navConfig.ts`, testé) et rendue par la barre latérale (≥ 768 px) et par `BottomTabBar` + `MoreSheet` (< 768 px). `AppLayout` porte le fond animé et la fenêtre d'ajout globale.

**Tech Stack:** React 18, TypeScript, Tailwind 3, CSS variables (thèmes `data-theme`), Vitest (environnement node, pas de React Testing Library), Playwright MCP pour la vérification visuelle.

Spec : `docs/superpowers/specs/2026-12-15-refonte-ui-design.md`.

## Global Constraints

- Réponses, libellés et commentaires en français.
- Mobile-first ; point de rupture mobile/ordinateur = `md` (768 px).
- Dégradé des boutons principaux : `#059669 → #047857`.
- Orange d'action : `#EA580C → #C2410C`. Rouge danger : `#DC2626 → #B91C1C`.
- Émeraude `#10B981` réservé aux halos, icônes, barres (jamais sous du texte blanc).
- Thème « Vert clair » : `--color-primary: #059669`, `--color-primary-dark: #047857`.
- Toute animation nouvelle est coupée sous `prefers-reduced-motion: reduce`.
- Aucune modification de données, requêtes ou logique métier.
- Phase de test : quand `useBetaTest().data?.active`, « Donner mon avis » (`/app/avis`) remplace « Mettre à niveau ».
- Chaque fichier modifié garde ses fins de ligne (CRLF dans ce dépôt).
- Vérifications de fin : `npm run lint`, `npx tsc -b`, `npx vitest run`, `npm run build`.

---

### Task 1: Jetons de couleur et animations globales

**Files:**
- Modify: `src/index.css` (bloc `:root` lignes 16-55 ; bloc `@media (prefers-reduced-motion)` en fin de fichier)

**Interfaces:**
- Produces: variables CSS `--accent-action-from`, `--accent-action-to`, `--accent-danger-from`, `--accent-danger-to`, `--accent-success`, `--primary-gradient` ; classes `.animate-shine`, `.animate-halo`, `.animate-halo-slow`.

- [ ] **Step 1: Changer le vert du thème par défaut et ajouter les jetons**

Dans `:root`, remplacer :

```css
  --color-primary: #0F5F51;
  --color-primary-dark: #0A4A3F;
```

par :

```css
  --color-primary: #059669;
  --color-primary-dark: #047857;
```

et ajouter juste avant l'accolade fermante de `:root` :

```css
  /* Mise en avant (communes à tous les thèmes, contraste vérifié avec du
     texte blanc : #C2410C 5.2:1, #B91C1C 6.5:1, #047857 5.5:1). */
  --accent-action-from: #ea580c;
  --accent-action-to: #c2410c;
  --accent-danger-from: #dc2626;
  --accent-danger-to: #b91c1c;
  --accent-success: #10b981;
  --primary-gradient: linear-gradient(135deg, var(--color-primary), var(--color-primary-dark));
```

Les blocs `[data-theme=...]` ne redéfinissent pas ces jetons : ils héritent de `:root`. `--primary-gradient` suit la couleur primaire de chaque thème.

- [ ] **Step 2: Ajouter les animations reflet et halo**

Avant le bloc `@media (prefers-reduced-motion: reduce)` :

```css
/* Reflet qui balaie un fond plein (Tracker, alertes). */
@keyframes shine-sweep {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}

.animate-shine {
  background-image: linear-gradient(110deg, transparent 35%, rgba(255, 255, 255, 0.28) 50%, transparent 65%);
  background-size: 200% 100%;
  background-repeat: no-repeat;
  animation: shine-sweep 3.5s linear infinite;
}

/* Halos de fond de l'application (mêmes trajectoires que l'accueil, plus lentes). */
.animate-halo {
  animation: blob-float 24s ease-in-out infinite;
}

.animate-halo-slow {
  animation: blob-float 32s ease-in-out infinite reverse;
}
```

Et dans le bloc `@media (prefers-reduced-motion: reduce)`, ajouter `.animate-shine, .animate-halo, .animate-halo-slow` à la liste des sélecteurs `animation: none`.

- [ ] **Step 3: Vérifier la compilation**

Run: `npm run build`
Expected: `✓ built in …`

- [ ] **Step 4: Commit**

```bash
git add src/index.css
git commit -m "style: jetons de mise en avant, vert émeraude et animations reflet/halo"
```

---

### Task 2: Styles de surfaces (fonction pure testée)

**Files:**
- Create: `src/lib/ui/surfaces.ts`
- Test: `src/lib/ui/surfaces.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type SurfaceTone = "default" | "success" | "warning" | "danger";
  export type SurfaceSolid = "action" | "danger" | "primary";
  export function surfaceStyle(opts?: { tone?: SurfaceTone; solid?: SurfaceSolid }): React.CSSProperties;
  export function isSolidSurface(opts?: { solid?: SurfaceSolid }): boolean;
  ```

- [ ] **Step 1: Écrire les tests**

```ts
import { describe, expect, it } from "vitest";
import { isSolidSurface, surfaceStyle } from "@/lib/ui/surfaces";

describe("surfaceStyle", () => {
  it("verre par défaut : fond translucide du thème et flou", () => {
    const s = surfaceStyle();
    expect(s.background).toBe("rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.6)");
    expect(s.backdropFilter).toBe("blur(20px)");
    expect(s.color).toBeUndefined();
  });

  it("verre teinté : bordure et fond de la couleur du message", () => {
    expect(String(surfaceStyle({ tone: "danger" }).border)).toContain("220,38,38");
    expect(String(surfaceStyle({ tone: "success" }).border)).toContain("16,185,129");
    expect(String(surfaceStyle({ tone: "warning" }).border)).toContain("234,88,12");
  });

  it("fond plein : dégradé de jetons et texte blanc", () => {
    const s = surfaceStyle({ solid: "action" });
    expect(s.backgroundColor).toBe("var(--accent-action-to)");
    expect(String(s.background)).toContain("var(--accent-action-from)");
    expect(s.color).toBe("#ffffff");
  });

  it("le fond plein l'emporte sur la teinte", () => {
    expect(surfaceStyle({ tone: "success", solid: "danger" }).color).toBe("#ffffff");
  });
});

describe("isSolidSurface", () => {
  it("vrai seulement avec solid", () => {
    expect(isSolidSurface()).toBe(false);
    expect(isSolidSurface({ solid: "primary" })).toBe(true);
  });
});
```

- [ ] **Step 2: Lancer les tests (échec attendu)**

Run: `npx vitest run src/lib/ui/surfaces.test.ts`
Expected: FAIL, `Failed to resolve import "@/lib/ui/surfaces"`.

- [ ] **Step 3: Implémenter**

```ts
import type { CSSProperties } from "react";

/** Verre teinté : reste translucide, prend la couleur du message. */
export type SurfaceTone = "default" | "success" | "warning" | "danger";
/** Fond plein : pour ce qui demande une action (texte blanc). */
export type SurfaceSolid = "action" | "danger" | "primary";

const TINTS: Record<Exclude<SurfaceTone, "default">, string> = {
  success: "16,185,129",
  warning: "234,88,12",
  danger: "220,38,38",
};

const SOLIDS: Record<SurfaceSolid, { from: string; to: string; shadow: string }> = {
  action: { from: "var(--accent-action-from)", to: "var(--accent-action-to)", shadow: "rgba(194,65,12,0.32)" },
  danger: { from: "var(--accent-danger-from)", to: "var(--accent-danger-to)", shadow: "rgba(185,28,28,0.30)" },
  primary: { from: "var(--color-primary)", to: "var(--color-primary-dark)", shadow: "rgba(4,120,87,0.28)" },
};

export function isSolidSurface(opts: { solid?: SurfaceSolid } = {}): boolean {
  return !!opts.solid;
}

export function surfaceStyle(opts: { tone?: SurfaceTone; solid?: SurfaceSolid } = {}): CSSProperties {
  if (opts.solid) {
    const s = SOLIDS[opts.solid];
    return {
      backgroundColor: s.to,
      background: `linear-gradient(135deg, ${s.from}, ${s.to})`,
      border: "1px solid rgba(255,255,255,0.18)",
      boxShadow: `0 12px 32px ${s.shadow}`,
      color: "#ffffff",
    };
  }
  const glass = {
    backdropFilter: "blur(20px)",
    WebkitBackdropFilter: "blur(20px)",
  } satisfies CSSProperties;
  if (!opts.tone || opts.tone === "default") {
    return {
      ...glass,
      background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.6)",
      border: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.85)",
      boxShadow: "0 12px 40px rgba(120,120,180,0.12)",
    };
  }
  const rgb = TINTS[opts.tone];
  return {
    ...glass,
    background: `linear-gradient(135deg, rgba(${rgb},0.14), rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.6))`,
    border: `1.5px solid rgba(${rgb},0.45)`,
    boxShadow: `0 12px 32px rgba(${rgb},0.12)`,
  };
}
```

`backgroundColor` sur les fonds pleins sert de couleur de repli et de référence pour le contraste.

- [ ] **Step 4: Lancer les tests**

Run: `npx vitest run src/lib/ui/surfaces.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/ui/surfaces.ts src/lib/ui/surfaces.test.ts
git commit -m "feat(ui): styles de surfaces verre, verre teinté et fond plein"
```

---

### Task 3: Composants communs (GlassCard, Button, Pill, PageHeader, Reveal)

**Files:**
- Modify: `src/components/ui/GlassCard.tsx`
- Create: `src/components/ui/Button.tsx`, `src/components/ui/Pill.tsx`, `src/components/ui/PageHeader.tsx`, `src/components/ui/Reveal.tsx`
- Modify: `src/components/landing/Reveal.tsx` (réexport)

**Interfaces:**
- Consumes: `surfaceStyle`, `SurfaceTone`, `SurfaceSolid` (Task 2).
- Produces:
  ```ts
  GlassCard(props: HTMLAttributes<HTMLDivElement> & { tone?: SurfaceTone; solid?: SurfaceSolid; shine?: boolean })
  Button(props: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "glass" | "ghost" | "action" | "danger"; size?: "sm" | "md" })
  buttonClass(variant, size): string ; buttonStyle(variant): CSSProperties   // pour les <Link> stylés en bouton
  Pill(props: { children: ReactNode; tone?: "primary" | "action" | "danger" | "neutral"; className?: string })
  PageHeader(props: { title: ReactNode; subtitle?: ReactNode; badge?: ReactNode; action?: ReactNode })
  Reveal(props: { children; className?; delay?; style? })   // depuis "@/components/ui/Reveal"
  ```

- [ ] **Step 1: GlassCard**

Remplacer le contenu de `src/components/ui/GlassCard.tsx` :

```tsx
import type { HTMLAttributes } from "react";
import { clsx } from "clsx";
import { surfaceStyle, type SurfaceSolid, type SurfaceTone } from "@/lib/ui/surfaces";

interface GlassCardProps extends HTMLAttributes<HTMLDivElement> {
  /** Verre teinté de la couleur du message. */
  tone?: SurfaceTone;
  /** Fond plein vif, texte blanc : pour ce qui demande une action. */
  solid?: SurfaceSolid;
  /** Reflet animé sur un fond plein. */
  shine?: boolean;
}

export function GlassCard({ className, style, tone, solid, shine, children, ...props }: GlassCardProps) {
  return (
    <div
      className={clsx("relative overflow-hidden rounded-lg p-6", className)}
      style={{ ...surfaceStyle({ tone, solid }), ...style }}
      {...props}
    >
      {solid && shine && <span aria-hidden="true" className="animate-shine pointer-events-none absolute inset-0" />}
      {solid && shine ? <div className="relative">{children}</div> : children}
    </div>
  );
}
```

Note : l'ancienne version utilisait la classe `border` + `backdrop-blur-glass` ; la bordure et le flou viennent désormais de `surfaceStyle`. `overflow-hidden` est nouveau : vérifier à l'étape 6 qu'aucune carte n'avait de menu déroulant qui débordait (chercher `absolute` dans les enfants de `GlassCard`) ; si oui, passer `className="overflow-visible"` à cette carte.

- [ ] **Step 2: Button**

`src/components/ui/Button.tsx` :

```tsx
import type { ButtonHTMLAttributes, CSSProperties } from "react";
import { clsx } from "clsx";

export type ButtonVariant = "primary" | "glass" | "ghost" | "action" | "danger";
export type ButtonSize = "sm" | "md";

const SIZES: Record<ButtonSize, string> = {
  sm: "px-3 py-2 text-xs",
  md: "px-5 py-3 text-sm",
};

export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md") {
  return clsx(
    "inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-transform duration-200",
    "hover:-translate-y-px active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0",
    variant === "ghost" ? "text-foreground hover:bg-black/5" : variant === "glass" ? "text-foreground" : "text-white",
    SIZES[size]
  );
}

export function buttonStyle(variant: ButtonVariant = "primary"): CSSProperties {
  switch (variant) {
    case "primary":
      return { background: "var(--primary-gradient)", boxShadow: "0 8px 24px rgba(4,120,87,0.28)" };
    case "action":
      return {
        background: "linear-gradient(135deg, var(--accent-action-from), var(--accent-action-to))",
        boxShadow: "0 8px 24px rgba(194,65,12,0.3)",
      };
    case "danger":
      return {
        background: "linear-gradient(135deg, var(--accent-danger-from), var(--accent-danger-to))",
        boxShadow: "0 8px 24px rgba(185,28,28,0.28)",
      };
    case "glass":
      return {
        background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.65)",
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
        border: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.85)",
        boxShadow: "0 4px 16px rgba(120,120,180,0.1)",
      };
    case "ghost":
      return {};
  }
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({ variant = "primary", size = "md", className, style, type = "button", ...props }: ButtonProps) {
  return (
    // eslint-disable-next-line react/button-has-type -- type fourni par la prop (défaut "button")
    <button type={type} className={clsx(buttonClass(variant, size), className)} style={{ ...buttonStyle(variant), ...style }} {...props} />
  );
}
```

Si ESLint ne connaît pas la règle `react/button-has-type`, supprimer la ligne de commentaire `eslint-disable` (sinon ESLint signale une règle inconnue).

- [ ] **Step 3: Pill et PageHeader**

`src/components/ui/Pill.tsx` :

```tsx
import type { ReactNode } from "react";
import { clsx } from "clsx";

const TONES = {
  primary: { background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.85)", border: "1px solid rgba(16,185,129,0.35)", color: "var(--color-primary-dark)" },
  action: { background: "rgba(255,237,213,0.9)", border: "1px solid rgba(234,88,12,0.35)", color: "#9A3412" },
  danger: { background: "rgba(254,226,226,0.9)", border: "1px solid rgba(220,38,38,0.35)", color: "#991B1B" },
  neutral: { background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.7)", border: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.9)", color: "var(--color-muted-foreground)" },
} as const;

export function Pill({ children, tone = "primary", className }: { children: ReactNode; tone?: keyof typeof TONES; className?: string }) {
  return (
    <span
      className={clsx("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium backdrop-blur-glass", className)}
      style={TONES[tone]}
    >
      {children}
    </span>
  );
}
```

`src/components/ui/PageHeader.tsx` :

```tsx
import type { ReactNode } from "react";
import { Reveal } from "@/components/ui/Reveal";

interface PageHeaderProps {
  /** Titre ; entourer un mot de <PageHeader.Highlight> pour le mettre en couleur. */
  title: ReactNode;
  subtitle?: ReactNode;
  /** Badge pilule au-dessus du titre (ex. <Pill>Décembre 2026</Pill>). */
  badge?: ReactNode;
  /** Bouton(s) d'action, à droite sur ordinateur, sous le titre sur mobile. */
  action?: ReactNode;
}

function Highlight({ children }: { children: ReactNode }) {
  return <span style={{ color: "var(--color-primary)" }}>{children}</span>;
}

export function PageHeader({ title, subtitle, badge, action }: PageHeaderProps) {
  return (
    <Reveal className="mb-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          {badge && <div className="mb-3">{badge}</div>}
          <h1 className="font-headings text-2xl font-semibold leading-tight text-foreground md:text-3xl">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
        </div>
        {action && <div className="flex flex-wrap items-center gap-2">{action}</div>}
      </header>
    </Reveal>
  );
}

PageHeader.Highlight = Highlight;
```

- [ ] **Step 4: Déplacer Reveal (avec respect de la réduction des animations)**

Créer `src/components/ui/Reveal.tsx` avec le contenu actuel de `src/components/landing/Reveal.tsx`, en modifiant l'état initial pour être visible d'emblée si l'utilisateur demande moins d'animations :

```tsx
  const [visible, setVisible] = useState(
    () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  );
```

et, dans `useEffect`, juste après `if (!node) return;` :

```tsx
    if (visible) return;
```

(la dépendance du `useEffect` reste `[]` ; ajouter `// eslint-disable-next-line react-hooks/exhaustive-deps` au-dessus du tableau de dépendances si ESLint le réclame).

Remplacer le contenu de `src/components/landing/Reveal.tsx` par :

```tsx
// Déplacé dans ui/ : réutilisé par l'accueil et par l'application.
export { Reveal } from "@/components/ui/Reveal";
```

- [ ] **Step 5: Vérifier**

Run: `npm run lint && npx tsc -b && npx vitest run`
Expected: aucune erreur, tous les tests passent.

- [ ] **Step 6: Vérifier les débordements de GlassCard**

Run: `grep -rln "GlassCard" src | xargs grep -ln "absolute"`
Pour chaque fichier listé, lire l'usage : si un élément `absolute` (menu, infobulle) doit sortir de la carte, ajouter `className="overflow-visible …"` sur ce `GlassCard`.

- [ ] **Step 7: Commit**

```bash
git add src/components/ui src/components/landing/Reveal.tsx
git commit -m "feat(ui): GlassCard teinté/plein, Button, Pill, PageHeader, Reveal partagé"
```

---

### Task 4: Fond animé de l'application

**Files:**
- Create: `src/components/layout/AppBackdrop.tsx`
- Modify: `src/components/layout/AppLayout.tsx`

**Interfaces:**
- Produces: `AppBackdrop()` sans props.

- [ ] **Step 1: Créer AppBackdrop**

```tsx
/**
 * Fond de l'application : le dégradé du thème (body) plus deux halos de
 * couleur qui dérivent lentement, comme sur l'accueil. Fixe, derrière tout.
 */
export function AppBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div
        className="animate-halo absolute rounded-full"
        style={{
          top: "-160px",
          left: "8%",
          width: "560px",
          height: "560px",
          background: "radial-gradient(circle, color-mix(in srgb, var(--color-primary) 22%, transparent) 0%, transparent 70%)",
        }}
      />
      <div
        className="animate-halo-slow absolute rounded-full"
        style={{
          bottom: "-140px",
          right: "4%",
          width: "480px",
          height: "480px",
          background: "radial-gradient(circle, color-mix(in srgb, var(--color-secondary) 18%, transparent) 0%, transparent 70%)",
        }}
      />
    </div>
  );
}
```

- [ ] **Step 2: L'insérer dans AppLayout**

Dans `AppLayout.tsx`, importer `AppBackdrop` et rendre `<AppBackdrop />` comme premier enfant du `<div className="flex min-h-screen">`, en ajoutant `relative isolate` à ce div (pour que `-z-10` reste au-dessus du `body`) :

```tsx
    <div className="relative isolate flex min-h-screen">
      <AppBackdrop />
```

- [ ] **Step 3: Vérifier**

Run: `npx tsc -b && npm run build`
Expected: OK.

- [ ] **Step 4: Commit**

```bash
git add src/components/layout/AppBackdrop.tsx src/components/layout/AppLayout.tsx
git commit -m "feat(layout): fond animé à halos dans l'application"
```

---

### Task 5: Configuration de navigation (testée) + barre latérale restylée

**Files:**
- Create: `src/components/layout/navConfig.ts`
- Test: `src/components/layout/navConfig.test.ts`
- Modify: `src/components/layout/Sidebar.tsx`
- Modify: `src/components/ui/Icon.tsx` (ajout `layout-grid`)

**Interfaces:**
- Produces:
  ```ts
  export interface NavItem { to: string; label: string; icon: string; end?: boolean; highlight?: "action" }
  export const NAV_ITEMS: NavItem[];                 // ordre de la barre latérale
  export const MOBILE_TABS: { left: NavItem[]; right: NavItem[] };  // autour du « + »
  export function moreSheetItems(): NavItem[];        // NAV_ITEMS hors onglets mobiles
  export function upgradeLink(opts: { betaActive: boolean; plan: Plan | undefined }): { to: string; label: string; icon: string; tone: "beta" | "upgrade" } | null;
  ```

- [ ] **Step 1: Écrire les tests**

```ts
import { describe, expect, it } from "vitest";
import { MOBILE_TABS, NAV_ITEMS, moreSheetItems, upgradeLink } from "@/components/layout/navConfig";

describe("navConfig", () => {
  it("le Tracker est mis en avant", () => {
    expect(NAV_ITEMS.find((i) => i.to === "/app/tracker")?.highlight).toBe("action");
  });

  it("onglets mobiles : Accueil, Tracker | Objectifs", () => {
    expect(MOBILE_TABS.left.map((i) => i.to)).toEqual(["/app", "/app/tracker"]);
    expect(MOBILE_TABS.right.map((i) => i.to)).toEqual(["/app/objectifs"]);
  });

  it("le panneau Plus contient tout le reste, sans doublon", () => {
    const tabs = [...MOBILE_TABS.left, ...MOBILE_TABS.right].map((i) => i.to);
    const more = moreSheetItems().map((i) => i.to);
    expect(more).toEqual(NAV_ITEMS.map((i) => i.to).filter((to) => !tabs.includes(to)));
    expect(more).toContain("/app/parametres");
  });

  it("phase de test : « Donner mon avis » remplace « Mettre à niveau »", () => {
    expect(upgradeLink({ betaActive: true, plan: "free" })?.to).toBe("/app/avis");
    expect(upgradeLink({ betaActive: false, plan: "free" })?.to).toBe("/app/mise-a-niveau");
    expect(upgradeLink({ betaActive: false, plan: "pro" })).toBeNull();
    expect(upgradeLink({ betaActive: false, plan: undefined })).toBeNull();
  });
});
```

- [ ] **Step 2: Lancer (échec attendu)**

Run: `npx vitest run src/components/layout/navConfig.test.ts`
Expected: FAIL, import introuvable.

- [ ] **Step 3: Implémenter navConfig.ts**

```ts
import type { Plan } from "@/types/budget";

export interface NavItem {
  to: string;
  label: string;
  icon: string;
  end?: boolean;
  /** Fond plein orange : ce qui demande une action quotidienne. */
  highlight?: "action";
}

export const NAV_ITEMS: NavItem[] = [
  { to: "/app", label: "Accueil", icon: "layout-dashboard", end: true },
  { to: "/app/revenus", label: "Revenus", icon: "trending-up" },
  { to: "/app/depenses", label: "Dépenses", icon: "credit-card" },
  { to: "/app/tracker", label: "Tracker", icon: "zap", highlight: "action" },
  { to: "/app/finances", label: "Finances", icon: "piggy-bank" },
  { to: "/app/objectifs", label: "Objectifs", icon: "target" },
  { to: "/app/rapports", label: "Rapports", icon: "bar-chart-2" },
  { to: "/app/conseiller-ia", label: "Iwadu", icon: "bot" },
  { to: "/app/parametres", label: "Paramètres", icon: "settings" },
];

const byPath = (to: string) => NAV_ITEMS.find((i) => i.to === to)!;

/** Barre mobile : deux onglets, le « + », un onglet, puis « Plus ». */
export const MOBILE_TABS = {
  left: [byPath("/app"), byPath("/app/tracker")],
  right: [byPath("/app/objectifs")],
};

export function moreSheetItems(): NavItem[] {
  const tabs = new Set([...MOBILE_TABS.left, ...MOBILE_TABS.right].map((i) => i.to));
  return NAV_ITEMS.filter((i) => !tabs.has(i.to));
}

export function upgradeLink({ betaActive, plan }: { betaActive: boolean; plan: Plan | undefined }) {
  if (betaActive) return { to: "/app/avis", label: "Donner mon avis", icon: "message-circle", tone: "beta" as const };
  if (plan && plan !== "pro") return { to: "/app/mise-a-niveau", label: "Mettre à niveau", icon: "rocket", tone: "upgrade" as const };
  return null;
}
```

Le libellé « Dashboard » devient « Accueil » (cohérent avec la barre mobile).

- [ ] **Step 4: Lancer les tests**

Run: `npx vitest run src/components/layout/navConfig.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Ajouter l'icône layout-grid**

Dans `src/components/ui/Icon.tsx`, ajouter `LayoutGrid,` à l'import `lucide-react` et `"layout-grid": LayoutGrid,` dans l'objet `icons`.

- [ ] **Step 6: Restyler la barre latérale**

Dans `Sidebar.tsx` :
1. Supprimer la constante locale `navItems` et importer `NAV_ITEMS`, `upgradeLink` depuis `@/components/layout/navConfig`.
2. Supprimer entièrement le bloc « Mobile drawer » et les props `mobileOpen`/`onCloseMobile` (et `useEscapeKey`), ainsi que la prop `onNavigate` de `SidebarContent`. `Sidebar` devient `export function Sidebar()`.
3. Remplacer la boucle de liens par :

```tsx
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              clsx(
                "relative flex items-center gap-3 overflow-hidden rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                item.highlight === "action"
                  ? "font-semibold text-white"
                  : isActive
                    ? "font-semibold"
                    : "text-foreground opacity-70 hover:opacity-100"
              )
            }
            style={({ isActive }) =>
              item.highlight === "action"
                ? {
                    background: "linear-gradient(135deg, var(--accent-action-from), var(--accent-action-to))",
                    boxShadow: isActive ? "0 0 0 2px rgba(255,255,255,0.9), 0 8px 22px rgba(194,65,12,0.35)" : "0 8px 22px rgba(194,65,12,0.3)",
                  }
                : isActive
                  ? {
                      background: "color-mix(in srgb, var(--color-primary) 14%, transparent)",
                      border: "1px solid color-mix(in srgb, var(--color-primary) 28%, transparent)",
                      color: "var(--color-primary-dark)",
                    }
                  : { border: "1px solid transparent" }
            }
          >
            {item.highlight === "action" && <span aria-hidden="true" className="animate-shine pointer-events-none absolute inset-0" />}
            <Icon i={item.icon} size={17} className="relative" />
            <span className="relative flex-1">{item.label}</span>
            {lockedOn.includes(item.to) && <Icon i="lock" size={13} className="relative flex-shrink-0 opacity-60" />}
          </NavLink>
        ))}
```

(importer `clsx` depuis `"clsx"` ; supprimer `showProBadgeOn`, toujours vide.)

4. Remplacer le bloc `betaActive ? … : plan && …` par :

```tsx
      {upgrade && (
        <NavLink
          to={upgrade.to}
          className="relative mt-2 flex items-center justify-center gap-2 overflow-hidden rounded-xl px-3 py-2.5 text-sm font-semibold text-white transition-transform duration-200 hover:scale-[1.03] active:scale-95"
          style={
            upgrade.tone === "beta"
              ? { background: "linear-gradient(135deg, var(--accent-action-from), var(--accent-action-to))", boxShadow: "0 8px 24px rgba(194,65,12,0.3)" }
              : { background: "linear-gradient(135deg, #7C3AED, #4F46E5)", boxShadow: "0 8px 24px rgba(124,58,237,0.3)" }
          }
        >
          <span aria-hidden="true" className="animate-shine pointer-events-none absolute inset-0" />
          <Icon i={upgrade.icon} size={16} className="relative" />
          <span className="relative">{upgrade.label}</span>
        </NavLink>
      )}
```

avec, dans `SidebarContent`, les props `plan`/`betaActive` remplacées par `upgrade: ReturnType<typeof upgradeLink>`, et dans `Sidebar` : `const upgrade = upgradeLink({ betaActive, plan: profile?.plan });`.

5. Fond de la barre latérale ordinateur : remplacer l'objet `style` de l'`<aside>` par
```tsx
        style={{
          width: "240px",
          minWidth: "240px",
          background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.55)",
          backdropFilter: "blur(32px)",
          WebkitBackdropFilter: "blur(32px)",
          borderRight: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.8)",
        }}
```
et ajouter `sticky top-0 h-screen` à sa `className` (la barre reste visible au défilement).

- [ ] **Step 7: Vérifier**

Run: `npm run lint && npx tsc -b && npx vitest run`
Expected: OK. (`AppLayout` et `Header` passent encore des props au Sidebar/Header : corrigé à la Task 6 ; si `tsc` échoue uniquement sur `mobileOpen`/`onCloseMobile` dans `AppLayout.tsx`, retirer ces props de l'appel `<Sidebar … />` dès maintenant.)

- [ ] **Step 8: Commit**

```bash
git add src/components/layout src/components/ui/Icon.tsx
git commit -m "feat(nav): configuration unique, barre latérale en verre, Tracker en orange"
```

---

### Task 6: Barre de navigation mobile, panneau « Plus » et ajout global

**Files:**
- Create: `src/components/layout/BottomTabBar.tsx`, `src/components/layout/MoreSheet.tsx`
- Modify: `src/components/layout/AppLayout.tsx`, `src/components/layout/Header.tsx`

**Interfaces:**
- Consumes: `MOBILE_TABS`, `moreSheetItems`, `upgradeLink` (Task 5) ; `AddTransactionModal({ onClose, onCreated })` (`src/components/dashboard/AddTransactionModal.tsx`) ; `useAuth().signOut` ; `useBetaTest()` ; `useProfile()` ; `useEscapeKey(fn)`.
- Produces: `BottomTabBar({ onAdd, onMore }: { onAdd: () => void; onMore: () => void })`, `MoreSheet({ open, onClose }: { open: boolean; onClose: () => void })`.

- [ ] **Step 1: BottomTabBar**

```tsx
import { NavLink } from "react-router-dom";
import { clsx } from "clsx";
import { Icon } from "@/components/ui/Icon";
import { MOBILE_TABS, type NavItem } from "@/components/layout/navConfig";

function Tab({ item }: { item: NavItem }) {
  const action = item.highlight === "action";
  return (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        clsx(
          "relative flex min-w-[56px] flex-col items-center justify-center gap-0.5 overflow-hidden rounded-xl px-2 py-1.5 text-[11px] font-medium",
          action ? "font-semibold text-white" : isActive ? "font-semibold" : "text-muted-foreground"
        )
      }
      style={({ isActive }) =>
        action
          ? {
              background: "linear-gradient(135deg, var(--accent-action-from), var(--accent-action-to))",
              boxShadow: isActive ? "0 0 0 2px rgba(255,255,255,0.9)" : undefined,
            }
          : isActive
            ? { color: "var(--color-primary-dark)" }
            : undefined
      }
    >
      {action && <span aria-hidden="true" className="animate-shine pointer-events-none absolute inset-0" />}
      <Icon i={item.icon} size={20} className="relative" />
      <span className="relative">{item.label}</span>
    </NavLink>
  );
}

/** Navigation mobile (< md) : barre flottante en verre, à portée de pouce. */
export function BottomTabBar({ onAdd, onMore }: { onAdd: () => void; onMore: () => void }) {
  return (
    <nav
      aria-label="Navigation principale"
      className="fixed inset-x-2 z-40 flex items-center justify-around rounded-2xl px-1 py-1.5 md:hidden"
      style={{
        bottom: "calc(8px + env(safe-area-inset-bottom))",
        background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.8)",
        backdropFilter: "blur(24px)",
        WebkitBackdropFilter: "blur(24px)",
        border: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.9)",
        boxShadow: "0 10px 30px rgba(60,60,100,0.18)",
      }}
    >
      {MOBILE_TABS.left.map((item) => (
        <Tab key={item.to} item={item} />
      ))}
      <button
        type="button"
        onClick={onAdd}
        aria-label="Ajouter une opération"
        className="-mt-7 flex h-14 w-14 items-center justify-center rounded-full text-white transition-transform active:scale-95"
        style={{
          background: "var(--primary-gradient)",
          border: "3px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),1)",
          boxShadow: "0 10px 24px rgba(4,120,87,0.4)",
        }}
      >
        <Icon i="plus" size={26} />
      </button>
      {MOBILE_TABS.right.map((item) => (
        <Tab key={item.to} item={item} />
      ))}
      <button
        type="button"
        onClick={onMore}
        className="flex min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 text-[11px] font-medium text-muted-foreground"
      >
        <Icon i="layout-grid" size={20} />
        <span>Plus</span>
      </button>
    </nav>
  );
}
```

- [ ] **Step 2: MoreSheet**

```tsx
import { NavLink } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { moreSheetItems, upgradeLink } from "@/components/layout/navConfig";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { useBetaTest } from "@/hooks/useBetaTest";
import { useEscapeKey } from "@/hooks/useEscapeKey";

/** Panneau du bas « Plus » : les pages qui ne tiennent pas dans la barre mobile. */
export function MoreSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { signOut } = useAuth();
  const { data: profile } = useProfile();
  const { data: beta } = useBetaTest();
  useEscapeKey(onClose);
  if (!open) return null;
  const upgrade = upgradeLink({ betaActive: !!beta?.active, plan: profile?.plan });

  return (
    <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Plus de pages">
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- fond de fermeture au clic, équivalent clavier via Échap (useEscapeKey) */}
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div
        className="absolute inset-x-0 bottom-0 rounded-t-3xl px-4 pt-3"
        style={{
          paddingBottom: "calc(16px + env(safe-area-inset-bottom))",
          background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.96)",
          backdropFilter: "blur(32px)",
          WebkitBackdropFilter: "blur(32px)",
          boxShadow: "0 -12px 40px rgba(0,0,0,0.18)",
        }}
      >
        <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-black/15" />
        <div className="grid grid-cols-3 gap-2">
          {moreSheetItems().map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onClose}
              className="flex flex-col items-center gap-1.5 rounded-2xl px-2 py-3 text-xs font-medium text-foreground"
              style={({ isActive }) => ({
                background: isActive
                  ? "color-mix(in srgb, var(--color-primary) 14%, transparent)"
                  : "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.7)",
                border: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.9)",
              })}
            >
              <Icon i={item.icon} size={22} style={{ color: "var(--color-primary)" }} />
              {item.label}
            </NavLink>
          ))}
        </div>
        {upgrade && (
          <NavLink
            to={upgrade.to}
            onClick={onClose}
            className="relative mt-3 flex items-center justify-center gap-2 overflow-hidden rounded-xl px-3 py-3 text-sm font-semibold text-white"
            style={
              upgrade.tone === "beta"
                ? { background: "linear-gradient(135deg, var(--accent-action-from), var(--accent-action-to))" }
                : { background: "linear-gradient(135deg, #7C3AED, #4F46E5)" }
            }
          >
            <span aria-hidden="true" className="animate-shine pointer-events-none absolute inset-0" />
            <Icon i={upgrade.icon} size={16} className="relative" />
            <span className="relative">{upgrade.label}</span>
          </NavLink>
        )}
        <button
          type="button"
          onClick={() => signOut()}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-semibold"
          style={{ color: "#B91C1C", background: "rgba(220,38,38,0.08)" }}
        >
          <Icon i="log-out" size={16} />
          Se déconnecter
        </button>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: AppLayout**

Remplacer `AppLayout.tsx` par :

```tsx
import { useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Sidebar } from "@/components/layout/Sidebar";
import { Header } from "@/components/layout/Header";
import { BetaBanner } from "@/components/layout/BetaBanner";
import { AppBackdrop } from "@/components/layout/AppBackdrop";
import { BottomTabBar } from "@/components/layout/BottomTabBar";
import { MoreSheet } from "@/components/layout/MoreSheet";
import { AddTransactionModal } from "@/components/dashboard/AddTransactionModal";
import { useAuth } from "@/hooks/useAuth";
import { useProfile } from "@/hooks/useProfile";
import { useClaimPendingReferral } from "@/hooks/useGrowth";

// Données recalculées après un ajout depuis le bouton « + » mobile.
const AFTER_ADD_KEYS = ["incomes", "expenses", "financial-summary", "monthly-trend", "overdue-expenses", "onboarding-counts"];

export function AppLayout() {
  const { user, loading } = useAuth();
  const { data: profile, isLoading: profileLoading } = useProfile();
  const queryClient = useQueryClient();
  const location = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  // Lien de parrainage mémorisé à l'inscription : transmis une fois connecté.
  useClaimPendingReferral();

  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  // Un compte administrateur n'a pas d'espace utilisateur : il est toujours
  // envoyé vers /admin (après connexion, via un lien direct, etc.).
  if (profileLoading) return null;
  if (profile?.isAdmin) return <Navigate to="/admin" replace />;

  return (
    <div className="relative isolate flex min-h-screen">
      <AppBackdrop />
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header />
        <BetaBanner />
        <main
          key={location.pathname}
          className="flex-1 overflow-x-hidden p-4 pb-[calc(96px+env(safe-area-inset-bottom))] md:p-8"
        >
          <Outlet />
        </main>
      </div>
      <BottomTabBar onAdd={() => setAddOpen(true)} onMore={() => setMoreOpen(true)} />
      <MoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} />
      {addOpen && (
        <AddTransactionModal
          onClose={() => setAddOpen(false)}
          onCreated={() =>
            queryClient.invalidateQueries({ predicate: (q) => AFTER_ADD_KEYS.includes(String(q.queryKey[0])) })
          }
        />
      )}
    </div>
  );
}
```

Note : `md:p-8` remet le `padding-bottom` à 32 px sur ordinateur (pas de barre). Le `key={location.pathname}` relance les animations `Reveal` à chaque changement de page.

- [ ] **Step 4: Header sans menu ☰**

Dans `Header.tsx` : supprimer la prop `onOpenMenu` (interface et destructuration) et le bouton « Ouvrir le menu » (bloc `{/* Mobile menu toggle */}`). Sur mobile, masquer le bouton de déconnexion du header (il est dans le panneau « Plus ») : ajouter `hidden md:flex` à sa `className` en retirant `flex`. Vérifier `AdminLayout.tsx` : s'il passe `onOpenMenu` au `Header`, voir Step 5.

- [ ] **Step 5: Espace admin**

Run: `grep -n "onOpenMenu\|mobileOpen" src/components/layout/AdminLayout.tsx src/components/layout/AdminSidebar.tsx`
Si `AdminLayout` passe `onOpenMenu` au `Header`, garder dans `Header` une prop optionnelle `onOpenMenu?: () => void` et n'afficher le bouton ☰ que si elle est fournie (`{onOpenMenu && (<button …>)}`), au lieu de le supprimer. L'espace admin n'est pas modifié dans ce lot.

- [ ] **Step 6: Vérifier**

Run: `npm run lint && npx tsc -b && npx vitest run && npm run build`
Expected: tout passe.

- [ ] **Step 7: Commit**

```bash
git add src/components/layout
git commit -m "feat(nav): barre mobile avec « + » central, panneau Plus, ajout global"
```

---

### Task 7: Vérification visuelle, contraste et livraison

**Files:**
- Aucune création ; corrections éventuelles dans les fichiers des tâches 1-6.

- [ ] **Step 1: Lancer le serveur de dev**

Run (en arrière-plan) : `npx vite --port 5199 --strictPort`

- [ ] **Step 2: Captures Playwright avec Supabase simulé**

Avec `browser_run_code_unsafe`, intercepter `/supabase\.co\//` (profil fictif, listes vides, `content-range: 0-0/2`), poser une session factice dans `localStorage` (clé `sb-undjmorjdxzmenjgxccu-auth-token`), puis capturer dans `.playwright-mcp/` :
- 390×844 : `/app`, `/app/tracker`, barre du bas, panneau « Plus » ouvert, fenêtre d'ajout ouverte via « + » ;
- 1366×860 : `/app`, `/app/depenses` ;
- thème `vert-nuit` (`document.documentElement.dataset.theme = "vert-nuit"`) : `/app` en 390 et 1366.

Vérifier sur chaque capture : texte lisible sur les fonds pleins, la barre ne masque pas le contenu en bas de page, l'onglet actif est identifiable, aucun débordement horizontal.

- [ ] **Step 3: Corriger ce qui ne va pas, puis supprimer les captures**

Run: `rm -rf .playwright-mcp` ; arrêter le serveur (netstat + taskkill sur le port 5199).

- [ ] **Step 4: Vérifications finales**

Run: `npm run lint && npx tsc -b && npx vitest run && npm run build`
Expected: tout passe.

- [ ] **Step 5: Pousser et ouvrir la PR**

```bash
git push -u cashbsg feat/refonte-ui
gh pr create --repo StephBouss/CashBSG --base master --head feat/refonte-ui \
  --title "Refonte UI lot 1 : socle verre émeraude et navigation mobile"
```

Corps de PR : résumé des tâches, captures décrites, vérifications ; terminer par
`🤖 Generated with [Claude Code](https://claude.com/claude-code)`. Ne pas fusionner sans l'accord de Steph.
