import { Icon } from "@/components/ui/Icon";
import {
  FREQUENCE_LABELS,
  RECURRENCE_FREQUENCES,
  describeRecurrence,
  formatShortDate,
  isRecurrenceFrequence,
  listOccurrences,
  monthEnd,
  toMonthValue,
  type RecurrenceFrequence,
} from "@/lib/recurrence";
import type { CategoryType } from "@/types/budget";

export type RecurrenceMode = "ponctuel" | "recurrent";

interface RecurrenceFieldsProps {
  idPrefix: string;
  type: CategoryType;
  mode: RecurrenceMode;
  onModeChange: (mode: RecurrenceMode) => void;
  frequence: string;
  onFrequenceChange: (frequence: RecurrenceFrequence) => void;
  sansFin: boolean;
  onSansFinChange: (sansFin: boolean) => void;
  /** Valeur d'un <input type="month"> ("AAAA-MM") ou "". */
  moisFin: string;
  onMoisFinChange: (moisFin: string) => void;
  /** Date de la première occurrence (ISO), pour l'aperçu. */
  dateDebut: string | undefined;
  moisFinError?: string;
}

const fieldStyle = {
  background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.7)",
  border: "1px solid rgba(0,0,0,0.08)",
};

/** Choix « Ponctuel / Récurrent » + fréquence, période et aperçu des échéances. */
export function RecurrenceFields({
  idPrefix,
  type,
  mode,
  onModeChange,
  frequence,
  onFrequenceChange,
  sansFin,
  onSansFinChange,
  moisFin,
  onMoisFinChange,
  dateDebut,
  moisFinError,
}: RecurrenceFieldsProps) {
  const isRecurrent = mode === "recurrent";
  // Les dépenses récurrentes sont mensuelles ; les revenus gardent le choix.
  const effectiveFrequence: RecurrenceFrequence =
    type === "depense" || !isRecurrenceFrequence(frequence) ? "mensuel" : frequence;
  const validStart = !!dateDebut && /^\d{4}-\d{2}-\d{2}$/.test(dateDebut);
  const dateFin = !sansFin && /^\d{4}-\d{2}$/.test(moisFin) ? monthEnd(moisFin) : null;
  const rule = validStart ? { dateDebut: dateDebut!, frequence: effectiveFrequence, dateFin } : null;
  const preview = rule ? listOccurrences(rule, 4) : [];
  const finAvantDebut = !!rule && !!dateFin && dateFin < rule.dateDebut;

  const optionButton = (value: RecurrenceMode, label: string, hint: string) => {
    const active = mode === value;
    return (
      <button
        type="button"
        aria-pressed={active}
        onClick={() => onModeChange(value)}
        className="flex-1 py-2 px-3 rounded-lg text-sm text-left transition-colors"
        style={{
          background: active ? "rgba(16,185,129,0.12)" : "rgba(0,0,0,0.04)",
          border: active ? "1px solid rgba(16,185,129,0.35)" : "1px solid transparent",
          color: "var(--color-ink)",
        }}
      >
        <span className="font-medium block">{label}</span>
        <span className="text-xs text-muted-foreground">{hint}</span>
      </button>
    );
  };

  return (
    <div>
      <span id={`${idPrefix}-mode-label`} className="text-xs font-semibold text-foreground block mb-1.5">
        Type d'opération
      </span>
      <div role="group" aria-labelledby={`${idPrefix}-mode-label`} className="flex gap-2">
        {optionButton("ponctuel", "Ponctuel", "Une seule fois")}
        {optionButton("recurrent", "Récurrent", type === "depense" ? "Chaque mois" : "Se répète")}
      </div>

      {isRecurrent && (
        <div className="mt-3 flex flex-col gap-3 rounded-lg p-3" style={{ background: "rgba(16,185,129,0.06)" }}>
          {type === "revenu" ? (
            <div>
              <label htmlFor={`${idPrefix}-frequence`} className="text-xs font-semibold text-foreground block mb-1.5">
                Fréquence
              </label>
              <div className="flex items-center px-4 py-2.5 rounded-lg text-sm" style={fieldStyle}>
                <select
                  id={`${idPrefix}-frequence`}
                  value={effectiveFrequence}
                  onChange={(e) => isRecurrenceFrequence(e.target.value) && onFrequenceChange(e.target.value)}
                  className="flex-1 bg-transparent outline-none text-foreground"
                >
                  {RECURRENCE_FREQUENCES.map((f) => (
                    <option key={f} value={f}>
                      {FREQUENCE_LABELS[f]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">Fréquence :</span> mensuelle — l'échéance est
              recréée chaque mois avec le statut « À venir ».
            </p>
          )}

          <div>
            <span className="text-xs font-semibold text-foreground block mb-1.5">Période</span>
            <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={sansFin}
                onChange={(e) => onSansFinChange(e.target.checked)}
                className="h-4 w-4 accent-[var(--color-primary)]"
              />
              Sans date de fin
            </label>
            {!sansFin && (
              <div className="mt-2">
                <label htmlFor={`${idPrefix}-mois-fin`} className="text-xs text-muted-foreground block mb-1">
                  Dernier mois inclus
                </label>
                <div className="flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm" style={fieldStyle}>
                  <Icon i="calendar" size={14} />
                  <input
                    id={`${idPrefix}-mois-fin`}
                    type="month"
                    value={moisFin}
                    min={validStart ? toMonthValue(dateDebut!) : undefined}
                    onChange={(e) => onMoisFinChange(e.target.value)}
                    className="flex-1 bg-transparent outline-none text-foreground"
                  />
                </div>
                {moisFinError && <p className="text-xs text-danger mt-1">{moisFinError}</p>}
              </div>
            )}
          </div>

          {rule && (sansFin || dateFin) && !finAvantDebut && preview.length > 0 && (
            <div className="text-xs text-muted-foreground" aria-live="polite">
              <p className="font-medium text-foreground">{describeRecurrence(rule)}</p>
              <p className="mt-0.5">
                {preview.length === 1 ? "Échéance : " : "Prochaines échéances : "}
                {preview.map(formatShortDate).join(", ")}
                {(!dateFin || listOccurrences(rule, 5).length > 4) && "…"}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
