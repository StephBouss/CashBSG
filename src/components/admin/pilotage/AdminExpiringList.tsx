import { MessageCircle, User } from "lucide-react";
import { formatMontant } from "@/lib/formatters";
import { PLAN_LABELS } from "@/lib/plan";
import type { Plan } from "@/types/budget";
import {
  daysLeftLabel,
  daysLeftTone,
  formatDayLibreville,
  relanceMessage,
  whatsappLink,
  type DaysLeftTone,
  type ExpiringSubscription,
} from "@/lib/adminKpis";
import { tint } from "./pilotageStyle";

const TONE: Record<DaysLeftTone, { fill: string; text: string; label: string }> = {
  urgent: { fill: "var(--status-bad)", text: "var(--status-bad-text)", label: "urgent" },
  soon: { fill: "var(--status-warn)", text: "var(--status-warn-text)", label: "bientôt" },
  later: { fill: "var(--color-muted-foreground)", text: "var(--color-muted-foreground)", label: "cette semaine" },
};

function planLabel(plan: string) {
  return PLAN_LABELS[plan as Plan] ?? plan;
}

function renewLink() {
  return `${typeof window !== "undefined" ? window.location.origin : ""}/app/mise-a-niveau`;
}

function DaysBadge({ days }: { days: number }) {
  const tone = TONE[daysLeftTone(days)];
  return (
    <span
      className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap"
      style={{ background: tint(tone.fill, 16), color: tone.text }}
      title={`Échéance ${tone.label}`}
    >
      {daysLeftLabel(days)}
    </span>
  );
}

function OriginBadge({ paid }: { paid: boolean }) {
  return (
    <span
      className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium whitespace-nowrap"
      style={paid ? { background: tint("var(--color-primary)", 12), color: "var(--accent-text)" } : { background: "var(--divider)", color: "var(--color-muted-foreground)" }}
    >
      {paid ? "Payé" : "Offert"}
    </span>
  );
}

function Actions({ row, onOpenClient }: { row: ExpiringSubscription; onOpenClient: (id: string) => void }) {
  const who = row.nom || row.email || "ce client";
  const link = whatsappLink(
    row.whatsapp,
    relanceMessage({ nom: row.nom, planLabel: planLabel(row.plan), expiresOn: formatDayLibreville(row.plan_expires_at), link: renewLink() }),
  );
  return (
    <div className="flex flex-wrap items-center gap-2">
      {link ? (
        <a
          href={link}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Relancer ${who} sur WhatsApp`}
          className="inline-flex items-center gap-1.5 min-h-10 px-3 rounded-lg text-xs font-semibold whitespace-nowrap"
          style={{ background: tint("var(--status-good)", 14), border: `1px solid ${tint("var(--status-good)", 35)}`, color: "var(--status-good-text)" }}
        >
          <MessageCircle size={14} aria-hidden="true" />
          WhatsApp
        </a>
      ) : (
        <span className="inline-flex items-center min-h-10 px-2 text-xs text-muted-foreground">Pas de WhatsApp</span>
      )}
      <button
        type="button"
        onClick={() => onOpenClient(row.user_id)}
        aria-label={`Fiche client de ${who}`}
        className="inline-flex items-center gap-1.5 min-h-10 px-3 rounded-lg text-xs font-semibold text-white whitespace-nowrap"
        style={{ background: "var(--primary-gradient)" }}
      >
        <User size={14} aria-hidden="true" />
        Fiche
      </button>
    </div>
  );
}

export function AdminExpiringList({
  rows,
  isLoading,
  error,
  onOpenClient,
}: {
  rows: ExpiringSubscription[] | undefined;
  isLoading: boolean;
  error: string | null;
  onOpenClient: (id: string) => void;
}) {
  if (error) return <p className="px-4 sm:px-6 py-5 text-sm" style={{ color: "var(--status-bad-text)" }}>{error}</p>;
  if (isLoading || !rows) return <p className="px-4 sm:px-6 py-5 text-sm text-muted-foreground">Chargement…</p>;
  if (rows.length === 0) {
    return <p className="px-4 sm:px-6 py-5 text-sm text-muted-foreground">Aucune formule n&apos;arrive à échéance dans les 7 prochains jours.</p>;
  }

  return (
    <>
      <ul className="lg:hidden">
        {rows.map((r) => (
          <li key={r.user_id} className="px-4 py-4" style={{ borderTop: "1px solid var(--divider)" }}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-foreground break-words">{r.nom || "Sans nom"}</p>
                <p className="text-xs text-muted-foreground break-all">{r.email}</p>
              </div>
              <DaysBadge days={r.days_left} />
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 mt-3 text-xs">
              <div><dt className="text-muted-foreground">Formule</dt><dd className="text-sm text-foreground">{planLabel(r.plan)} <OriginBadge paid={r.is_paid} /></dd></div>
              <div><dt className="text-muted-foreground">Échéance</dt><dd className="text-sm text-foreground">{formatDayLibreville(r.plan_expires_at)}</dd></div>
              <div><dt className="text-muted-foreground">Dernier paiement</dt><dd className="text-sm text-foreground">{r.last_amount_xaf != null ? formatMontant(r.last_amount_xaf) : "—"}</dd></div>
            </dl>
            <div className="mt-3"><Actions row={r} onOpenClient={onOpenClient} /></div>
          </li>
        ))}
      </ul>

      <table className="hidden lg:table w-full text-sm">
        <thead>
          <tr className="text-xs font-semibold uppercase tracking-wide text-muted-foreground" style={{ borderBottom: "1px solid var(--divider)" }}>
            <th scope="col" className="px-6 py-3 text-left">Client</th>
            <th scope="col" className="px-3 py-3 text-left">Formule</th>
            <th scope="col" className="px-3 py-3 text-left">Échéance</th>
            <th scope="col" className="px-3 py-3 text-left">Reste</th>
            <th scope="col" className="px-3 py-3 text-right">Dernier paiement</th>
            <th scope="col" className="px-6 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.user_id} style={{ borderTop: "1px solid var(--divider)" }}>
              <td className="px-6 py-3 max-w-0 w-full">
                <p className="font-medium text-foreground truncate">{r.nom || "Sans nom"}</p>
                <p className="text-xs text-muted-foreground truncate">{r.email}</p>
              </td>
              <td className="px-3 py-3 whitespace-nowrap text-foreground">{planLabel(r.plan)} <OriginBadge paid={r.is_paid} /></td>
              <td className="px-3 py-3 whitespace-nowrap text-foreground">{formatDayLibreville(r.plan_expires_at)}</td>
              <td className="px-3 py-3"><DaysBadge days={r.days_left} /></td>
              <td className="px-3 py-3 text-right whitespace-nowrap text-foreground">{r.last_amount_xaf != null ? formatMontant(r.last_amount_xaf) : "—"}</td>
              <td className="px-6 py-3"><div className="flex justify-end"><Actions row={r} onOpenClient={onOpenClient} /></div></td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
