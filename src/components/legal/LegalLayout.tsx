import {
  Children,
  cloneElement,
  isValidElement,
  useEffect,
  useState,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { LEGAL_CONTACT_EMAIL, type LegalProcessor } from "@/lib/legal";
import logoFull from "@/assets/logo-full.svg";

type IconName = ComponentProps<typeof Icon>["i"];

export interface LegalHighlight {
  icon: IconName;
  title: string;
  text: string;
}

interface LegalLayoutProps {
  title: string;
  updatedAt: string;
  /** Icône du bandeau d'en-tête. */
  icon?: IconName;
  /** Phrase d'accroche sous le titre. */
  intro?: ReactNode;
  /** Points clés affichés en cartes avant le texte. */
  highlights?: LegalHighlight[];
  children: ReactNode;
}

const DOCUMENTS = [
  { to: "/mentions-legales", label: "Mentions légales", icon: "info" },
  { to: "/confidentialite", label: "Confidentialité", icon: "shield" },
  { to: "/cgu", label: "CGU", icon: "file-text" },
] as const satisfies readonly { to: string; label: string; icon: IconName }[];

const glassCard = {
  background: "var(--color-card-bg, rgba(255,255,255,0.72))",
  backdropFilter: "blur(28px)",
  WebkitBackdropFilter: "blur(28px)",
  border: "1px solid var(--color-glass-border, rgba(255,255,255,0.85))",
  boxShadow: "0 10px 36px var(--color-glass-shadow, rgba(120,120,180,0.10))",
} as const;

/** Sépare « 3. Offres et tarifs » en numéro et libellé. */
function splitTitle(title: string): { num: string | null; label: string } {
  const m = /^(\d+)\.\s*(.*)$/.exec(title);
  return m ? { num: m[1], label: m[2] } : { num: null, label: title };
}

function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function sectionId(title: string, id?: string): string {
  return id ?? slugify(splitTitle(title).label);
}

type SectionElement = ReactElement<ComponentProps<typeof LegalSection>>;

function isSection(node: ReactNode): node is SectionElement {
  return isValidElement(node) && node.type === LegalSection;
}

export function LegalLayout({ title, updatedAt, icon = "file-text", intro, highlights, children }: LegalLayoutProps) {
  const { hash } = useLocation();

  // Sommaire construit à partir des <LegalSection> passées en enfants.
  let index = 0;
  const toc: { id: string; num: string; label: string }[] = [];
  const content = Children.map(children, (child) => {
    if (!isSection(child)) return child;
    index += 1;
    const { num, label } = splitTitle(child.props.title);
    const entry = { id: sectionId(child.props.title, child.props.id), num: num ?? String(index), label };
    toc.push(entry);
    return cloneElement(child, { num: entry.num });
  });
  const tocKey = toc.map((t) => t.id).join("|");

  const [active, setActive] = useState<string | null>(null);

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

  // Section en cours de lecture, surlignée dans le sommaire.
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const ids = tocKey ? tocKey.split("|") : [];
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: "-90px 0px -60% 0px" },
    );
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [tocKey]);

  const tocLinks = (onNavigate?: () => void) => (
    <ol className="flex flex-col gap-0.5">
      {toc.map((t) => {
        const isActive = active === t.id;
        return (
          <li key={t.id}>
            <a
              href={`#${t.id}`}
              onClick={onNavigate}
              className="flex items-start gap-2.5 rounded-xl px-3 py-2 text-[13px] leading-snug transition-colors"
              style={{
                background: isActive ? "rgba(15,95,81,0.10)" : "transparent",
                color: isActive ? "var(--color-primary)" : "var(--color-muted-foreground)",
                fontWeight: isActive ? 600 : 500,
              }}
            >
              <span className="tabular-nums shrink-0 w-5 text-right opacity-70">{t.num}</span>
              <span>{t.label}</span>
            </a>
          </li>
        );
      })}
    </ol>
  );

  return (
    <div className="min-h-screen relative overflow-x-clip" style={{ background: "var(--page-gradient, #F5F6FA)" }}>
      {/* Halos décoratifs */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="absolute -top-32 -right-24 h-96 w-96 rounded-full opacity-40 blur-3xl"
          style={{ background: "radial-gradient(circle, rgba(52,211,153,0.55), transparent 70%)" }}
        />
        <div
          className="absolute top-[38rem] -left-32 h-96 w-96 rounded-full opacity-30 blur-3xl"
          style={{ background: "radial-gradient(circle, rgba(245,158,11,0.45), transparent 70%)" }}
        />
      </div>

      {/* Barre du haut */}
      <header className="sticky top-0 z-30" style={{ ...glassCard, borderWidth: "0 0 1px 0", boxShadow: "none" }}>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link to="/" className="inline-flex items-center shrink-0">
            <img src={logoFull} alt="Iwadu Cash" className="h-8 sm:h-9" />
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs sm:text-sm font-semibold transition-transform hover:-translate-y-0.5"
            style={{ color: "var(--color-primary)", background: "rgba(15,95,81,0.08)" }}
          >
            <Icon i="chevron-right" size={14} style={{ transform: "rotate(180deg)" }} />
            Retour à l&apos;accueil
          </Link>
        </div>
      </header>

      <main className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-16">
        {/* Bandeau */}
        <section
          className="relative overflow-hidden rounded-3xl px-6 py-9 sm:px-10 sm:py-12 text-white"
          style={{
            background: "linear-gradient(135deg, #0A4A3F 0%, #0F5F51 55%, #13806B 100%)",
            boxShadow: "0 24px 60px rgba(10,74,63,0.28)",
          }}
        >
          <div aria-hidden className="absolute -right-16 -top-20 h-64 w-64 rounded-full" style={{ background: "rgba(255,255,255,0.07)" }} />
          <div aria-hidden className="absolute right-24 -bottom-24 h-56 w-56 rounded-full" style={{ background: "rgba(245,158,11,0.18)", filter: "blur(8px)" }} />
          <div aria-hidden className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: "radial-gradient(#fff 1px, transparent 1px)", backgroundSize: "18px 18px" }} />

          <div className="relative flex flex-col gap-4 max-w-2xl">
            <span
              className="inline-flex w-fit items-center gap-2 rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em]"
              style={{ background: "rgba(255,255,255,0.14)", border: "1px solid rgba(255,255,255,0.22)" }}
            >
              <Icon i={icon} size={13} />
              Informations légales
            </span>
            <h1 className="font-headings font-bold text-3xl sm:text-4xl md:text-5xl leading-[1.08] tracking-tight">{title}</h1>
            {intro && <p className="text-sm sm:text-base leading-relaxed text-white/80">{intro}</p>}
            <p className="inline-flex items-center gap-2 text-xs text-white/70">
              <Icon i="calendar" size={13} />
              Dernière mise à jour : {updatedAt}
            </p>
          </div>
        </section>

        {/* Onglets entre documents */}
        <nav aria-label="Documents légaux" className="mt-5">
          <div className="grid grid-cols-3 sm:inline-grid sm:grid-flow-col sm:auto-cols-max gap-1 rounded-2xl p-1" style={glassCard}>
            {DOCUMENTS.map((d) => (
              <NavLink
                key={d.to}
                to={d.to}
                className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl px-2 sm:px-4 py-2.5 text-xs sm:text-sm font-semibold transition-colors"
                style={({ isActive }) =>
                  isActive
                    ? { background: "#0F5F51", color: "#fff", boxShadow: "0 6px 18px rgba(15,95,81,0.30)" }
                    : { color: "var(--color-muted-foreground)" }
                }
              >
                <Icon i={d.icon} size={15} className="hidden sm:block" />
                {d.label}
              </NavLink>
            ))}
          </div>
        </nav>

        {/* Points clés */}
        {highlights && highlights.length > 0 && (
          <ul className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-3">
            {highlights.map((h) => (
              <li key={h.title} className="rounded-2xl p-4 flex flex-col gap-2.5" style={glassCard}>
                <span
                  className="inline-flex h-10 w-10 items-center justify-center rounded-xl"
                  style={{ background: "linear-gradient(135deg, rgba(15,95,81,0.14), rgba(52,211,153,0.18))", color: "var(--color-primary)" }}
                >
                  <Icon i={h.icon} size={19} />
                </span>
                <p className="font-headings font-semibold text-sm text-foreground leading-tight">{h.title}</p>
                <p className="text-xs leading-relaxed text-muted-foreground">{h.text}</p>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-6 grid gap-6 lg:grid-cols-[250px_minmax(0,1fr)] lg:items-start">
          {/* Sommaire : repliable sur mobile, fixe sur grand écran */}
          {toc.length > 1 && (
            <>
              <details className="lg:hidden rounded-2xl group" style={glassCard}>
                <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-semibold text-foreground">
                  <span className="inline-flex items-center gap-2">
                    <Icon i="book-open" size={16} style={{ color: "var(--color-primary)" }} />
                    Sommaire · {toc.length} sections
                  </span>
                  <Icon i="chevron-down" size={16} className="transition-transform group-open:rotate-180" />
                </summary>
                <div className="px-2 pb-3">{tocLinks()}</div>
              </details>

              <aside className="hidden lg:block sticky top-24 rounded-2xl p-3" style={glassCard}>
                <p className="px-3 pt-2 pb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Sommaire
                </p>
                {tocLinks()}
              </aside>
            </>
          )}

          <div className={`flex flex-col gap-4 ${toc.length > 1 ? "" : "lg:col-span-2"}`}>
            {content}

            {/* Contact */}
            <section
              className="rounded-2xl p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center gap-4 justify-between"
              style={{ ...glassCard, background: "linear-gradient(135deg, rgba(15,95,81,0.10), rgba(245,158,11,0.10))" }}
            >
              <div className="flex items-start gap-3">
                <span
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white"
                  style={{ background: "#0F5F51" }}
                >
                  <Icon i="mail" size={20} />
                </span>
                <div>
                  <p className="font-headings font-semibold text-foreground">Une question sur ce document ?</p>
                  <p className="text-sm text-muted-foreground">Écrivez-nous, nous répondons dans un délai d&apos;un mois au plus.</p>
                </div>
              </div>
              <a
                href={`mailto:${LEGAL_CONTACT_EMAIL}`}
                className="inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-white transition-transform hover:-translate-y-0.5"
                style={{ background: "#0F5F51", boxShadow: "0 8px 22px rgba(15,95,81,0.28)" }}
              >
                <Icon i="send" size={15} />
                Nous contacter
              </a>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}

export function LegalSection({
  title,
  id,
  num,
  children,
}: {
  title: string;
  id?: string;
  /** Renseigné par LegalLayout. */
  num?: string;
  children: ReactNode;
}) {
  const { label } = splitTitle(title);
  return (
    <section id={sectionId(title, id)} className="scroll-mt-24 rounded-2xl p-5 sm:p-7" style={glassCard}>
      <h2 className="flex items-center gap-3 font-headings font-semibold text-lg text-foreground mb-3">
        {num && (
          <span
            className="inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-sm font-bold tabular-nums text-white"
            style={{ background: "linear-gradient(135deg, #0F5F51, #13806B)" }}
          >
            {num}
          </span>
        )}
        {label}
      </h2>
      <div className="flex flex-col gap-2.5 text-sm leading-relaxed text-foreground/85 [&_a]:font-medium [&_a]:text-[color:var(--color-primary)] [&_li::marker]:text-[color:var(--color-primary)]">
        {children}
      </div>
    </section>
  );
}

/** Fiche d'un prestataire technique (sous-traitant). */
export function LegalProcessorCard({ processor: p, children }: { processor: LegalProcessor; children?: ReactNode }) {
  return (
    <article
      className="rounded-2xl p-4 sm:p-5 flex flex-col gap-3"
      style={{ background: "rgba(15,95,81,0.05)", border: "1px solid rgba(15,95,81,0.12)" }}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-headings font-bold text-white"
          style={{ background: "linear-gradient(135deg, #0F5F51, #13806B)" }}
        >
          {p.brand.charAt(0)}
        </span>
        <div className="min-w-0">
          <p className="font-headings font-semibold text-foreground leading-tight">{p.brand}</p>
          <p className="text-xs text-muted-foreground">{p.entity}</p>
        </div>
      </div>
      <p className="text-sm font-medium text-foreground">{p.role}</p>
      {p.when && <p className="text-xs text-muted-foreground -mt-2">{p.when}</p>}
      <dl className="flex flex-col gap-1.5 text-xs text-muted-foreground">
        <div className="flex gap-2">
          <dt className="shrink-0 pt-0.5" title="Siège">
            <Icon i="map-pin" size={13} />
          </dt>
          <dd>{p.address}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="shrink-0 pt-0.5" title="Lieu de traitement des données">
            <Icon i="globe" size={13} />
          </dt>
          <dd>Données traitées : {p.dataLocation}</dd>
        </div>
      </dl>
      {children}
      <a
        href={p.privacyUrl}
        target="_blank"
        rel="noreferrer"
        className="mt-auto inline-flex w-fit items-center gap-1 text-xs font-semibold"
      >
        Sa politique de confidentialité
        <Icon i="chevron-right" size={13} />
      </a>
    </article>
  );
}
