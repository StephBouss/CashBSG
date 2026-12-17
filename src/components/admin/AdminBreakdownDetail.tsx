import { useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { formatDate } from "@/lib/formatters";
import { formatDevise, initials } from "@/lib/adminFormat";
import { byNewest, groupAccounts, isPaidPlan, signupStats, type AccountGroup } from "@/lib/adminBreakdown";
import { PLAN_LABELS } from "@/lib/plan";
import type { AdminUserRow } from "@/hooks/useAdminDashboard";

export type BreakdownMode = "devise" | "offre" | "inscrits";

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div className="rounded-lg px-4 py-3" style={{ background: "rgba(0,0,0,0.035)", border: "1px solid rgba(0,0,0,0.06)" }}>
      <p className="text-lg font-semibold font-headings leading-tight" style={{ color }}>{value}</p>
      <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
    </div>
  );
}

const planLabel = (plan: string) => PLAN_LABELS[plan as keyof typeof PLAN_LABELS] ?? plan;

function StatusDot({ u }: { u: AdminUserRow }) {
  const actif = u.status === "actif";
  return (
    <span className="inline-flex items-center gap-1 text-xs" style={{ color: actif ? "#047857" : "#6B7280" }}>
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: actif ? "#10B981" : "#9CA3AF" }} />
      {actif ? "Actif" : "Inactif"}
    </span>
  );
}

/** Ligne compte : identité + infos clés, lisible sur mobile (empilée) comme sur ordinateur. */
function AccountRow({ u, extra }: { u: AdminUserRow; extra?: string }) {
  return (
    <li className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 px-4 py-3">
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <div
          className="w-8 h-8 rounded-full flex items-center justify-center text-white text-sm font-semibold flex-shrink-0"
          style={{ background: "linear-gradient(135deg, var(--color-primary), var(--color-secondary))" }}
        >
          {initials(u.nom, u.email)}
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground truncate">
            {u.nom || "Sans nom"}
            {u.isAdmin && (
              <span className="ml-2 text-[10px] font-semibold px-1.5 py-0.5 rounded-full align-middle" style={{ background: "rgba(124,58,237,0.12)", color: "#7C3AED" }}>
                Admin
              </span>
            )}
          </p>
          <p className="text-xs text-muted-foreground truncate">{u.email}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground sm:justify-end pl-11 sm:pl-0">
        <span>{u.pays || "Pays ?"}</span>
        <span>{u.devise}</span>
        <span className="font-medium text-foreground">{planLabel(u.plan)}</span>
        <StatusDot u={u} />
        <span title="Dernière connexion">
          <Icon i="clock" size={11} className="inline -mt-0.5 mr-1" />
          {u.lastSignInAt ? formatDate(u.lastSignInAt) : "jamais"}
        </span>
        {extra && <span className="font-medium text-foreground">{extra}</span>}
      </div>
    </li>
  );
}

function GroupSection<K extends string>({
  group,
  title,
  color,
  facts,
  defaultOpen,
}: {
  group: AccountGroup<K>;
  title: string;
  color: string;
  facts: string[];
  defaultOpen: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-lg overflow-hidden" style={{ border: "1px solid rgba(0,0,0,0.06)" }}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="w-full text-left px-4 py-3 flex flex-col gap-2"
        style={{ background: "rgba(0,0,0,0.03)" }}
      >
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-semibold text-foreground">{title}</span>
          <span className="flex items-center gap-2 text-xs font-semibold" style={{ color }}>
            {group.count} compte{group.count > 1 ? "s" : ""} · {group.pct} %
            <Icon i="chevron-down" size={14} style={{ transform: open ? "rotate(180deg)" : undefined, transition: "transform 150ms" }} />
          </span>
        </div>
        <div style={{ height: "5px", background: "rgba(0,0,0,0.06)", borderRadius: "3px", overflow: "hidden" }}>
          <div style={{ height: "100%", background: color, borderRadius: "3px", width: `${group.pct}%` }} />
        </div>
        <p className="text-xs text-muted-foreground">{facts.join(" · ")}</p>
      </button>
      {open && (
        <ul className="divide-y" style={{ borderColor: "rgba(0,0,0,0.06)" }}>
          {byNewest(group.users).map((u) => (
            <AccountRow key={u.id} u={u} />
          ))}
        </ul>
      )}
    </div>
  );
}

export function AdminBreakdownDetail({ users, mode }: { users: AdminUserRow[]; mode: BreakdownMode }) {
  if (mode === "devise") {
    const groups = groupAccounts(users, (u) => u.devise);
    const paysCount = new Set(users.map((u) => u.pays).filter(Boolean)).size;
    return (
      <div className="flex flex-col gap-5">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Stat label="Devises utilisées" value={`${groups.length}`} color="var(--color-secondary)" />
          <Stat label="Devise principale" value={groups[0]?.key ?? "—"} />
          <Stat label="Pays représentés" value={`${paysCount}`} />
          <Stat label="Comptes" value={`${users.length}`} />
        </div>
        {groups.map((g, i) => (
          <GroupSection
            key={g.key}
            group={g}
            title={g.key}
            color="var(--color-secondary)"
            defaultOpen={i === 0}
            facts={[
              `${g.actifs} actif${g.actifs > 1 ? "s" : ""}`,
              `Revenus du mois : ${formatDevise(g.revenusMois, g.key)}`,
              `Dépenses du mois : ${formatDevise(g.depensesMois, g.key)}`,
              `Solde : ${formatDevise(g.revenusMois - g.depensesMois, g.key)}`,
            ]}
          />
        ))}
        {groups.length === 0 && <p className="text-sm text-muted-foreground">Aucun compte.</p>}
      </div>
    );
  }

  if (mode === "offre") {
    const groups = groupAccounts(users, (u) => u.plan);
    const payants = users.filter((u) => isPaidPlan(u.plan)).length;
    const conversion = users.length > 0 ? Math.round((payants / users.length) * 100) : 0;
    return (
      <div className="flex flex-col gap-5">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Stat label="Comptes sur une offre payante" value={`${payants}`} color="#7C3AED" />
          <Stat label="Taux de comptes payants" value={`${conversion} %`} />
          <Stat label="Comptes Gratuit" value={`${users.length - payants}`} />
          <Stat label="Comptes admin" value={`${users.filter((u) => u.isAdmin).length}`} />
        </div>
        <p className="text-xs text-muted-foreground">
          L&apos;offre affichée est celle enregistrée sur le compte. Pendant la phase de test, tous les comptes ont accès aux
          fonctionnalités Pro.
        </p>
        {groups.map((g, i) => (
          <GroupSection
            key={g.key}
            group={g}
            title={planLabel(g.key)}
            color="#7C3AED"
            defaultOpen={i === 0}
            facts={[
              `${g.actifs} actif${g.actifs > 1 ? "s" : ""}, ${g.count - g.actifs} inactif${g.count - g.actifs > 1 ? "s" : ""}`,
              `${g.messagesIaMois} message${g.messagesIaMois > 1 ? "s" : ""} IA ce mois`,
              `${g.objectifs} objectif${g.objectifs > 1 ? "s" : ""} (${g.objectifsAtteints} atteint${g.objectifsAtteints > 1 ? "s" : ""})`,
              ...(g.admins > 0 ? [`dont ${g.admins} admin${g.admins > 1 ? "s" : ""}`] : []),
            ]}
          />
        ))}
        {groups.length === 0 && <p className="text-sm text-muted-foreground">Aucun compte.</p>}
      </div>
    );
  }

  const s = signupStats(users);
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Stat label="Inscrits sur 7 jours" value={`${s.last7}`} color="var(--color-primary)" />
        <Stat label="Inscrits sur 30 jours" value={`${s.last30}`} />
        <Stat label="Inscrits ce mois-ci" value={`${s.thisMonth}`} />
        <Stat label="Jamais connectés depuis l'inscription" value={`${s.neverSignedIn}`} color={s.neverSignedIn > 0 ? "#B91C1C" : undefined} />
      </div>
      <div className="rounded-lg overflow-hidden" style={{ border: "1px solid rgba(0,0,0,0.06)" }}>
        <p className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide" style={{ background: "rgba(0,0,0,0.03)", color: "#949494" }}>
          Tous les inscrits, du plus récent au plus ancien
        </p>
        <ul className="divide-y" style={{ borderColor: "rgba(0,0,0,0.06)" }}>
          {byNewest(users).map((u) => (
            <AccountRow key={u.id} u={u} extra={`Inscrit le ${formatDate(u.createdAt)}`} />
          ))}
        </ul>
        {users.length === 0 && <p className="px-4 py-6 text-sm text-muted-foreground">Aucune inscription pour l&apos;instant.</p>}
      </div>
    </div>
  );
}
