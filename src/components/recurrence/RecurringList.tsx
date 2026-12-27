import { Icon } from "@/components/ui/Icon";
import { formatMontant } from "@/lib/formatters";
import { RECURRENCE_STATE_LABELS, describeRecurrence, recurrenceState } from "@/lib/recurrence";
import type { RecurringTransaction } from "@/hooks/useRecurringTransactions";
import { todayLocal } from "@/lib/timezones";

interface RecurringListProps {
  templates: RecurringTransaction[];
  devise: string;
  onManage: (template: RecurringTransaction) => void;
}

/** Récapitulatif des opérations récurrentes d'un type (dépenses ou revenus). */
export function RecurringList({ templates, devise, onManage }: RecurringListProps) {
  if (templates.length === 0) return null;
  const today = todayLocal();
  // Actives d'abord, puis terminées/arrêtées.
  const sorted = [...templates].sort(
    (a, b) => Number(recurrenceState(a, today) !== "active") - Number(recurrenceState(b, today) !== "active")
  );

  return (
    <section
      aria-labelledby="recurring-list-title"
      className="rounded-lg p-4"
      style={{
        background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.58)",
        border: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.75)",
        boxShadow: "0 8px 32px rgba(120,120,180,0.09)",
      }}
    >
      <div className="flex items-center gap-2 mb-3 px-1">
        <Icon i="repeat" size={14} />
        <h2 id="recurring-list-title" className="text-sm font-semibold text-foreground">
          Opérations récurrentes
        </h2>
      </div>
      <ul className="flex flex-col divide-y" style={{ borderColor: "rgba(0,0,0,0.06)" }}>
        {sorted.map((t) => {
          const state = recurrenceState(t, today);
          return (
            <li key={t.id} className="flex items-center gap-3 py-2.5 px-1 text-sm">
              <div className="min-w-0 flex-1">
                <p
                  className="font-medium text-foreground truncate"
                  style={{ opacity: state === "active" ? 1 : 0.6 }}
                >
                  {t.nom}
                </p>
                <p className="text-xs text-muted-foreground truncate">{describeRecurrence(t)}</p>
              </div>
              <span className="font-semibold whitespace-nowrap text-foreground">{formatMontant(t.montant, devise)}</span>
              <span
                className="hidden sm:inline-block text-xs px-2 py-0.5 rounded-full font-medium whitespace-nowrap"
                style={{
                  background: state === "active" ? "rgba(16,185,129,0.12)" : "rgba(0,0,0,0.06)",
                  color: state === "active" ? "var(--color-primary)" : "var(--color-ink)",
                }}
              >
                {RECURRENCE_STATE_LABELS[state]}
              </span>
              <button
                type="button"
                onClick={() => onManage(t)}
                className="text-xs font-medium px-2.5 py-1 rounded-md whitespace-nowrap"
                style={{ background: "rgba(0,0,0,0.06)", color: "var(--color-ink)" }}
                aria-label={`Gérer la récurrence ${t.nom}`}
              >
                Gérer
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

interface RecurringBadgeProps {
  label: string;
  onClick?: () => void;
}

/** Pastille « Récurrent » affichée à côté d'une occurrence dans les listes. */
export function RecurringBadge({ label, onClick }: RecurringBadgeProps) {
  const content = (
    <>
      <Icon i="repeat" size={11} />
      {label}
    </>
  );
  const className = "inline-flex items-center gap-1 text-[11px] font-medium px-1.5 py-0.5 rounded-full whitespace-nowrap flex-shrink-0";
  const style = { background: "rgba(16,185,129,0.12)", color: "var(--color-primary)" };

  if (!onClick) {
    return (
      <span className={className} style={style}>
        {content}
      </span>
    );
  }
  return (
    <button type="button" onClick={onClick} className={className} style={style} title="Gérer la récurrence">
      {content}
    </button>
  );
}
