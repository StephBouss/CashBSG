import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { BaobabTree } from "@/components/games/BaobabTree";
import type { TourStep } from "@/lib/gamesGuide";
import { pickVisibleIndex, placeBubble, type Box } from "@/lib/tour";

export type TourEnd = "done" | "skip" | "first-expense";

interface GuidedTourProps {
  steps: TourStep[];
  /** Boutons de la dernière étape. */
  finalKind: "first-expense" | "finish";
  onEnd: (end: TourEnd) => void;
}

const BUBBLE_WIDTH = 340;
const SPOT_PADDING = 6;

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/** Élément visible portant data-tour (certains existent en double, mobile et ordinateur). */
function findTarget(target: string | null): HTMLElement | null {
  if (!target) return null;
  const nodes = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${target}"]`));
  const index = pickVisibleIndex(
    nodes.map((n) => {
      const r = n.getBoundingClientRect();
      return { top: r.top, left: r.left, width: r.width, height: r.height };
    }),
  );
  return index >= 0 ? nodes[index] : null;
}

/** Zone de sécurité du bas (iPhone) lue depuis le CSS. */
function safeAreaBottom(): number {
  const probe = document.createElement("div");
  probe.style.cssText = "position:fixed;bottom:0;height:0;padding-bottom:env(safe-area-inset-bottom);visibility:hidden";
  document.body.appendChild(probe);
  const value = parseFloat(getComputedStyle(probe).paddingBottom) || 0;
  probe.remove();
  return value;
}

/**
 * Parcours guidé générique : fond assombri, élément mis en évidence (non
 * cliquable), bulle accessible (role="dialog", focus gardé, Échap = Passer).
 */
export default function GuidedTour({ steps, finalKind, onEnd }: GuidedTourProps) {
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<Box | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const step = steps[index];
  const last = index === steps.length - 1;
  const titleId = "guided-tour-title";
  const textId = "guided-tour-text";

  const measure = useCallback(() => {
    const el = findTarget(step?.target ?? null);
    const r = el?.getBoundingClientRect();
    const box = r ? { top: r.top, left: r.left, width: r.width, height: r.height } : null;
    setRect(box);
    const bubble = bubbleRef.current;
    const size = { width: bubble?.offsetWidth ?? BUBBLE_WIDTH, height: bubble?.offsetHeight ?? 200 };
    const mobile = window.innerWidth < 768;
    const spot = box && {
      top: box.top - SPOT_PADDING,
      left: box.left - SPOT_PADDING,
      width: box.width + SPOT_PADDING * 2,
      height: box.height + SPOT_PADDING * 2,
    };
    // La barre du bas mobile est elle-même une cible possible (« + ») : on ne
    // la réserve que si l'élément n'est pas dedans.
    const targetInBar = !!box && mobile && box.top > window.innerHeight - 110;
    setPos(
      placeBubble(spot, size, {
        width: window.innerWidth,
        height: window.innerHeight,
        insetTop: 0,
        insetBottom: safeAreaBottom() + (mobile && !targetInBar ? 96 : 0),
      }),
    );
  }, [step]);

  // Change d'étape : montre l'élément (la page défile seule), puis place la bulle.
  useLayoutEffect(() => {
    const el = findTarget(step?.target ?? null);
    el?.scrollIntoView({ block: "center", inline: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" });
    measure();
    const t = window.setTimeout(measure, 350);
    return () => window.clearTimeout(t);
  }, [step, measure]);

  useEffect(() => {
    const onChange = () => measure();
    window.addEventListener("resize", onChange);
    window.addEventListener("orientationchange", onChange);
    window.addEventListener("scroll", onChange, true);
    window.visualViewport?.addEventListener("resize", onChange);
    return () => {
      window.removeEventListener("resize", onChange);
      window.removeEventListener("orientationchange", onChange);
      window.removeEventListener("scroll", onChange, true);
      window.visualViewport?.removeEventListener("resize", onChange);
    };
  }, [measure]);

  // Focus dans la bulle, puis rendu à l'élément de départ.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    return () => previous?.focus?.();
  }, []);
  // La bulle est masquée tant que sa position n'est pas calculée : le focus attend.
  const placed = pos !== null;
  useEffect(() => {
    if (placed) bubbleRef.current?.focus();
  }, [index, placed]);

  const next = () => (last ? onEnd("done") : setIndex((i) => i + 1));
  const prev = () => setIndex((i) => Math.max(0, i - 1));

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onEnd("skip");
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      next();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      prev();
    } else if (e.key === "Enter" && e.target === e.currentTarget) {
      e.preventDefault();
      next();
    } else if (e.key === "Tab") {
      const focusables = Array.from(bubbleRef.current?.querySelectorAll<HTMLElement>("button:not([disabled])") ?? []);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const end = focusables[focusables.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === bubbleRef.current)) {
        e.preventDefault();
        end.focus();
      } else if (!e.shiftKey && document.activeElement === end) {
        e.preventDefault();
        first.focus();
      }
    }
  };

  if (!step) return null;

  const secondary =
    "inline-flex min-h-11 items-center justify-center rounded-lg px-3 text-sm font-medium text-muted-foreground";
  const primary = "inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-semibold text-white";

  return createPortal(
    <div className="fixed inset-0 z-[70]" data-guided-tour="">
      {/* Bloque tout clic : rien ne peut être enregistré par erreur pendant le parcours. */}
      <div className="absolute inset-0" aria-hidden="true" style={rect ? undefined : { background: "var(--tour-veil)" }} />
      {rect && (
        <div
          aria-hidden="true"
          className="tour-spotlight pointer-events-none absolute rounded-xl"
          style={{
            top: rect.top - SPOT_PADDING,
            left: rect.left - SPOT_PADDING,
            width: rect.width + SPOT_PADDING * 2,
            height: rect.height + SPOT_PADDING * 2,
            boxShadow: "0 0 0 9999px var(--tour-veil), 0 0 0 3px var(--color-primary)",
          }}
        />
      )}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- fenêtre de dialogue : flèches, Entrée, Échap et Tab gardé à l'intérieur */}
      <div
        ref={bubbleRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={textId}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        key={step.id}
        className="animate-tour-in absolute rounded-2xl p-4 outline-none"
        style={{
          top: pos?.top ?? 0,
          left: pos?.left ?? 0,
          width: `min(${BUBBLE_WIDTH}px, calc(100vw - 16px))`,
          visibility: pos ? "visible" : "hidden",
          background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.98)",
          border: "1px solid var(--divider)",
          boxShadow: "0 18px 48px rgba(0,0,0,0.3)",
        }}
      >
        {!step.target && (
          <div className="mb-2 flex justify-center">
            <BaobabTree stage={0} size={72} />
          </div>
        )}
        <div className="flex items-start justify-between gap-2">
          <h2 id={titleId} className="font-headings text-base font-semibold text-foreground">
            {step.title}
          </h2>
          <span className="flex-shrink-0 text-xs text-muted-foreground">
            {index + 1} sur {steps.length}
          </span>
        </div>
        <p id={textId} className="mt-1 text-sm text-foreground">
          {step.text}
        </p>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-1">
          <button type="button" className={secondary} onClick={() => onEnd("skip")}>
            Passer
          </button>
          <div className="flex flex-wrap items-center justify-end gap-1">
            {index > 0 && (
              <button type="button" className={secondary} onClick={prev}>
                Précédent
              </button>
            )}
            {!last && (
              <button type="button" className={primary} style={{ background: "var(--primary-gradient)" }} onClick={next}>
                Suivant
              </button>
            )}
            {last && finalKind === "first-expense" && (
              <>
                <button type="button" className={secondary} onClick={() => onEnd("done")}>
                  Plus tard
                </button>
                <button
                  type="button"
                  className={primary}
                  style={{ background: "var(--primary-gradient)" }}
                  onClick={() => onEnd("first-expense")}
                >
                  Noter ma première dépense
                </button>
              </>
            )}
            {last && finalKind === "finish" && (
              <button type="button" className={primary} style={{ background: "var(--primary-gradient)" }} onClick={() => onEnd("done")}>
                Terminer
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
