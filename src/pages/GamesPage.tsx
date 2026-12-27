import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { PageHeader } from "@/components/ui/PageHeader";
import { GlassCard } from "@/components/ui/GlassCard";
import { Icon } from "@/components/ui/Icon";
import { BaobabTree } from "@/components/games/BaobabTree";
import { useGamesActive, useSetEngagement, useStreak } from "@/hooks/useGamification";
import { useOnboardingStatus } from "@/hooks/useOnboardingStatus";
import { useSpendingChallenge, useStartSpendingChallenge } from "@/hooks/useGrowth";
import { TOUR_REPLAY_PARAM } from "@/hooks/useGuidedTour";
import { useWeeklyGuess, type WeeklyGuess } from "@/hooks/useWeeklyGuess";
import { GUESS_OPENS, NOT_ENOUGH_TEXT } from "@/lib/weeklyGuess";
import { nextStageSentence, treeProgress, TREE_STAGES } from "@/lib/baobab";
import { CHALLENGE_DAYS, GAME_CARDS, GAMES_FAQ, GAMES_PRINCIPLE, type GameCard, type GameId } from "@/lib/gamesGuide";
// Même calcul que la carte du défi (jour 1 = lancement, heure de Libreville).
import { challengeDay } from "../../supabase/functions/_shared/aiCost.ts";

const WeeklyGuessSheet = lazy(() => import("@/components/games/WeeklyGuessSheet"));

function guessStateText(g: WeeklyGuess | undefined): string {
  if (!g) return "Chargement…";
  if (g.status === "question") return "Question prête";
  if (g.status === "answered") return `Votre résultat cette semaine : ${g.label}`;
  const last = g.status === "closed" || g.status === "not_enough" ? g.lastResult : null;
  const opens = `Ouvre ${GUESS_OPENS.weekday} à ${GUESS_OPENS.hour} h`;
  if (g.status === "not_enough") return NOT_ENOUGH_TEXT;
  return last ? `${opens} · dernier résultat : ${last.label}` : opens;
}

const primaryClass = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-4 text-sm font-semibold text-white";
const primaryStyle = { background: "var(--primary-gradient)" };
const secondaryClass =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-4 text-sm font-medium text-foreground";
const secondaryStyle = { border: "1px solid var(--divider)", background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.6)" };

function GameSheet({
  card,
  open,
  onToggle,
  visual,
  state,
  action,
  extra,
}: {
  card: GameCard;
  open: boolean;
  onToggle: () => void;
  visual: ReactNode;
  state: ReactNode;
  action: ReactNode;
  extra?: ReactNode;
}) {
  const panelId = `fiche-${card.id}-details`;
  return (
    <GlassCard id={card.id} className="p-4 sm:p-5" aria-labelledby={`fiche-${card.id}-titre`}>
      <div className="flex items-start gap-3">
        <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center">{visual}</div>
        <div className="min-w-0 flex-1">
          <h2 id={`fiche-${card.id}-titre`} tabIndex={-1} className="font-headings text-lg font-semibold text-foreground outline-none">
            {card.name}
          </h2>
          <p className="mt-0.5 text-sm text-foreground">
            <span className="font-semibold">Objectif : </span>
            {card.objective}
          </p>
          <div className="mt-2 text-sm text-muted-foreground">{state}</div>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {action}
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={panelId}
          className="inline-flex min-h-11 items-center gap-1 rounded-lg px-3 text-sm font-medium"
          style={{ color: "var(--accent-text)" }}
        >
          Comment ça marche
          <Icon i="chevron-down" size={16} style={{ transform: open ? "rotate(180deg)" : undefined }} />
        </button>
      </div>
      {open && (
        <div id={panelId} className="mt-3 rounded-xl p-3" style={{ border: "1px solid var(--divider)" }}>
          <ol className="list-decimal space-y-1 pl-5 text-sm text-foreground">
            {card.steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
          <p className="mt-2 text-sm text-foreground">
            <span className="font-semibold">Ce que ça vous apporte : </span>
            {card.benefit}
          </p>
        </div>
      )}
      {extra}
    </GlassCard>
  );
}

function TreeStages({ total }: { total: number }) {
  const current = treeProgress(total).stage.index;
  return (
    <ol className="mt-3 grid grid-cols-4 gap-2" aria-label="Les 8 étapes du baobab">
      {TREE_STAGES.map((s) => {
        const reached = s.index <= current;
        return (
          <li key={s.index} className="flex flex-col items-center rounded-xl p-2 text-center" style={{ border: "1px solid var(--divider)" }}>
            <BaobabTree stage={s.index} size={56} silhouette={!reached} />
            <span className="mt-1 text-xs font-medium text-foreground">{s.name}</span>
            <span className="text-[11px] text-muted-foreground">
              {reached ? (s.index === current ? "Votre étape" : "Atteinte") : `${s.minDays} jours`}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Page « Jeux et habitudes » : pourquoi chaque jeu existe, comment y jouer, où vous en êtes. */
export default function GamesPage() {
  const { loading, switchOn, engagement } = useGamesActive();
  const { data: streak } = useStreak(switchOn);
  const { data: challenge } = useSpendingChallenge();
  const startChallenge = useStartSpendingChallenge();
  const onboarding = useOnboardingStatus();
  const setEngagement = useSetEngagement();
  const location = useLocation();
  const navigate = useNavigate();
  const [openIds, setOpenIds] = useState<Set<GameId>>(new Set());
  const [showStages, setShowStages] = useState(false);
  const [guessOpen, setGuessOpen] = useState(false);
  const { data: guess } = useWeeklyGuess(switchOn && (engagement?.enabled ?? true));
  const handledHash = useRef<string | null>(null);

  // Fiche ouverte par son ancre : dépliée, visible, focus sur son titre.
  useEffect(() => {
    if (loading || !switchOn) return;
    const id = location.hash.replace("#", "") as GameId;
    // Une ancre seule ne change pas toujours la clé de l'adresse : on retient les deux.
    const mark = `${location.key}${location.hash}`;
    if (!GAME_CARDS.some((c) => c.id === id) || handledHash.current === mark) return;
    handledHash.current = mark;
    setOpenIds((prev) => new Set(prev).add(id));
    requestAnimationFrame(() => {
      const el = document.getElementById(id);
      el?.scrollIntoView({ block: "start" });
      document.getElementById(`fiche-${id}-titre`)?.focus({ preventScroll: true });
    });
  }, [location.hash, location.key, loading, switchOn]);

  if (loading) return null;
  if (!switchOn) return <Navigate to="/app" replace />;

  const toggle = (id: GameId) =>
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const personalOn = engagement?.enabled ?? true;
  const total = streak?.totalDays ?? 0;
  const stage = treeProgress(total).stage;
  const day = challenge ? challengeDay(challenge.startDate, new Date()) : 0;
  const challengeDone = !!challenge && (challenge.status === "completed" || day >= CHALLENGE_DAYS);
  const missingStep = !onboarding.hasName ? "/app/parametres" : !onboarding.hasIncome ? "/app/revenus" : "/app/depenses";
  const card = (id: GameId) => GAME_CARDS.find((c) => c.id === id)!;

  return (
    <div className="max-w-3xl">
      <PageHeader
        title={
          <>
            Vos <PageHeader.Highlight>jeux</PageHeader.Highlight> et habitudes
          </>
        }
        subtitle="De petits jeux pour mieux suivre votre argent, en 30 secondes par jour."
      />

      <div className="space-y-4">
        <GlassCard className="p-4 sm:p-5">
          <p className="text-sm font-semibold text-foreground">Le principe</p>
          <p className="mt-1 text-sm text-foreground">{GAMES_PRINCIPLE}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {personalOn ? (
              <button
                type="button"
                className={secondaryClass}
                style={secondaryStyle}
                onClick={() => navigate(`/app?${TOUR_REPLAY_PARAM}=1`)}
              >
                <Icon i="play-circle" size={16} />
                Revoir le parcours guidé
              </button>
            ) : (
              <>
                <p className="w-full text-sm text-muted-foreground">Les jeux sont désactivés sur votre compte.</p>
                <button
                  type="button"
                  className={primaryClass}
                  style={primaryStyle}
                  disabled={setEngagement.isPending}
                  onClick={() => setEngagement.mutate({ enabled: true })}
                >
                  Réactiver les jeux
                </button>
              </>
            )}
          </div>
        </GlassCard>

        <GameSheet
          card={card("serie")}
          open={openIds.has("serie")}
          onToggle={() => toggle("serie")}
          visual={<Icon i="zap" size={28} style={{ color: "var(--color-primary)" }} />}
          state={
            streak ? (
              <>
                <p className="font-medium text-foreground">
                  {streak.current} jour{streak.current > 1 ? "s" : ""} de suite · record : {streak.best}
                </p>
                <p>
                  {streak.restDaysLeft} jour{streak.restDaysLeft > 1 ? "s" : ""} de repos restant{streak.restDaysLeft > 1 ? "s" : ""} ce mois-ci
                </p>
              </>
            ) : (
              "Chargement…"
            )
          }
          action={
            streak?.todayDone ? (
              <span className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-foreground">
                <Icon i="check-circle" size={16} style={{ color: "var(--color-primary)" }} />
                C&apos;est fait pour aujourd&apos;hui
              </span>
            ) : (
              <Link to="/app/tracker" className={primaryClass} style={primaryStyle}>
                <Icon i="plus" size={16} />
                Noter une dépense
              </Link>
            )
          }
        />

        <GameSheet
          card={card("baobab")}
          open={openIds.has("baobab")}
          onToggle={() => toggle("baobab")}
          visual={<BaobabTree stage={stage.index} size={56} />}
          state={
            <>
              <p className="font-medium text-foreground">{stage.name}</p>
              <p>{nextStageSentence(total)}</p>
            </>
          }
          action={
            <button
              type="button"
              className={secondaryClass}
              style={secondaryStyle}
              aria-expanded={showStages}
              onClick={() => setShowStages((v) => !v)}
            >
              {showStages ? "Masquer les étapes" : `Voir les ${TREE_STAGES.length} étapes`}
            </button>
          }
          extra={showStages ? <TreeStages total={total} /> : undefined}
        />

        <GameSheet
          card={card("defi-7-jours")}
          open={openIds.has("defi-7-jours")}
          onToggle={() => toggle("defi-7-jours")}
          visual={<Icon i="target" size={28} style={{ color: "var(--color-primary)" }} />}
          state={
            !challenge
              ? "À lancer"
              : challengeDone
                ? "Terminé. Le défi ne se fait qu'une fois : votre bilan vous attend sur le tableau de bord."
                : `Jour ${Math.max(1, day)} sur ${CHALLENGE_DAYS}`
          }
          action={
            !challenge ? (
              onboarding.isComplete ? (
                <button
                  type="button"
                  className={primaryClass}
                  style={primaryStyle}
                  disabled={startChallenge.isPending}
                  onClick={() => startChallenge.mutate()}
                >
                  <Icon i="rocket" size={16} />
                  Relever le défi
                </button>
              ) : (
                <Link to={missingStep} className={primaryClass} style={primaryStyle}>
                  <Icon i="rocket" size={16} />
                  Relever le défi
                </Link>
              )
            ) : challengeDone ? null : (
              <Link to="/app/tracker" className={primaryClass} style={primaryStyle}>
                <Icon i="plus" size={16} />
                Noter une dépense
              </Link>
            )
          }
        />

        <GameSheet
          card={card("devinez")}
          open={openIds.has("devinez")}
          onToggle={() => toggle("devinez")}
          visual={<Icon i="help-circle" size={28} style={{ color: "var(--color-primary)" }} />}
          state={guessStateText(guess)}
          action={
            guess && (guess.status === "question" || guess.status === "answered") ? (
              <button type="button" className={primaryClass} style={primaryStyle} onClick={() => setGuessOpen(true)}>
                <Icon i="play-circle" size={16} />
                {guess.status === "question" ? "Jouer" : "Voir le résultat"}
              </button>
            ) : null
          }
        />
        {guessOpen && guess && (guess.status === "question" || guess.status === "answered") && (
          <Suspense fallback={null}>
            <WeeklyGuessSheet state={guess} onClose={() => setGuessOpen(false)} />
          </Suspense>
        )}

        <GlassCard className="p-4 sm:p-5">
          <h2 className="font-headings text-lg font-semibold text-foreground">Questions fréquentes</h2>
          <div className="mt-2 divide-y" style={{ borderColor: "var(--divider)" }}>
            {GAMES_FAQ.map((f) => (
              <details key={f.question} className="group py-1" style={{ borderColor: "var(--divider)" }}>
                <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 text-sm font-medium text-foreground">
                  {f.question}
                  <Icon i="chevron-down" size={16} className="flex-shrink-0 transition-transform group-open:rotate-180" />
                </summary>
                <p className="pb-2 text-sm text-muted-foreground">{f.answer}</p>
              </details>
            ))}
          </div>
        </GlassCard>

        <Link
          to="/app/parametres#habitudes"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium"
          style={{ color: "var(--accent-text)" }}
        >
          <Icon i="settings" size={16} />
          Régler ou désactiver les jeux
        </Link>
      </div>
    </div>
  );
}
