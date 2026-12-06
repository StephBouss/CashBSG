import { useEffect, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import logoFull from "@/assets/logo-full.svg";

interface LegalLayoutProps {
  title: string;
  updatedAt: string;
  children: ReactNode;
}

export function LegalLayout({ title, updatedAt, children }: LegalLayoutProps) {
  const { hash } = useLocation();
  // Page chargée à la demande : le navigateur a déjà tenté l'ancre (#garantie,
  // #parrainage) avant le rendu des sections. On fait défiler une fois affichées,
  // après le chargement des polices (qui change la hauteur du texte au-dessus).
  useEffect(() => {
    if (!hash) return;
    let cancelled = false;
    const scroll = () => {
      if (!cancelled) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView();
    };
    scroll();
    void document.fonts?.ready.then(scroll);
    return () => {
      cancelled = true;
    };
  }, [hash]);

  return (
    <div className="min-h-screen" style={{ background: "var(--page-gradient, #F5F6FA)" }}>
      <div className="max-w-3xl mx-auto px-6 py-12">
        <Link to="/" className="inline-flex items-center gap-2 mb-8">
          <img src={logoFull} alt="Iwadu Cash" className="h-10" />
        </Link>

        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium mb-6"
          style={{ color: "var(--color-primary)" }}
        >
          <Icon i="chevron-right" size={14} style={{ transform: "rotate(180deg)" }} />
          Retour à l&apos;accueil
        </Link>

        <div
          className="rounded-2xl p-8 md:p-10"
          style={{
            background: "rgba(255,255,255,0.75)",
            backdropFilter: "blur(32px)",
            border: "1px solid rgba(255,255,255,0.85)",
            boxShadow: "0 8px 32px rgba(120,120,180,0.09)",
          }}
        >
          <h1 className="text-2xl font-headings font-semibold text-foreground mb-1">{title}</h1>
          <p className="text-xs text-muted-foreground mb-8">Dernière mise à jour : {updatedAt}</p>

          <div className="flex flex-col gap-6 text-sm leading-relaxed text-foreground" style={{ opacity: 0.85 }}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

export function LegalSection({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24">
      <h2 className="text-base font-headings font-semibold text-foreground mb-2">{title}</h2>
      <div className="flex flex-col gap-2">{children}</div>
    </section>
  );
}
