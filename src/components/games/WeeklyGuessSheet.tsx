import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { AmountInput } from "@/components/ui/AmountInput";
import { useEscapeKey } from "@/hooks/useEscapeKey";
import { useCountUp } from "@/hooks/useCountUp";
import { useProfile } from "@/hooks/useProfile";
import { markGuessResultSeen, useSubmitWeeklyGuess, type WeeklyGuess } from "@/hooks/useWeeklyGuess";
import { formatMontant } from "@/lib/formatters";
import { barWidths, differenceSentence, guessQuestion } from "@/lib/weeklyGuess";

type Playable = Extract<WeeklyGuess, { status: "question" | "answered" }>;

function Result({ state, devise }: { state: Extract<WeeklyGuess, { status: "answered" }>; devise: string }) {
  const shown = useCountUp(state.actual, 900);
  const widths = barWidths(state.guess, state.actual);
  const bar = (label: string, amount: number, width: number, filled: boolean) => (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-semibold text-foreground">{formatMontant(amount, devise)}</span>
      </div>
      <div className="mt-1 h-3 rounded-full" style={{ background: "color-mix(in srgb, var(--color-foreground) 8%, transparent)" }}>
        <div
          className="animate-dash-grow h-3 rounded-full"
          style={{
            width: `${width}%`,
            background: filled
              ? "var(--color-primary)"
              : "repeating-linear-gradient(135deg, color-mix(in srgb, var(--color-primary) 55%, transparent) 0 4px, transparent 4px 8px)",
            border: filled ? undefined : "1px solid var(--color-primary)",
          }}
        />
      </div>
    </div>
  );
  return (
    <div aria-live="polite">
      <p className="text-center text-sm text-muted-foreground">La réalité</p>
      <p className="text-center font-headings text-3xl font-semibold text-foreground">{formatMontant(Math.round(shown), devise)}</p>
      <p className="mt-1 text-center text-lg font-semibold" style={{ color: "var(--accent-text)" }}>
        {state.label}
      </p>
      <div className="mt-4 space-y-3">
        {bar("Votre estimation", state.guess, widths.guess, false)}
        {bar("La réalité", state.actual, widths.actual, true)}
      </div>
      <p className="mt-3 text-sm text-foreground">{differenceSentence(state.guess, state.actual, devise)}</p>
    </div>
  );
}

/** « Devinez votre semaine » en trois temps : question, vrai montant, comparaison. */
export default function WeeklyGuessSheet({ state, onClose }: { state: Playable; onClose: () => void }) {
  const { data: profile } = useProfile();
  const devise = profile?.devise ?? "FCFA";
  const submit = useSubmitWeeklyGuess();
  const [amount, setAmount] = useState<number | undefined>(undefined);
  const result = submit.data?.status === "answered" ? submit.data : state.status === "answered" ? state : null;
  const close = () => {
    if (result) markGuessResultSeen(result.weekStart);
    onClose();
  };
  useEscapeKey(close);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    document.getElementById("weekly-guess-amount")?.focus();
    return () => previous?.focus?.();
  }, []);

  const kind = state.kind;
  const categoryName = state.categoryName;

  return createPortal(
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- fond de fermeture au clic, équivalent clavier via Échap (useEscapeKey) et le bouton « Fermer »
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center"
      style={{ background: "rgba(0,0,0,0.40)" }}
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="weekly-guess-title"
        className="animate-sheet-in relative max-h-[calc(100dvh-1rem)] w-full overflow-y-auto rounded-t-3xl p-6 sm:max-w-md sm:rounded-2xl"
        style={{
          paddingBottom: "calc(24px + env(safe-area-inset-bottom))",
          background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.97)",
          border: "1px solid var(--divider)",
          boxShadow: "0 24px 64px rgba(0,0,0,0.25)",
        }}
      >
        <button
          type="button"
          onClick={close}
          aria-label="Fermer"
          className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground"
        >
          <Icon i="x" size={18} />
        </button>
        <h2 id="weekly-guess-title" className="pr-10 font-headings text-xl font-semibold text-foreground">
          Devinez votre semaine
        </h2>

        {!result ? (
          <form
            className="mt-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (amount !== undefined) submit.mutate(amount);
            }}
          >
            <label htmlFor="weekly-guess-amount" className="text-sm text-foreground">
              {guessQuestion(kind, categoryName)}
            </label>
            <div className="mt-3 flex items-center gap-2">
              <AmountInput
                id="weekly-guess-amount"
                value={amount}
                onChange={setAmount}
                placeholder="Votre estimation"
                className="min-h-11 w-full rounded-lg bg-white/70 px-3 text-base text-foreground border border-black/10"
              />
              <span className="text-sm text-muted-foreground">{devise}</span>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">Dépenses payées cette semaine, hors opérations récurrentes.</p>
            {submit.isError && (
              <p className="mt-2 text-sm font-semibold" style={{ color: "var(--color-danger)" }}>
                {(submit.error as Error).message}
              </p>
            )}
            <button
              type="submit"
              disabled={amount === undefined || submit.isPending}
              className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-lg px-4 text-sm font-semibold text-white disabled:opacity-60"
              style={{ background: "var(--primary-gradient)" }}
            >
              {submit.isPending ? "Un instant…" : "Découvrir le vrai montant"}
            </button>
          </form>
        ) : (
          <div className="mt-3">
            <Result state={result} devise={devise} />
            <div className="mt-5 flex gap-2">
              <Link
                to="/app/depenses"
                onClick={close}
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg px-3 text-sm font-semibold text-white"
                style={{ background: "var(--primary-gradient)" }}
              >
                Voir mes dépenses
              </Link>
              <button
                type="button"
                onClick={close}
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-lg px-3 text-sm font-medium text-foreground"
                style={{ border: "1px solid var(--divider)" }}
              >
                Fermer
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
