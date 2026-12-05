import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { useGrantFreeMonth } from "@/hooks/useAdminDashboard";

/**
 * « Offrir un mois » : crédit ajouté au prochain renouvellement du compte
 * (même mécanisme que le parrainage). Confirmation en ligne, sans modale,
 * pour rester utilisable sur mobile.
 */
export function GrantFreeMonthButton({ userId, label }: { userId: string; label: string }) {
  const grant = useGrantFreeMonth();
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState<"admin" | "guarantee">("guarantee");
  const [reason, setReason] = useState("");
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium" style={{ color: "var(--color-primary)" }}>
        <Icon i="check" size={14} /> Mois offert
      </span>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium text-foreground whitespace-nowrap"
        style={{ borderColor: "rgba(16,185,129,0.3)" }}
      >
        <Icon i="gift" size={14} style={{ color: "var(--color-primary)" }} />
        Offrir un mois
      </button>
    );
  }

  return (
    <form
      className="flex flex-col gap-2 min-w-[220px]"
      onSubmit={(e) => {
        e.preventDefault();
        grant.mutate({ userId, source, reason }, { onSuccess: () => setDone(true) });
      }}
    >
      <p className="text-xs text-foreground">
        Offrir un mois à <strong>{label}</strong> (ajouté au prochain renouvellement) :
      </p>
      <select
        value={source}
        onChange={(e) => setSource(e.target.value as "admin" | "guarantee")}
        aria-label="Motif"
        className="rounded-lg border px-2 py-1.5 text-xs bg-transparent text-foreground"
        style={{ borderColor: "rgba(16,185,129,0.3)" }}
      >
        <option value="guarantee">Garantie 10 000 FCFA</option>
        <option value="admin">Geste commercial</option>
      </select>
      <input
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Note interne (facultatif)"
        maxLength={200}
        className="rounded-lg border px-2 py-1.5 text-xs bg-transparent text-foreground"
        style={{ borderColor: "rgba(16,185,129,0.3)" }}
      />
      {grant.isError && <p className="text-xs text-danger">{(grant.error as Error).message}</p>}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={grant.isPending}
          className="flex-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-white disabled:opacity-60"
          style={{ background: "linear-gradient(135deg, var(--color-primary), var(--color-primary-dark))" }}
        >
          {grant.isPending ? "…" : "Confirmer"}
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="px-3 py-1.5 rounded-lg text-xs font-medium text-muted-foreground"
        >
          Annuler
        </button>
      </div>
    </form>
  );
}
