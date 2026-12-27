import { lazy, Suspense, useMemo, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { formatMontant, formatDate } from "@/lib/formatters";
import { useAdminDashboard, type AdminPlan, type AdminUserRow } from "@/hooks/useAdminDashboard";
import { PlanBadge } from "@/components/admin/AdminBadges";
import { filterAccounts, paginateAccounts } from "@/lib/adminAccountSearch";
import { formatPhoneForDisplay } from "@/lib/profileIdentity";
import { AdminDetailModal } from "@/components/admin/AdminDetailModal";
import { AdminAccountsDetail, type AccountsDetailMode } from "@/components/admin/AdminAccountsDetail";
import { AdminGoalsDetail } from "@/components/admin/AdminGoalsDetail";
import { AdminBreakdownDetail, type BreakdownMode } from "@/components/admin/AdminBreakdownDetail";
import { AdminUpgradeRequests } from "@/components/admin/AdminUpgradeRequests";
import { GrantFreeMonthButton } from "@/components/admin/GrantFreeMonthButton";
import { AdminClientDetail } from "@/components/admin/AdminClientDetail";
import { AdminAiCosts } from "@/components/admin/AdminAiCosts";
import { AdminBetaFeedback } from "@/components/admin/AdminBetaFeedback";
import { PLAN_LABELS } from "@/lib/plan";
import {
  REVENUE_COLOR,
  SubscriptionRevenueCard,
  SubscriptionRevenueDetail,
} from "@/components/admin/AdminSubscriptionRevenue";
import { useSubscriptionRevenue } from "@/hooks/useSubscriptionRevenue";

// Tableau de pilotage chargé à la demande : ses graphiques SVG et calculs ne
// pèsent pas sur le reste de la page Admin.
const AdminPilotage = lazy(() => import("@/components/admin/pilotage/AdminPilotage"));

type ActiveModal = AccountsDetailMode | BreakdownMode | "objectifs" | "abonnements" | null;

const NO_USERS: AdminUserRow[] = [];

const BREAKDOWN_MODALS: Record<BreakdownMode, { icon: string; color: string; title: string; subtitle: string }> = {
  devise: { icon: "globe", color: "var(--color-secondary)", title: "Répartition par devise", subtitle: "Comptes, activité et montants du mois pour chaque devise" },
  offre: { icon: "shield", color: "#7C3AED", title: "Répartition par offre", subtitle: "Comptes, activité et usage pour chaque offre" },
  inscrits: { icon: "users", color: "var(--color-primary)", title: "Inscriptions", subtitle: "Rythme des inscriptions et détail de chaque compte" },
};
const isBreakdown = (m: ActiveModal): m is BreakdownMode => m === "devise" || m === "offre" || m === "inscrits";

/** Ouvre la fiche client (infos, formule, suivi, modification, suppression). */
function ClientFileButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Fiche client de ${label}`}
      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white whitespace-nowrap"
      style={{ background: "linear-gradient(135deg, var(--color-primary), var(--color-primary-dark))" }}
    >
      <Icon i="user" size={14} />
      Fiche
    </button>
  );
}

/** Carte statistique cliquable : ouvre le détail correspondant. */
function StatCardButton({ onClick, label, children }: { onClick: () => void; label: string; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="text-left h-full group">
      <GlassCard className="p-6 h-full transition-transform group-hover:-translate-y-0.5 group-hover:shadow-md cursor-pointer">
        {children}
        <p className="mt-4 text-xs font-medium flex items-center gap-1" style={{ color: "var(--accent-text)" }}>
          Voir le détail <Icon i="chevron-right" size={12} />
        </p>
      </GlassCard>
    </button>
  );
}

const monthLabel = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric" }).format(new Date());

function GlassCard({ children, className = "", id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <div
      id={id}
      className={`rounded-lg ${className}`}
      style={{
        background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.58)",
        backdropFilter: "blur(32px)",
        WebkitBackdropFilter: "blur(32px)",
        border: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.75)",
        boxShadow: "0 8px 32px rgba(120,120,180,0.09)",
      }}
    >
      {children}
    </div>
  );
}

function initials(nom: string | null, email: string | null) {
  const source = nom || email || "?";
  return source.charAt(0).toUpperCase();
}

function UserIdentity({ u }: { u: AdminUserRow }) {
  return (
    <div className="flex items-center gap-3 min-w-0">
      <div
        className="w-8 h-8 rounded-full flex items-center justify-center text-white text-sm font-semibold flex-shrink-0"
        style={{ background: "linear-gradient(135deg, var(--color-primary), var(--color-secondary))" }}
      >
        {initials(u.nom, u.email)}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-foreground truncate">{u.nom || "Sans nom"}</p>
        <p className="text-xs text-muted-foreground truncate">{u.email}</p>
        {u.whatsapp && <p className="text-xs text-muted-foreground truncate">{formatPhoneForDisplay(u.whatsapp)}</p>}
      </div>
      <span className="text-xs font-medium text-muted-foreground flex-shrink-0 lg:hidden">{u.devise}</span>
      {u.isAdmin && (
        <span
          className="text-xs font-medium px-2 py-0.5 rounded-full flex-shrink-0"
          style={{ background: "rgba(124,58,237,0.12)", color: "#7C3AED" }}
        >
          Admin
        </span>
      )}
    </div>
  );
}

export default function AdminPage() {
  const { data, isLoading, error } = useAdminDashboard();
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [clientId, setClientId] = useState<string | null>(null);
  // « Tous les comptes » : recherche (nom, e-mail, offre, téléphone), filtre
  // d'offre et pagination par lots de 10.
  const [accountQuery, setAccountQuery] = useState("");
  const [accountPlan, setAccountPlan] = useState<AdminPlan | "all">("all");
  const [accountPage, setAccountPage] = useState(1);
  const filteredAccounts = useMemo(
    () => filterAccounts(data?.users ?? NO_USERS, accountQuery, accountPlan),
    [data?.users, accountQuery, accountPlan]
  );
  const accounts = paginateAccounts(filteredAccounts, accountPage);
  const subscriptionRevenue = useSubscriptionRevenue(data?.users ?? NO_USERS, data?.adminIds);

  return (
    <div>
      <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
        <div className="flex items-center gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{ background: "linear-gradient(135deg, #7C3AED, #4F46E5)", boxShadow: "0 4px 16px rgba(124,58,237,0.3)" }}
          >
            <Icon i="shield" size={18} style={{ color: "white" }} />
          </div>
          <div>
            <h1 className="text-xl md:text-2xl font-headings font-semibold text-foreground">Panneau d&apos;administration</h1>
            <p className="text-sm text-muted-foreground mt-0.5 capitalize">Vue globale · {monthLabel}</p>
          </div>
        </div>
        <div
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium"
          style={{ background: "rgba(124,58,237,0.1)", border: "1px solid rgba(124,58,237,0.2)", color: "#7C3AED" }}
        >
          <Icon i="shield" size={14} />
          Administrateur
        </div>
      </div>

      <Suspense fallback={<p className="text-sm text-muted-foreground mb-8">Chargement du pilotage…</p>}>
        <AdminPilotage onOpenClient={setClientId} />
      </Suspense>

      {clientId && (() => {
        const u = data?.users.find((x) => x.id === clientId);
        return (
          <AdminDetailModal
            icon="user"
            color="var(--color-primary)"
            title={u ? u.nom || u.email || "Fiche client" : "Fiche client"}
            subtitle={u?.email ?? "Suivi du client"}
            onClose={() => setClientId(null)}
          >
            <AdminClientDetail userId={clientId} onClose={() => setClientId(null)} />
          </AdminDetailModal>
        );
      })()}

      {error && (
        <GlassCard className="p-6 mb-6">
          <p className="text-sm" style={{ color: "#EF4444" }}>
            {(error as Error).message || "Impossible de charger les données administrateur."}
          </p>
        </GlassCard>
      )}

      {isLoading && <p className="text-sm text-muted-foreground">Chargement…</p>}

      {data && (
        <>
          {/* KPIs */}
          <div id="vue-ensemble" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-6">
            <button
              type="button"
              onClick={() => setActiveModal("abonnements")}
              aria-label="Voir le détail du chiffre d'affaires des abonnements"
              className="text-left col-span-2"
            >
              <GlassCard className="p-4 h-full transition-transform hover:-translate-y-0.5 hover:shadow-md cursor-pointer">
                <SubscriptionRevenueCard {...subscriptionRevenue} />
              </GlassCard>
            </button>
            {[
              { icon: "users", label: "Comptes totaux", value: `${data.kpis.totalComptes}`, color: "var(--color-secondary)", modal: "comptes" as const },
              { icon: "trending-up", label: "Revenus agrégés (mois)", value: formatMontant(data.kpis.totalRevenusMois), color: "var(--color-primary)", modal: "revenus" as const },
              { icon: "credit-card", label: "Dépenses agrégées (mois)", value: formatMontant(data.kpis.totalDepensesMois), color: "#F59E0B", modal: "depenses" as const },
              { icon: "bot", label: "Messages IA (mois)", value: `${data.kpis.totalMessagesIaMois}`, color: "#A855F7", modal: "messages" as const },
              { icon: "target", label: "Objectifs (atteints)", value: `${data.kpis.totalObjectifs} (${data.kpis.objectifsAtteints})`, color: "#EC4899", modal: "objectifs" as const },
              { icon: "sparkles", label: "Tokens Iwadu (total)", value: data.kpis.totalTokensIa.toLocaleString("fr-FR"), color: "#0EA5E9", modal: "tokens" as const },
            ].map((kpi) => (
              <button
                key={kpi.label}
                type="button"
                onClick={() => setActiveModal(kpi.modal)}
                className="text-left"
              >
                <GlassCard className="p-4 h-full transition-transform hover:-translate-y-0.5 hover:shadow-md cursor-pointer">
                  <div className="flex items-center justify-between mb-3">
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center"
                      style={{ background: `${kpi.color}18`, border: `1px solid ${kpi.color}30` }}
                    >
                      <Icon i={kpi.icon} size={16} style={{ color: kpi.color }} />
                    </div>
                    <Icon i="chevron-right" size={14} style={{ color: "#B0B0C0" }} />
                  </div>
                  <p className="text-base sm:text-lg font-semibold text-foreground font-headings leading-tight break-words">{kpi.value}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{kpi.label}</p>
                </GlassCard>
              </button>
            ))}
          </div>

          {activeModal === "abonnements" && (
            <AdminDetailModal
              icon="repeat"
              color={REVENUE_COLOR}
              title="Chiffre d'affaires des abonnements"
              subtitle="MRR, ARR et détail par formule en cours"
              onClose={() => setActiveModal(null)}
            >
              {subscriptionRevenue.revenue ? (
                <SubscriptionRevenueDetail revenue={subscriptionRevenue.revenue} users={data.users} />
              ) : (
                <p className="text-sm text-muted-foreground">
                  {subscriptionRevenue.error ? "Impossible de charger les paiements." : "Chargement…"}
                </p>
              )}
            </AdminDetailModal>
          )}

          {isBreakdown(activeModal) && (
            <AdminDetailModal {...BREAKDOWN_MODALS[activeModal]} onClose={() => setActiveModal(null)}>
              <AdminBreakdownDetail users={data.users} mode={activeModal} />
            </AdminDetailModal>
          )}

          {activeModal && activeModal !== "objectifs" && activeModal !== "abonnements" && !isBreakdown(activeModal) && (
            <AdminDetailModal
              icon={
                activeModal === "comptes"
                  ? "users"
                  : activeModal === "revenus"
                  ? "trending-up"
                  : activeModal === "depenses"
                  ? "credit-card"
                  : activeModal === "tokens"
                  ? "sparkles"
                  : "bot"
              }
              color={
                activeModal === "comptes"
                  ? "var(--color-secondary)"
                  : activeModal === "revenus"
                  ? "var(--color-primary)"
                  : activeModal === "depenses"
                  ? "#F59E0B"
                  : activeModal === "tokens"
                  ? "#0EA5E9"
                  : "#A855F7"
              }
              title={
                activeModal === "comptes"
                  ? "Tous les comptes"
                  : activeModal === "revenus"
                  ? "Revenus agrégés du mois"
                  : activeModal === "depenses"
                  ? "Dépenses agrégées du mois"
                  : activeModal === "tokens"
                  ? "Tokens Iwadu (total)"
                  : "Messages IA du mois"
              }
              subtitle={
                activeModal === "comptes"
                  ? "Identité, pays, statut et offre de chaque compte"
                  : activeModal === "revenus"
                  ? "Répartition des revenus déclarés par compte"
                  : activeModal === "depenses"
                  ? "Répartition des dépenses par compte, avec ratio de risque"
                  : activeModal === "tokens"
                  ? "Consommation de tokens DeepSeek par compte, toutes périodes confondues"
                  : "Utilisation du conseiller IA par compte"
              }
              onClose={() => setActiveModal(null)}
            >
              <AdminAccountsDetail users={data.users} mode={activeModal} />
            </AdminDetailModal>
          )}

          {activeModal === "objectifs" && (
            <AdminDetailModal
              icon="target"
              color="#EC4899"
              title="Objectifs financiers"
              subtitle="Progression de chaque objectif, tous comptes confondus"
              onClose={() => setActiveModal(null)}
            >
              <AdminGoalsDetail goals={data.goalsDetail ?? []} />
            </AdminDetailModal>
          )}

          {/* Demandes de formule à traiter */}
          <GlassCard id="demandes" className="overflow-hidden mb-5">
            <div className="px-6 py-4 border-b" style={{ borderColor: "rgba(0,0,0,0.08)" }}>
              <p className="text-sm font-semibold text-foreground">
                Demandes de formule en attente ({data.upgradeRequests?.length ?? 0})
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Activez une formule seulement après avoir reçu le paiement (Mobile Money).
              </p>
            </div>
            <AdminUpgradeRequests requests={data.upgradeRequests ?? []} />
          </GlassCard>

          <GlassCard id="avis" className="overflow-hidden mb-5">
            <AdminBetaFeedback />
          </GlassCard>

          {/* Users table */}
          <GlassCard id="comptes" className="overflow-hidden mb-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-6 py-4 border-b" style={{ borderColor: "rgba(0,0,0,0.08)" }}>
              <div>
                <p className="text-sm font-semibold text-foreground">Tous les comptes</p>
                <p className="text-xs text-muted-foreground mt-0.5">Revenus, dépenses et activité IA du mois en cours</p>
              </div>
              {data.users.length > 0 && (
                <div className="flex flex-col sm:flex-row gap-2 lg:w-[30rem]">
                  <label className="relative flex-1">
                    <span className="sr-only">Rechercher un compte</span>
                    <Icon i="search" size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
                    <input
                      type="search"
                      value={accountQuery}
                      onChange={(e) => {
                        setAccountQuery(e.target.value);
                        setAccountPage(1);
                      }}
                      placeholder="Nom, e-mail, offre ou téléphone"
                      className="w-full rounded-lg pl-9 pr-3 py-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
                      style={{ background: "var(--color-surface, #fff)", border: "1px solid rgba(0,0,0,0.10)" }}
                    />
                  </label>
                  <label className="sm:w-40">
                    <span className="sr-only">Filtrer par offre</span>
                    <select
                      value={accountPlan}
                      onChange={(e) => {
                        setAccountPlan(e.target.value as AdminPlan | "all");
                        setAccountPage(1);
                      }}
                      className="w-full rounded-lg px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40"
                      style={{ background: "var(--color-surface, #fff)", border: "1px solid rgba(0,0,0,0.10)" }}
                    >
                      <option value="all">Toutes les offres</option>
                      {(Object.keys(PLAN_LABELS) as AdminPlan[]).map((p) => (
                        <option key={p} value={p}>
                          {PLAN_LABELS[p]}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              )}
            </div>

            {data.users.length === 0 ? (
              <p className="px-6 py-6 text-sm text-muted-foreground">Aucun compte pour l&apos;instant.</p>
            ) : accounts.total === 0 ? (
              <div className="px-6 py-6 text-sm text-muted-foreground">
                Aucun compte ne correspond à cette recherche.{" "}
                <button
                  type="button"
                  className="font-medium underline text-foreground"
                  onClick={() => {
                    setAccountQuery("");
                    setAccountPlan("all");
                    setAccountPage(1);
                  }}
                >
                  Effacer les filtres
                </button>
              </div>
            ) : (
              <>
                {/* Mobile d'abord : une carte par compte, sans défilement horizontal. */}
                <ul className="lg:hidden divide-y" style={{ borderColor: "rgba(0,0,0,0.06)" }}>
                  {accounts.items.map((u) => (
                    <li key={u.id} className="px-4 py-4">
                      <UserIdentity u={u} />
                      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 mt-3 text-xs">
                        <div>
                          <dt className="text-muted-foreground">Revenus</dt>
                          <dd className="text-sm font-semibold" style={{ color: "var(--color-primary)" }}>{formatMontant(u.revenusMois, u.devise)}</dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">Dépenses</dt>
                          <dd className="text-sm font-semibold" style={{ color: "#EF4444" }}>{formatMontant(u.depensesMois, u.devise)}</dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">Msg. IA · Objectifs</dt>
                          <dd className="text-sm text-foreground">{u.messagesIaMois} · {u.objectifs}</dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">Offre</dt>
                          <dd className="mt-0.5"><PlanBadge plan={u.plan} /></dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">Inscription</dt>
                          <dd className="text-sm text-foreground whitespace-nowrap">{formatDate(u.createdAt)}</dd>
                        </div>
                      </dl>
                      <div className="mt-3 flex flex-wrap items-start gap-2">
                        <ClientFileButton onClick={() => setClientId(u.id)} label={u.nom || u.email || "ce compte"} />
                        <GrantFreeMonthButton userId={u.id} label={u.nom || u.email || "ce compte"} />
                      </div>
                    </li>
                  ))}
                </ul>

                {/* Écran large : tableau. */}
                {/* La devise figure dans chaque montant ; défilement horizontal en secours. */}
                <div className="hidden lg:block overflow-x-auto">
                <table className="w-full min-w-[900px] text-sm">
                  <thead>
                    <tr
                      className="text-xs font-semibold uppercase tracking-wide whitespace-nowrap"
                      style={{ background: "rgba(0,0,0,0.03)", borderBottom: "1px solid rgba(0,0,0,0.06)", color: "#949494" }}
                    >
                      <th scope="col" className="px-6 py-3 text-left">Utilisateur</th>
                      <th scope="col" className="px-3 py-3 text-left">Offre</th>
                      <th scope="col" className="px-3 py-3 text-right">Revenus</th>
                      <th scope="col" className="px-3 py-3 text-right">Dépenses</th>
                      <th scope="col" className="px-3 py-3 text-right">Msg. IA</th>
                      <th scope="col" className="px-3 py-3 text-right">Objectifs</th>
                      <th scope="col" className="px-3 py-3 text-left">Inscription</th>
                      <th scope="col" className="px-6 py-3 text-right">Suivi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {accounts.items.map((u) => (
                      <tr key={u.id} style={{ borderTop: "1px solid rgba(0,0,0,0.06)" }}>
                        <td className="px-6 py-3 max-w-0 w-full min-w-[230px]"><UserIdentity u={u} /></td>
                        <td className="px-3 py-3"><PlanBadge plan={u.plan} /></td>
                        <td className="px-3 py-3 text-right font-semibold whitespace-nowrap" style={{ color: "var(--color-primary)" }}>{formatMontant(u.revenusMois, u.devise)}</td>
                        <td className="px-3 py-3 text-right font-semibold whitespace-nowrap" style={{ color: "#EF4444" }}>{formatMontant(u.depensesMois, u.devise)}</td>
                        <td className="px-3 py-3 text-right text-muted-foreground">{u.messagesIaMois}</td>
                        <td className="px-3 py-3 text-right text-muted-foreground">{u.objectifs}</td>
                        <td className="px-3 py-3 text-xs text-muted-foreground whitespace-nowrap">{formatDate(u.createdAt)}</td>
                        <td className="px-6 py-3 text-right align-top">
                          <div className="flex flex-col items-end gap-1.5">
                            <ClientFileButton onClick={() => setClientId(u.id)} label={u.nom || u.email || "ce compte"} />
                            <GrantFreeMonthButton userId={u.id} label={u.nom || u.email || "ce compte"} />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>

                <nav
                  aria-label="Pages des comptes"
                  className="flex flex-wrap items-center justify-between gap-3 px-6 py-3 border-t text-xs text-muted-foreground"
                  style={{ borderColor: "rgba(0,0,0,0.06)" }}
                >
                  <p aria-live="polite">
                    Comptes {accounts.from} à {accounts.to} sur {accounts.total}
                    {accounts.total !== data.users.length && ` (filtrés parmi ${data.users.length})`}
                  </p>
                  {accounts.pageCount > 1 && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setAccountPage(accounts.page - 1)}
                        disabled={accounts.page <= 1}
                        className="rounded-lg px-3 py-1.5 font-medium text-foreground disabled:opacity-40 disabled:cursor-not-allowed"
                        style={{ border: "1px solid rgba(0,0,0,0.10)" }}
                      >
                        Précédent
                      </button>
                      <span>
                        Page {accounts.page} sur {accounts.pageCount}
                      </span>
                      <button
                        type="button"
                        onClick={() => setAccountPage(accounts.page + 1)}
                        disabled={accounts.page >= accounts.pageCount}
                        className="rounded-lg px-3 py-1.5 font-medium text-foreground disabled:opacity-40 disabled:cursor-not-allowed"
                        style={{ border: "1px solid rgba(0,0,0,0.10)" }}
                      >
                        Suivant
                      </button>
                    </div>
                  )}
                </nav>
              </>
            )}
          </GlassCard>

          {data.aiCosts && (
            <GlassCard id="cout-ia" className="mb-5">
              <AdminAiCosts costs={data.aiCosts} />
            </GlassCard>
          )}

          {/* Bottom row */}
          <div id="statistiques" className="grid grid-cols-1 lg:grid-cols-4 gap-5">
            <StatCardButton onClick={() => setActiveModal("devise")} label="Voir le détail par devise">
              <div className="flex items-center gap-2 mb-4">
                <Icon i="globe" size={16} style={{ color: "var(--color-secondary)" }} />
                <p className="text-sm font-semibold text-foreground">Répartition par devise</p>
              </div>
              <div className="space-y-3">
                {data.deviseBreakdown.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Aucune donnée.</p>
                ) : (
                  data.deviseBreakdown.map((d) => {
                    const pct = data.kpis.totalComptes > 0 ? Math.round((d.count / data.kpis.totalComptes) * 100) : 0;
                    return (
                      <div key={d.devise}>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-medium text-foreground">{d.devise}</span>
                          <span className="text-xs font-semibold" style={{ color: "var(--color-secondary)" }}>{d.count} compte{d.count > 1 ? "s" : ""}</span>
                        </div>
                        <div style={{ height: "5px", background: "rgba(59,130,246,0.12)", borderRadius: "3px", overflow: "hidden" }}>
                          <div style={{ height: "100%", background: "var(--color-secondary)", borderRadius: "3px", width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </StatCardButton>

            <StatCardButton onClick={() => setActiveModal("offre")} label="Voir le détail par offre">
              <div className="flex items-center gap-2 mb-4">
                <Icon i="shield" size={16} style={{ color: "#7C3AED" }} />
                <p className="text-sm font-semibold text-foreground">Répartition par offre</p>
              </div>
              <div className="space-y-3">
                {data.planBreakdown.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Aucune donnée.</p>
                ) : (
                  data.planBreakdown.map((p) => {
                    const pct = data.kpis.totalComptes > 0 ? Math.round((p.count / data.kpis.totalComptes) * 100) : 0;
                    return (
                      <div key={p.plan}>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-medium text-foreground">{PLAN_LABELS[p.plan] ?? p.plan}</span>
                          <span className="text-xs font-semibold" style={{ color: "#7C3AED" }}>{p.count} compte{p.count > 1 ? "s" : ""}</span>
                        </div>
                        <div style={{ height: "5px", background: "rgba(124,58,237,0.12)", borderRadius: "3px", overflow: "hidden" }}>
                          <div style={{ height: "100%", background: "#7C3AED", borderRadius: "3px", width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </StatCardButton>

            <StatCardButton onClick={() => setActiveModal("inscrits")} label="Voir toutes les inscriptions">
              <div className="flex items-center gap-2 mb-4">
                <Icon i="users" size={16} style={{ color: "var(--color-primary)" }} />
                <p className="text-sm font-semibold text-foreground">Derniers inscrits</p>
              </div>
              <div className="space-y-3">
                {data.recentSignups.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Aucune inscription pour l&apos;instant.</p>
                ) : (
                  data.recentSignups.map((u) => (
                    <div key={u.id} className="flex items-center gap-2.5">
                      <div
                        className="w-6 h-6 rounded-full flex items-center justify-center text-white text-xs font-semibold flex-shrink-0"
                        style={{ background: "linear-gradient(135deg, var(--color-primary), var(--color-secondary))" }}
                      >
                        {initials(u.nom, u.email)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-foreground truncate">{u.nom || u.email}</p>
                      </div>
                      <p className="text-xs text-muted-foreground flex-shrink-0">{formatDate(u.createdAt)}</p>
                    </div>
                  ))
                )}
              </div>
            </StatCardButton>

            <StatCardButton onClick={() => setActiveModal("objectifs")} label="Voir le détail des objectifs">
              <div className="flex items-center gap-2 mb-4">
                <Icon i="target" size={16} style={{ color: "#EC4899" }} />
                <p className="text-sm font-semibold text-foreground">Objectifs financiers</p>
              </div>
              <div className="flex flex-col gap-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Objectifs créés (tous comptes)</span>
                  <span className="text-sm font-semibold text-foreground">{data.kpis.totalObjectifs}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Objectifs atteints</span>
                  <span className="text-sm font-semibold" style={{ color: "var(--color-primary)" }}>{data.kpis.objectifsAtteints}</span>
                </div>
                <div style={{ height: "5px", background: "rgba(236,72,153,0.12)", borderRadius: "3px", overflow: "hidden" }}>
                  <div
                    style={{
                      height: "100%",
                      background: "#EC4899",
                      borderRadius: "3px",
                      width: `${data.kpis.totalObjectifs > 0 ? Math.round((data.kpis.objectifsAtteints / data.kpis.totalObjectifs) * 100) : 0}%`,
                    }}
                  />
                </div>
              </div>
            </StatCardButton>
          </div>
        </>
      )}
    </div>
  );
}
