import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { useBetaTest } from "@/hooks/useBetaTest";
import logoFull from "@/assets/logo-full.svg";
import logoFullDark from "@/assets/logo-full-dark.svg";

/** Bouton « Test » : pastille ambre avec point animé, distincte des autres liens. */
function TestNavButton({ onClick, block = false }: { onClick?: () => void; block?: boolean }) {
  return (
    <a
      href="#test"
      onClick={onClick}
      className={`${block ? "flex justify-center my-2" : "inline-flex"} items-center gap-2 px-3.5 py-1.5 rounded-full text-sm font-semibold whitespace-nowrap transition-transform duration-200 hover:scale-105`}
      style={{
        background: "linear-gradient(135deg, rgba(16,185,129,0.18), rgba(52,211,153,0.28))",
        border: "1px solid rgba(4,120,87,0.45)",
        color: "var(--lp-accent-deep)",
        boxShadow: "0 0 16px rgba(16,185,129,0.25)",
      }}
    >
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping" style={{ background: "#10B981" }} />
        <span className="relative inline-flex rounded-full h-2 w-2" style={{ background: "#047857" }} />
      </span>
      Test gratuit
    </a>
  );
}

const navLinks = [
  {
    href: "#probleme",
    label: "Le problème",
    tooltip: "Découvrez les erreurs financières les plus courantes qui vous coûtent cher chaque mois, sans même vous en rendre compte.",
  },
  {
    href: "#promesse",
    label: "La promesse",
    tooltip: "Iwadu Cash transforme votre façon de gérer votre argent : une vision claire et sereine de vos finances en quelques minutes.",
  },
  { href: "#fonctionnalites", label: "Fonctionnalités" },
  { href: "#tarifs", label: "Tarifs" },
  { href: "#temoignages", label: "Bêta" },
  { href: "#faq", label: "FAQ" },
];

function useScrolled(threshold = 12) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > threshold);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [threshold]);
  return scrolled;
}

export function LandingNav() {
  const scrolled = useScrolled();
  const [open, setOpen] = useState(false);
  const { data: beta, isLoading: betaLoading } = useBetaTest();
  // Phase de test : « Tarifs » et « Bêta » laissent place au bouton Test.
  const betaActive = !!beta?.active;
  const links = betaActive || betaLoading
    ? navLinks.filter((l) => l.href !== "#tarifs" && l.href !== "#temoignages")
    : navLinks;

  return (
    <div className="fixed top-0 left-0 right-0 z-50">
      <div
        className="flex items-center justify-between px-6 md:px-16 py-4 md:py-5 transition-all duration-300"
        style={
          scrolled || open
            ? {
                background: "rgba(var(--lp-nav-rgb), 0.88)",
                backdropFilter: "blur(20px)",
                boxShadow: "0 4px 24px rgba(var(--lp-shadow-rgb), 0.10)",
                borderBottom: "1px solid rgba(var(--lp-edge-rgb), calc(0.6 * var(--lp-edge-k)))",
              }
            : { background: "transparent" }
        }
      >
        <Link to="/" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}>
          <img src={logoFull} alt="Iwadu Cash" className="lp-logo-light h-10 md:h-12" />
          <img src={logoFullDark} alt="Iwadu Cash" className="lp-logo-dark h-10 md:h-12" />
        </Link>

        <div className="hidden lg:flex items-center gap-7">
          {links.map((link) => (
            <div key={link.href} className="relative group">
              <a
                href={link.href}
                className="text-sm font-medium text-foreground transition-opacity hover:opacity-100 whitespace-nowrap"
                style={{ opacity: 0.65 }}
              >
                {link.label}
              </a>

              {link.tooltip && (
                <div
                  className="absolute left-1/2 top-full mt-3 w-64 -translate-x-1/2 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 p-4 rounded-2xl z-10 pointer-events-none"
                  style={{
                    background: "rgba(var(--lp-surface-rgb), 0.98)",
                    backdropFilter: "blur(40px)",
                    border: "1px solid rgba(var(--lp-edge-rgb), calc(0.9 * var(--lp-edge-k)))",
                    boxShadow: "0 8px 32px rgba(var(--lp-shadow-rgb), 0.15)",
                  }}
                >
                  <p className="text-xs leading-relaxed text-foreground" style={{ opacity: 0.8 }}>
                    {link.tooltip}
                  </p>
                </div>
              )}
            </div>
          ))}
          {betaActive && <TestNavButton />}
        </div>

        <div className="hidden md:flex items-center gap-3">
          <Link
            to="/login"
            className="text-sm font-medium text-foreground transition-opacity hover:opacity-100"
            style={{ opacity: 0.65 }}
          >
            Connexion
          </Link>
          <Link
            to="/signup"
            className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white transition-transform duration-200 hover:scale-105 active:scale-95"
            style={{ background: "linear-gradient(135deg, #10B981, #059669)", boxShadow: "0 4px 20px rgba(16,185,129,0.3)" }}
          >
            Commencer
          </Link>
        </div>

        <button
          type="button"
          aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
          onClick={() => setOpen((v) => !v)}
          className="flex lg:hidden items-center justify-center w-10 h-10 rounded-lg"
          style={{ background: "rgba(var(--lp-surface-rgb), 0.6)", border: "1px solid rgba(var(--lp-edge-rgb), calc(0.8 * var(--lp-edge-k)))" }}
        >
          <Icon i={open ? "x" : "menu"} size={18} />
        </button>
      </div>

      {/* Mobile / tablet panel */}
      <div
        className="lg:hidden overflow-hidden transition-all duration-300"
        style={{
          maxHeight: open ? "480px" : "0px",
          background: "rgba(var(--lp-nav-rgb), 0.96)",
          backdropFilter: "blur(20px)",
          borderBottom: open ? "1px solid rgba(var(--lp-surface-rgb), 0.6)" : "none",
        }}
      >
        <div className="flex flex-col px-6 py-5 gap-1">
          {betaActive && <TestNavButton block onClick={() => setOpen(false)} />}
          {links.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              className="text-sm font-medium text-foreground py-3 border-b"
              style={{ opacity: 0.75, borderColor: "rgba(var(--lp-line-rgb), 0.06)" }}
            >
              {link.label}
            </a>
          ))}
          <div className="flex md:hidden flex-col gap-3 mt-4">
            <Link
              to="/login"
              onClick={() => setOpen(false)}
              className="text-center text-sm font-medium text-foreground py-3 rounded-xl"
              style={{ background: "rgba(var(--lp-surface-rgb), 0.7)", border: "1px solid rgba(var(--lp-edge-rgb), calc(0.85 * var(--lp-edge-k)))" }}
            >
              Connexion
            </Link>
            <Link
              to="/signup"
              onClick={() => setOpen(false)}
              className="text-center px-5 py-3 rounded-xl text-sm font-semibold text-white"
              style={{ background: "linear-gradient(135deg, #10B981, #059669)", boxShadow: "0 4px 20px rgba(16,185,129,0.3)" }}
            >
              Commencer
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
