/**
 * Aides pures de la fiche client (espace administrateur) : ancienneté du
 * compte, jours restants sur la formule et libellés lisibles du journal
 * d'administration.
 */

const DAY_MS = 86_400_000;

/** « inscrit depuis » : aujourd'hui, N jours, N mois, N an(s) et N mois. */
export function accountAge(createdAt: string, now: Date = new Date()): string {
  const start = new Date(createdAt);
  const days = Math.floor((now.getTime() - start.getTime()) / DAY_MS);
  if (days <= 0) return "aujourd'hui";
  if (days < 31) return `${days} jour${days > 1 ? "s" : ""}`;

  let months = (now.getFullYear() - start.getFullYear()) * 12 + (now.getMonth() - start.getMonth());
  if (now.getDate() < start.getDate()) months -= 1;
  months = Math.max(months, 1);
  if (months < 12) return `${months} mois`;

  const years = Math.floor(months / 12);
  const rest = months % 12;
  const yearsLabel = `${years} an${years > 1 ? "s" : ""}`;
  return rest === 0 ? yearsLabel : `${yearsLabel} et ${rest} mois`;
}

/** Jours entiers restants avant l'échéance (négatif si dépassée), null sans échéance. */
export function daysUntil(isoDate: string | null, now: Date = new Date()): number | null {
  if (!isoDate) return null;
  return Math.ceil((new Date(isoDate).getTime() - now.getTime()) / DAY_MS);
}

const AUDIT_LABELS: Record<string, string> = {
  client_modifie: "Fiche modifiée",
  mois_offert: "Mois offert",
  activation_formule: "Formule activée",
  refus_formule: "Demande refusée",
  compte_supprime: "Compte supprimé",
};

/**
 * Transforme « client_modifie:<id>:nom, devise » en « Fiche modifiée — nom, devise ».
 * L'identifiant du client est retiré : on est déjà sur sa fiche.
 */
export function auditLabel(action: string, userId: string): string {
  const [kind, ...rest] = action.split(":");
  const details = rest.filter((part) => part && part !== userId).join(" · ");
  const label = AUDIT_LABELS[kind] ?? kind.replace(/_/g, " ");
  return details ? `${label} — ${details}` : label;
}

/** Valeur d'un <input type="date"> (AAAA-MM-JJ, heure locale) depuis une date ISO. */
export function toDateInput(isoDate: string | null): string {
  if (!isoDate) return "";
  const d = new Date(isoDate);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Échéance en fin de journée locale pour la date choisie, ou null si vide. */
export function fromDateInput(value: string): string | null {
  if (!value) return null;
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d, 23, 59, 59).toISOString();
}
