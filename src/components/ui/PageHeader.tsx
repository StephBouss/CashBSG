import type { ReactNode } from "react";
import { Reveal } from "@/components/ui/Reveal";

interface PageHeaderProps {
  /** Titre ; entourer un mot de <PageHeader.Highlight> pour le mettre en couleur. */
  title: ReactNode;
  subtitle?: ReactNode;
  /** Badge pilule au-dessus du titre (ex. <Pill>Décembre 2026</Pill>). */
  badge?: ReactNode;
  /** Bouton(s) d'action : à droite sur ordinateur, sous le titre sur mobile. */
  action?: ReactNode;
}

function Highlight({ children }: { children: ReactNode }) {
  return <span style={{ color: "var(--color-primary)" }}>{children}</span>;
}

/** En-tête de page dans l'esprit du héros de l'accueil. */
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
