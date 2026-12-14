import { useState } from "react";
import { formatDate } from "@/lib/formatters";
import { formatFcfa, mobileMoneyAmount, PLAN_LABELS } from "@/lib/plan";
import { findPlanEntry, usePlanCatalog } from "@/hooks/usePlanCatalog";
import { discountedPrice } from "@/hooks/useBetaTest";
import { useActivateUpgrade, useRejectUpgrade, type AdminUpgradeRequestRow } from "@/hooks/useAdminDashboard";

const DURATIONS = [
  { months: 1, label: "1 mois" },
  { months: 12, label: "12 mois" },
];

function waitingDays(createdAt: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(createdAt).getTime()) / 86_400_000));
}

function RequestRow({ request }: { request: AdminUpgradeRequestRow }) {
  const activate = useActivateUpgrade();
  const reject = useRejectUpgrade();
  const [months, setMonths] = useState(request.billingPeriod === "yearly" ? 12 : 1);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const busy = activate.isPending || reject.isPending;
  const days = waitingDays(request.createdAt);
  const who = request.userNom || request.userEmail || "Compte sans nom";
  const { data: catalog } = usePlanCatalog();
  const entry = findPlanEntry(catalog, request.requestedPlan);
  const fullPrice = entry ? (request.billingPeriod === "yearly" ? entry.priceAnnualXaf : entry.priceMonthlyXaf) : null;
  // Offre de fin de test : « beta30 » → -30 % sur les mensualités.
  const offerPct = request.offerCode?.startsWith("beta") ? Number(request.offerCode.slice(4)) || 0 : 0;
  const price =
    fullPrice !== null && offerPct > 0 && request.billingPeriod === "monthly" ? discountedPrice(fullPrice, offerPct) : fullPrice;

  const onActivate = () => {
    const plan = PLAN_LABELS[request.requestedPlan];
    if (!window.confirm(`Activer ${plan} pour ${who} pendant ${months} mois ?\nÀ faire uniquement après réception du paiement.`)) return;
    activate.mutate(
      { requestId: request.id, months },
      {
        onSuccess: (expiresAt) => setFeedback({ ok: true, text: `Activée jusqu'au ${formatDate(expiresAt)}.` }),
        onError: (e) => setFeedback({ ok: false, text: (e as Error).message }),
      }
    );
  };

  const onReject = () => {
    if (!window.confirm(`Refuser la demande de ${who} ? L'utilisateur sera prévenu.`)) return;
    reject.mutate(request.id, {
      onError: (e) => setFeedback({ ok: false, text: (e as Error).message }),
    });
  };

  return (
    <li className="flex flex-col gap-3 px-6 py-4 border-b last:border-b-0 sm:flex-row sm:items-center sm:justify-between" style={{ borderColor: "rgba(0,0,0,0.06)" }}>
      <div className="min-w-0">
        <p className="font-medium text-foreground truncate">{who}</p>
        {request.userNom && request.userEmail && (
          <p className="text-xs text-muted-foreground truncate">{request.userEmail}</p>
        )}
        <p className="text-sm text-muted-foreground mt-1">
          {PLAN_LABELS[request.currentPlan]} → <strong className="text-foreground">{PLAN_LABELS[request.requestedPlan]}</strong>
          {" · "}
          {request.billingPeriod === "yearly" ? "annuel" : "mensuel"}
          {" · "}demandé le {formatDate(request.createdAt)}
          {days > 0 && (
            <span style={{ color: days > 3 ? "var(--color-danger)" : undefined }}> ({days} j d&apos;attente)</span>
          )}
        </p>
        {price !== null && price > 0 && (
          <p className="text-sm mt-1 text-foreground">
            À recevoir : <strong>{formatFcfa(mobileMoneyAmount(price))}</strong>
            <span className="text-muted-foreground"> (prix {formatFcfa(price)} + frais Mobile Money)</span>
          </p>
        )}
        {offerPct > 0 && (
          <p className="text-xs mt-1 font-semibold" style={{ color: "#D97706" }}>
            Offre testeur -{offerPct} %
            {request.billingPeriod === "monthly"
              ? ` : ce prix réduit s'applique aux 3 premiers mois (prix normal ${fullPrice !== null ? formatFcfa(fullPrice) : "—"}).`
              : " : demande annuelle, réduction non appliquée (offre sur les mensualités)."}
          </p>
        )}
        {feedback && (
          <p className="text-sm mt-1" role="status" style={{ color: feedback.ok ? "var(--color-primary)" : "var(--color-danger)" }}>
            {feedback.text}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor={`duree-${request.id}`}>Durée</label>
        <select
          id={`duree-${request.id}`}
          value={months}
          onChange={(e) => setMonths(Number(e.target.value))}
          disabled={busy}
          className="min-h-[40px] rounded-md px-3 text-sm bg-transparent border"
          style={{ borderColor: "rgba(0,0,0,0.15)" }}
        >
          {DURATIONS.map((d) => (
            <option key={d.months} value={d.months}>{d.label}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={onActivate}
          disabled={busy}
          className="min-h-[40px] rounded-md px-4 text-sm font-semibold disabled:opacity-60"
          style={{ background: "var(--color-primary)", color: "var(--color-primary-foreground)" }}
        >
          {activate.isPending ? "Activation…" : "Activer"}
        </button>
        <button
          type="button"
          onClick={onReject}
          disabled={busy}
          className="min-h-[40px] rounded-md px-4 text-sm font-medium border disabled:opacity-60"
          style={{ borderColor: "rgba(0,0,0,0.15)" }}
        >
          Refuser
        </button>
      </div>
    </li>
  );
}

export function AdminUpgradeRequests({ requests }: { requests: AdminUpgradeRequestRow[] }) {
  if (requests.length === 0) {
    return <p className="px-6 py-5 text-sm text-muted-foreground">Aucune demande en attente.</p>;
  }
  return (
    <ul>
      {requests.map((r) => (
        <RequestRow key={r.id} request={r} />
      ))}
    </ul>
  );
}
