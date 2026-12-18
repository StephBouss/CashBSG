import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, ChevronRight, Info, Minus, type LucideIcon } from "lucide-react";
import { useCountUp } from "@/hooks/useCountUp";
import { TARGET_STATUS_LABELS, targetProgress, targetsStartLabel, type Variation } from "@/lib/adminKpis";
import { STATUS_STYLE, tint, useMounted } from "./pilotageStyle";

// Briques visuelles du tableau de pilotage. Couleurs : uniquement les
// variables du thème (--color-*, --status-*, --highlight-*), pour rester
// lisibles sur les thèmes clairs comme sur les thèmes nuit.

export function PilotageCard({
  children,
  className = "",
  highlight = false,
  id,
  style,
}: {
  children: ReactNode;
  className?: string;
  highlight?: boolean;
  id?: string;
  style?: CSSProperties;
}) {
  return (
    <div
      id={id}
      className={`rounded-lg scroll-mt-24 ${className}`}
      style={{
        background: highlight
          ? "linear-gradient(135deg, var(--highlight-strong-from), var(--highlight-strong-to))"
          : "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.58)",
        backdropFilter: "blur(32px)",
        WebkitBackdropFilter: "blur(32px)",
        border: highlight ? "1px solid var(--highlight-border)" : "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.75)",
        boxShadow: highlight ? "0 8px 32px var(--highlight-shadow)" : "0 8px 32px rgba(120,120,180,0.09)",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/** Pastille d'icône colorée, comme les cartes KPI existantes. */
export function IconBadge({ Icon, color, size = 16 }: { Icon: LucideIcon; color: string; size?: number }) {
  return (
    <span
      className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
      style={{ background: tint(color, 12), border: `1px solid ${tint(color, 24)}` }}
      aria-hidden="true"
    >
      <Icon size={size} style={{ color }} />
    </span>
  );
}

/**
 * « i » : définition de l'indicateur en une phrase. Survol et focus clavier
 * sur ordinateur, toucher (bascule) sur mobile. Zone tactile de 40 px.
 */
export function InfoTip({ label, text }: { label: string; text: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span className="relative inline-flex flex-shrink-0">
      <button
        type="button"
        aria-label={`Définition : ${label}`}
        aria-describedby={id}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onBlur={() => setOpen(false)}
        className="peer w-10 h-10 -m-2 flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
      >
        <Info size={14} aria-hidden="true" />
      </button>
      <span
        role="tooltip"
        id={id}
        className={`${open ? "block" : "hidden"} peer-hover:block peer-focus-visible:block absolute right-0 top-full mt-2 z-20 w-60 max-w-[75vw] rounded-lg px-3 py-2 text-xs leading-snug text-foreground`}
        style={{
          background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.97)",
          border: "1px solid var(--divider)",
          boxShadow: "0 12px 32px rgba(0,0,0,0.18)",
        }}
      >
        {text}
      </span>
    </span>
  );
}

/** Grande valeur animée (désactivé si l'utilisateur réduit les animations). */
export function AnimatedNumber({ value, format }: { value: number; format: (v: number) => string }) {
  const animated = useCountUp(value);
  return <>{format(Math.round(animated))}</>;
}

/** ▲ +12 % / ▼ −8 % / = : icône + texte, jamais la couleur seule. */
export function VariationBadge({ variation, previousLabel }: { variation: Variation; previousLabel: string }) {
  if (variation.kind === "none" || !variation.label) {
    return <span className="text-xs text-muted-foreground">Pas de comparaison avec {previousLabel}</span>;
  }
  const style =
    variation.kind === "up" ? STATUS_STYLE.ahead : variation.kind === "down" ? STATUS_STYLE.behind : STATUS_STYLE.neutral;
  const Icon = variation.kind === "up" ? ArrowUpRight : variation.kind === "down" ? ArrowDownRight : Minus;
  return (
    <span className="inline-flex items-center gap-1 text-xs">
      <span className="inline-flex items-center gap-0.5 font-semibold" style={{ color: style.text }}>
        <Icon size={13} aria-hidden="true" />
        {variation.label}
      </span>
      <span className="text-muted-foreground">vs {previousLabel}</span>
    </span>
  );
}

/**
 * Objectif du plan : « Objectif : 62 500 FCFA » + barre (vert ≥ 100 %, ambre
 * 70-99 %, rouge < 70 %) + libellé de statut. Sans objectif : note explicative.
 */
export function TargetBar({
  value,
  target,
  formatTarget,
  lowerIsBetter = false,
  noTargetNote,
}: {
  value: number | null;
  target: number | null;
  formatTarget: (t: number) => string;
  lowerIsBetter?: boolean;
  noTargetNote?: string;
}) {
  const mounted = useMounted();
  if (target == null) {
    return <p className="text-xs text-muted-foreground">{noTargetNote ?? targetsStartLabel()}</p>;
  }
  const progress = targetProgress(value, target, lowerIsBetter);
  const status = progress?.status;
  const style = status ? STATUS_STYLE[status] : STATUS_STYLE.neutral;
  const pct = progress ? Math.min(progress.ratio, 1) * 100 : 0;
  const ratioPct = progress ? Math.round((lowerIsBetter ? 1 / progress.ratio : progress.ratio) * 100) : null;
  return (
    <div>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="text-muted-foreground">
          Objectif : <span className="font-semibold text-foreground">{formatTarget(target)}</span>
        </span>
        {status && (
          <span className="inline-flex items-center gap-1 font-semibold whitespace-nowrap" style={{ color: style.text }}>
            <style.Icon size={12} aria-hidden="true" />
            {TARGET_STATUS_LABELS[status]}
          </span>
        )}
      </div>
      <div
        className="mt-1.5 h-1.5 rounded-full overflow-hidden"
        style={{ background: "var(--divider)" }}
        role="progressbar"
        aria-label="Progression vers l'objectif"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={ratioPct ?? 0}
        aria-valuetext={ratioPct == null ? "Pas de donnée" : `${ratioPct} % de l'objectif`}
      >
        <div
          className="h-full rounded-full motion-safe:transition-[width] motion-safe:duration-700 motion-safe:ease-out"
          style={{ width: `${mounted ? pct : 0}%`, background: style.fill }}
        />
      </div>
    </div>
  );
}

/** Mini-courbe sans axes (6 derniers mois). Les mois inconnus coupent la ligne. */
export function Sparkline({ values, color, label }: { values: (number | null)[]; color: string; label: string }) {
  const known = values.filter((v): v is number => v != null && Number.isFinite(v));
  if (values.length < 2 || known.length === 0) return <div className="h-8" aria-hidden="true" />;
  const max = Math.max(...known);
  const min = Math.min(...known, 0);
  const range = max - min || 1;
  const step = 100 / (values.length - 1);
  const segments: string[] = [];
  let current = "";
  values.forEach((v, i) => {
    if (v == null || !Number.isFinite(v)) {
      if (current) segments.push(current);
      current = "";
      return;
    }
    const x = i * step;
    const y = 30 - ((v - min) / range) * 28;
    current += `${current ? " L" : "M"} ${x.toFixed(2)} ${y.toFixed(2)}`;
  });
  if (current) segments.push(current);
  return (
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" className="w-full h-8 block" role="img" aria-label={label}>
      {segments.map((d, i) => (
        <path key={i} d={d} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Carte KPI générique
// ---------------------------------------------------------------------------

export function KpiCard({
  id,
  Icon,
  color,
  label,
  definition,
  value,
  footer,
  children,
  sparkValues,
  highlight = false,
}: {
  id?: string;
  Icon: LucideIcon;
  color: string;
  label: string;
  definition: string;
  value: ReactNode;
  footer?: ReactNode;
  children?: ReactNode;
  sparkValues?: (number | null)[];
  highlight?: boolean;
}) {
  return (
    <PilotageCard id={id} highlight={highlight} className="p-4 sm:p-5 flex flex-col gap-3 min-w-0">
      <div className="flex items-center gap-2.5">
        <IconBadge Icon={Icon} color={color} />
        <h3 className="flex-1 min-w-0 text-sm font-semibold text-foreground leading-tight">{label}</h3>
        <InfoTip label={label} text={definition} />
      </div>
      <div className="text-2xl sm:text-[1.7rem] font-semibold font-headings text-foreground leading-tight tabular-nums break-words">
        {value}
      </div>
      {children}
      {footer}
      {sparkValues && sparkValues.length > 1 && (
        <div className="mt-auto pt-1">
          <Sparkline values={sparkValues} color={color} label={`Évolution sur 6 mois : ${label}`} />
        </div>
      )}
    </PilotageCard>
  );
}

/**
 * Carte KPI compacte et cliquable : icône, libellé, valeur, une ligne de
 * contexte et la variation. Le détail (définition, objectif, historique)
 * s'ouvre dans une fenêtre au clic.
 */
export function CompactKpiCard({
  id,
  Icon,
  color,
  label,
  value,
  note,
  noteTone,
  variation,
  sparkValues,
  highlight = false,
  onOpen,
}: {
  id?: string;
  Icon: LucideIcon;
  color: string;
  label: string;
  value: ReactNode;
  note?: ReactNode;
  noteTone?: "bad" | "warn";
  variation?: ReactNode;
  sparkValues?: (number | null)[];
  highlight?: boolean;
  onOpen: () => void;
}) {
  const noteColor = noteTone === "bad" ? "var(--status-bad-text)" : noteTone === "warn" ? "var(--status-warn-text)" : undefined;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Voir le détail : ${label}`}
      className="group text-left w-full h-full rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2"
    >
      <PilotageCard
        id={id}
        highlight={highlight}
        className="h-full p-4 flex flex-col gap-2 min-w-0 motion-safe:transition-transform motion-safe:duration-150 group-hover:-translate-y-0.5"
      >
        <div className="flex items-center gap-2.5">
          <IconBadge Icon={Icon} color={color} />
          <h3 className="flex-1 min-w-0 text-sm font-semibold text-foreground leading-tight">{label}</h3>
          <ChevronRight size={16} className="text-muted-foreground group-hover:text-foreground flex-shrink-0" aria-hidden="true" />
        </div>
        <div className="flex items-end justify-between gap-3">
          <div className="text-2xl font-semibold font-headings text-foreground leading-tight tabular-nums break-words min-w-0">{value}</div>
          {sparkValues && sparkValues.length > 1 && (
            <div className="w-20 flex-shrink-0">
              <Sparkline values={sparkValues} color={color} label={`Évolution sur 6 mois : ${label}`} />
            </div>
          )}
        </div>
        {note && (
          <p className={`text-xs leading-snug ${noteColor ? "font-medium" : "text-muted-foreground"}`} style={noteColor ? { color: noteColor } : undefined}>
            {note}
          </p>
        )}
        {variation && <div className="mt-auto">{variation}</div>}
      </PilotageCard>
    </button>
  );
}

export function Dash({ note }: { note: string }) {
  return (
    <span className="flex flex-col">
      <span aria-hidden="true">—</span>
      <span className="text-xs font-normal font-sans text-muted-foreground mt-1">{note}</span>
    </span>
  );
}

export function SubLine({ children }: { children: ReactNode }) {
  return <p className="text-xs text-muted-foreground leading-relaxed">{children}</p>;
}
