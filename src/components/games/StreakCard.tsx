import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { GlassCard } from "@/components/ui/GlassCard";
import { Icon } from "@/components/ui/Icon";
import { BaobabTree } from "@/components/games/BaobabTree";
import { useEscapeKey } from "@/hooks/useEscapeKey";
import { useDeclareNoSpendDay, useStreak, type Streak, type StreakDayState } from "@/hooks/useGamification";
import { nextStageSentence, treeProgress } from "@/lib/baobab";
import { REST_DAYS_EXPLANATION } from "@/lib/gamesGuide";
import { streakMessage, streakTitle } from "@/lib/streakText";

const STAGE_KEY = "iwadu_tree_stage";

/** Étape déjà vue sur cet appareil : l'animation ne se joue qu'au passage. */
function useStageGrowth(stage: number | null): boolean {
  const [grow, setGrow] = useState(false);
  useEffect(() => {
    if (stage === null) return;
    try {
      const seen = window.localStorage.getItem(STAGE_KEY);
      if (seen !== null && stage > Number(seen)) setGrow(true);
      window.localStorage.setItem(STAGE_KEY, String(stage));
    } catch {
      // stockage indisponible : pas d'animation
    }
  }, [stage]);
  return grow;
}

const DAY_LABEL: Record<StreakDayState, string> = {
  suivi: "suivi",
  repos: "jour de repos",
  vide: "non suivi",
  aujourdhui: "aujourd'hui, à faire",
};

const weekdayFormatter = new Intl.DateTimeFormat("fr-FR", { weekday: "narrow", timeZone: "UTC" });
const longDayFormatter = new Intl.DateTimeFormat("fr-FR", { weekday: "long", timeZone: "UTC" });

/** Pastille d'un jour : la forme distingue l'état, pas seulement la couleur. */
function DayDot({ state, size = 10 }: { state: StreakDayState; size?: number }) {
  const base = { width: size, height: size };
  if (state === "suivi")
    return <span className="inline-block rounded-full" style={{ ...base, background: "var(--color-primary)" }} />;
  if (state === "repos")
    return (
      <span
        className="inline-flex items-center justify-center rounded-full"
        style={{ ...base, border: "2px solid var(--color-primary)" }}
      >
        <span className="rounded-full" style={{ width: size / 3, height: size / 3, background: "var(--color-primary)" }} />
      </span>
    );
  if (state === "aujourdhui")
    return (
      <span
        className="inline-block rounded-full"
        style={{ ...base, border: "2px dashed color-mix(in srgb, var(--color-foreground) 55%, transparent)" }}
      />
    );
  return (
    <span
      className="inline-block rounded-full"
      style={{ ...base, background: "color-mix(in srgb, var(--color-foreground) 14%, transparent)" }}
    />
  );
}

function WeekDots({ streak, size, withLetters }: { streak: Streak; size?: number; withLetters?: boolean }) {
  return (
    <ol
      data-tour="streak-week"
      className="flex items-end gap-1.5"
      aria-label={`7 derniers jours : ${streak.last7
        .map((d) => `${longDayFormatter.format(new Date(`${d.day}T00:00:00Z`))} ${DAY_LABEL[d.state]}`)
        .join(", ")}`}
    >
      {streak.last7.map((d) => (
        <li key={d.day} className="flex flex-col items-center gap-0.5">
          <DayDot state={d.state} size={size} />
          {withLetters && (
            <span aria-hidden="true" className="text-[10px] uppercase text-muted-foreground">
              {weekdayFormatter.format(new Date(`${d.day}T00:00:00Z`))}
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

const actionButton = {
  background: "var(--primary-gradient)",
  color: "#ffffff",
};

function NoSpendButton({ compact }: { compact?: boolean }) {
  const declare = useDeclareNoSpendDay();
  return (
    <button
      type="button"
      data-tour="no-spend"
      onClick={() => declare.mutate()}
      disabled={declare.isPending}
      className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-center text-xs font-semibold leading-tight text-foreground disabled:opacity-60 ${compact ? "" : "flex-1"}`}
      style={{
        background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.7)",
        border: "1px solid var(--highlight-border)",
      }}
    >
      <Icon i="check" size={14} className="hidden flex-shrink-0 sm:block" />
      {declare.isPending ? "Un instant…" : "Rien dépensé aujourd'hui"}
    </button>
  );
}

function HelpLink() {
  return (
    <Link
      to="/app/jeux#serie"
      data-tour="streak-help"
      aria-label="Comprendre ce jeu"
      className="inline-flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-muted-foreground"
    >
      <Icon i="help-circle" size={18} />
    </Link>
  );
}

function StreakDetail({ streak, onClose }: { streak: Streak; onClose: () => void }) {
  useEscapeKey(onClose);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    return () => previous?.focus?.();
  }, []);
  const { stage } = treeProgress(streak.totalDays);

  return createPortal(
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- fond de fermeture au clic, équivalent clavier via Échap (useEscapeKey) et le bouton « Fermer »
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
      style={{ background: "rgba(0,0,0,0.40)" }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="streak-detail-title"
        className="animate-sheet-in relative max-h-[calc(100dvh-1rem)] w-full overflow-y-auto rounded-t-3xl p-6 sm:max-w-md sm:rounded-2xl"
        style={{
          paddingBottom: "calc(24px + env(safe-area-inset-bottom))",
          background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.97)",
          backdropFilter: "blur(40px)",
          WebkitBackdropFilter: "blur(40px)",
          border: "1px solid var(--divider)",
          boxShadow: "0 24px 64px rgba(0,0,0,0.25)",
        }}
      >
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground"
        >
          <Icon i="x" size={18} />
        </button>
        <div className="flex flex-col items-center text-center">
          <BaobabTree stage={stage.index} size={160} />
          <h2 id="streak-detail-title" className="mt-2 font-headings text-xl font-semibold text-foreground">
            {stage.name}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{nextStageSentence(streak.totalDays)}</p>
        </div>

        <dl className="mt-5 grid grid-cols-3 gap-2 text-center">
          {[
            ["Série", streak.current],
            ["Record", streak.best],
            ["Jours suivis", streak.totalDays],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl p-3" style={{ background: "color-mix(in srgb, var(--color-primary) 8%, transparent)" }}>
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="font-headings text-xl font-semibold text-foreground">{value}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-4 flex justify-center">
          <WeekDots streak={streak} size={14} withLetters />
        </div>

        <div className="mt-4 rounded-xl p-3 text-sm" style={{ border: "1px solid var(--divider)" }}>
          <p className="font-semibold text-foreground">
            {streak.restDaysLeft} jour{streak.restDaysLeft > 1 ? "s" : ""} de repos restant{streak.restDaysLeft > 1 ? "s" : ""} ce mois-ci
          </p>
          <p className="mt-0.5 text-muted-foreground">{REST_DAYS_EXPLANATION}</p>
        </div>

        {streakMessage(streak) && <p className="mt-3 text-center text-sm text-foreground">{streakMessage(streak)}</p>}

        <div className="mt-5 flex flex-col gap-2">
          {streak.todayDone ? (
            <p className="text-center text-sm font-medium text-foreground">C&apos;est noté pour aujourd&apos;hui. À demain !</p>
          ) : (
            <div className="flex gap-2">
              <Link
                to="/app/tracker"
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold"
                style={actionButton}
              >
                <Icon i="plus" size={14} />
                Noter une dépense
              </Link>
              <NoSpendButton />
            </div>
          )}
          <Link to="/app/jeux#serie" className="inline-flex min-h-11 items-center justify-center text-sm font-medium" style={{ color: "var(--accent-text)" }}>
            Comprendre la série et le baobab
          </Link>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * Carte compacte du tableau de bord (≈ 120 px au plus). Pendant un défi
 * 7 jours, elle se réduit à une ligne. Chargée à la demande.
 */
export default function StreakCard({ compact = false }: { compact?: boolean }) {
  const { data: streak } = useStreak();
  const [open, setOpen] = useState(false);
  const stageIndex = streak ? treeProgress(streak.totalDays).stage.index : null;
  const grow = useStageGrowth(stageIndex);
  if (!streak || stageIndex === null) return null;

  const openDetail = (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg text-left"
      aria-label={`${streakTitle(streak.current)}. Voir le détail de votre série et de votre baobab`}
    >
      <span data-tour="streak-tree" className="flex-shrink-0">
        <BaobabTree stage={stageIndex} size={compact ? 32 : 40} grow={grow} />
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="truncate text-sm font-semibold text-foreground">{streakTitle(streak.current)}</span>
        {!compact && (streak.todayDone || streakMessage(streak)) && (
          <span className="hidden truncate text-xs text-muted-foreground sm:block">
            {streak.todayDone ? "C'est noté pour aujourd'hui. À demain !" : streakMessage(streak)}
          </span>
        )}
      </span>
    </button>
  );

  return (
    <>
      {/* Marges posées en style : la classe p-6 de GlassCard l'emporterait sur p-3. */}
      <GlassCard className="mb-5" style={{ padding: compact ? "4px 8px" : "10px 12px" }} aria-label="Votre série">
        <div className="flex items-center gap-2">
          {openDetail}
          <div className="flex-shrink-0">
            <WeekDots streak={streak} size={compact ? 8 : 10} />
          </div>
          <HelpLink />
        </div>
        {!compact && streak.todayDone && (
          <p className="pl-[52px] text-xs text-muted-foreground sm:hidden">C&apos;est noté pour aujourd&apos;hui. À demain !</p>
        )}
        {!compact && !streak.todayDone && (
          <div className="mt-2 flex gap-2">
            <Link
              to="/app/tracker"
              className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold"
              style={actionButton}
            >
              <Icon i="plus" size={14} />
              Noter une dépense
            </Link>
            <NoSpendButton />
          </div>
        )}
      </GlassCard>
      {open && <StreakDetail streak={streak} onClose={() => setOpen(false)} />}
    </>
  );
}
