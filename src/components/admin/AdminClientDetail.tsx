import { useState, type FormEvent, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { useAuth } from "@/hooks/useAuth";
import {
  useAddClientNote,
  useAdminClient,
  useAdminDeleteUser,
  useDeleteClientNote,
  useUpdateAdminClient,
  type AdminClientData,
} from "@/hooks/useAdminClient";
import type { AdminPlan } from "@/hooks/useAdminDashboard";
import { accountAge, auditLabel, daysUntil, fromDateInput, toDateInput } from "@/lib/adminClient";
import { formatDate, formatDateTime, formatMontant } from "@/lib/formatters";
import { PLAN_LABELS, PLAN_ORDER } from "@/lib/plan";
import { COUNTRIES, CURRENCIES } from "@/lib/preferences";
import { formatPhoneForDisplay, orderedCountries } from "@/lib/profileIdentity";

const BORDER = "rgba(16,185,129,0.3)";
const FIELD = "w-full rounded-lg border px-3 py-2 text-sm bg-transparent text-foreground";

const PAYMENT_STATUS: Record<string, string> = {
  paid: "Payé",
  pending: "En attente",
  failed: "Échoué",
  expired: "Expiré",
  cancelled: "Annulé",
};
const FREE_MONTH_SOURCE: Record<string, string> = {
  referral: "parrainage",
  guarantee: "garantie",
  admin: "geste commercial",
};
const REQUEST_STATUS: Record<string, string> = {
  en_attente: "En attente",
  validee: "Activée",
  refusee: "Refusée",
};

function Section({ title, icon, children }: { title: string; icon: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border p-4" style={{ borderColor: "rgba(0,0,0,0.08)" }}>
      <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground mb-3">
        <Icon i={icon} size={15} style={{ color: "var(--color-primary)" }} />
        {title}
      </h3>
      {children}
    </section>
  );
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm text-foreground break-words">{children}</dd>
    </div>
  );
}

function countryLabel(code: string | null) {
  if (!code) return "—";
  const c = COUNTRIES.find((x) => x.code === code);
  return c ? `${c.flag} ${c.label}` : code;
}

/** Formule actuelle + échéance, mise en avant en tête de fiche. */
function PlanSummary({ data }: { data: AdminClientData }) {
  const { profile } = data;
  const left = daysUntil(profile.plan_expires_at);
  const paid = profile.plan !== "free";
  const expired = paid && left !== null && left < 0;
  return (
    <div
      className="rounded-lg p-4 grid grid-cols-2 sm:grid-cols-4 gap-3"
      style={{ background: "rgba(16,185,129,0.08)", border: `1px solid ${BORDER}` }}
    >
      <Info label="Formule">
        <strong>{PLAN_LABELS[profile.plan] ?? profile.plan}</strong>
        {profile.founder_price_locked && <span className="block text-xs text-muted-foreground">Prix fondateur</span>}
      </Info>
      <Info label="Échéance">
        {paid && profile.plan_expires_at ? (
          <>
            {formatDate(profile.plan_expires_at)}
            <span className="block text-xs font-medium" style={{ color: expired ? "var(--color-danger)" : "var(--color-primary)" }}>
              {expired ? `Expirée depuis ${-(left ?? 0)} j` : `${left} j restants`}
            </span>
          </>
        ) : (
          "—"
        )}
      </Info>
      <Info label="Inscrit depuis">
        {accountAge(profile.created_at)}
        <span className="block text-xs text-muted-foreground">le {formatDate(profile.created_at)}</span>
      </Info>
      <Info label="Dernière connexion">{profile.last_sign_in_at ? formatDateTime(profile.last_sign_in_at) : "Jamais"}</Info>
    </div>
  );
}

function EditForm({ data, onDone }: { data: AdminClientData; onDone: () => void }) {
  const { profile } = data;
  const update = useUpdateAdminClient(profile.id);
  const [prenom, setPrenom] = useState(profile.prenom ?? "");
  const [nomFamille, setNomFamille] = useState(profile.nom_famille ?? "");
  const [pays, setPays] = useState(profile.pays ?? "");
  const [devise, setDevise] = useState(profile.devise);
  const [whatsapp, setWhatsapp] = useState(profile.whatsapp ?? "");
  const [plan, setPlan] = useState<AdminPlan>(profile.plan);
  const [expiry, setExpiry] = useState(toDateInput(profile.plan_expires_at));

  const plans: AdminPlan[] = PLAN_ORDER.includes(profile.plan) ? PLAN_ORDER : [...PLAN_ORDER, profile.plan];
  const currencies = CURRENCIES.some((c) => c.code === profile.devise)
    ? CURRENCIES
    : [...CURRENCIES, { code: profile.devise, label: profile.devise, flag: "" }];

  const submit = (e: FormEvent) => {
    e.preventDefault();
    update.mutate(
      { prenom, nomFamille, pays, devise, whatsapp, plan, planExpiresAt: plan === "free" ? null : fromDateInput(expiry) },
      { onSuccess: onDone },
    );
  };

  return (
    <form onSubmit={submit} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <label className="text-xs text-muted-foreground">
        Prénom
        <input value={prenom} onChange={(e) => setPrenom(e.target.value)} maxLength={60} autoComplete="off" className={FIELD} style={{ borderColor: BORDER }} />
      </label>
      <label className="text-xs text-muted-foreground">
        Nom
        <input value={nomFamille} onChange={(e) => setNomFamille(e.target.value)} maxLength={60} autoComplete="off" className={FIELD} style={{ borderColor: BORDER }} />
      </label>
      <label className="text-xs text-muted-foreground">
        Téléphone (format international, ex. +241…)
        <input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} maxLength={30} type="tel" inputMode="tel" className={FIELD} style={{ borderColor: BORDER }} />
      </label>
      <label className="text-xs text-muted-foreground">
        Pays
        <select value={pays} onChange={(e) => setPays(e.target.value)} className={FIELD} style={{ borderColor: BORDER }}>
          <option value="">Non renseigné</option>
          {orderedCountries().map((c) => (
            <option key={c.code} value={c.code}>{c.flag} {c.label}</option>
          ))}
          {pays && !COUNTRIES.some((c) => c.code === pays) && <option value={pays}>{pays}</option>}
        </select>
      </label>
      <label className="text-xs text-muted-foreground">
        Devise
        <select value={devise} onChange={(e) => setDevise(e.target.value)} className={FIELD} style={{ borderColor: BORDER }}>
          {currencies.map((c) => (
            <option key={c.code} value={c.code}>{c.code} — {c.label}</option>
          ))}
        </select>
      </label>
      <label className="text-xs text-muted-foreground">
        Formule
        <select value={plan} onChange={(e) => setPlan(e.target.value as AdminPlan)} className={FIELD} style={{ borderColor: BORDER }}>
          {plans.map((p) => (
            <option key={p} value={p}>{PLAN_LABELS[p] ?? p}</option>
          ))}
        </select>
      </label>
      <label className="text-xs text-muted-foreground">
        Échéance {plan === "free" && "(sans objet en Gratuit)"}
        <input
          type="date"
          value={plan === "free" ? "" : expiry}
          onChange={(e) => setExpiry(e.target.value)}
          disabled={plan === "free"}
          required={plan !== "free"}
          className={`${FIELD} disabled:opacity-50`}
          style={{ borderColor: BORDER }}
        />
      </label>
      {update.isError && <p className="sm:col-span-2 text-xs text-danger">{(update.error as Error).message}</p>}
      <div className="sm:col-span-2 flex gap-2 justify-end">
        <button type="button" onClick={onDone} className="px-4 py-2 rounded-lg text-sm font-medium text-muted-foreground">
          Annuler
        </button>
        <button
          type="submit"
          disabled={update.isPending}
          className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-60"
          style={{ background: "linear-gradient(135deg, var(--color-primary), var(--color-primary-dark))" }}
        >
          {update.isPending ? "Enregistrement…" : "Enregistrer"}
        </button>
      </div>
    </form>
  );
}

function Notes({ data }: { data: AdminClientData }) {
  const add = useAddClientNote(data.profile.id);
  const remove = useDeleteClientNote(data.profile.id);
  const [note, setNote] = useState("");

  return (
    <div className="space-y-3">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (note.trim()) add.mutate(note.trim(), { onSuccess: () => setNote("") });
        }}
      >
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={2000}
          placeholder="Ajouter une note de suivi (appel, relance…)"
          aria-label="Nouvelle note"
          className={FIELD}
          style={{ borderColor: BORDER }}
        />
        <button
          type="submit"
          disabled={add.isPending || !note.trim()}
          className="px-3 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-50 flex-shrink-0"
          style={{ background: "linear-gradient(135deg, var(--color-primary), var(--color-primary-dark))" }}
        >
          Ajouter
        </button>
      </form>
      {(add.isError || remove.isError) && (
        <p className="text-xs text-danger">{((add.error ?? remove.error) as Error).message}</p>
      )}
      {data.notes.length === 0 ? (
        <p className="text-xs text-muted-foreground">Aucune note pour l&apos;instant.</p>
      ) : (
        <ul className="space-y-2">
          {data.notes.map((n) => (
            <li key={n.id} className="flex items-start gap-2 rounded-lg p-3" style={{ background: "rgba(0,0,0,0.03)" }}>
              <div className="flex-1 min-w-0">
                <p className="text-sm text-foreground whitespace-pre-wrap break-words">{n.note}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {formatDateTime(n.created_at)}
                  {n.admin ? ` · ${n.admin}` : ""}
                </p>
              </div>
              <button
                type="button"
                aria-label="Supprimer la note"
                onClick={() => remove.mutate(n.id)}
                disabled={remove.isPending}
                className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 text-muted-foreground"
              >
                <Icon i="trash-2" size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function DeleteZone({ data, onDeleted }: { data: AdminClientData; onDeleted: () => void }) {
  const { user } = useAuth();
  const del = useAdminDeleteUser();
  const [confirm, setConfirm] = useState("");
  const { profile } = data;
  const blocked = profile.is_admin || profile.id === user?.id;
  const matches = !!profile.email && confirm.trim().toLowerCase() === profile.email.toLowerCase();

  if (blocked) {
    return <p className="text-xs text-muted-foreground">Un compte administrateur ne peut pas être supprimé depuis cette fiche.</p>;
  }

  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (matches) del.mutate({ userId: profile.id, confirmEmail: confirm.trim() }, { onSuccess: onDeleted });
      }}
    >
      <p className="text-xs text-foreground">
        Suppression <strong>définitive</strong> du compte et de toutes ses données (budget, objectifs, paiements, notes).
        Tapez l&apos;email du client pour confirmer :
      </p>
      <input
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        placeholder={profile.email ?? ""}
        aria-label="Email du client pour confirmer"
        autoComplete="off"
        className={FIELD}
        style={{ borderColor: "rgba(239,68,68,0.35)" }}
      />
      {del.isError && <p className="text-xs text-danger">{(del.error as Error).message}</p>}
      <button
        type="submit"
        disabled={!matches || del.isPending}
        className="px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-50"
        style={{ background: "linear-gradient(135deg, var(--accent-danger-from), var(--accent-danger-to))" }}
      >
        {del.isPending ? "Suppression…" : "Supprimer définitivement"}
      </button>
    </form>
  );
}

/** Contenu de la fiche client, affiché dans AdminDetailModal. */
export function AdminClientDetail({ userId, onClose }: { userId: string; onClose: () => void }) {
  const { data, isLoading, isError, error } = useAdminClient(userId);
  const [editing, setEditing] = useState(false);

  if (isLoading) return <p className="text-sm text-muted-foreground">Chargement de la fiche…</p>;
  if (isError || !data) {
    return <p className="text-sm text-danger">Fiche indisponible : {(error as Error | null)?.message ?? "réessayez plus tard."}</p>;
  }

  const { profile, activity } = data;

  return (
    <div className="space-y-4">
      <PlanSummary data={data} />

      <Section title="Identité" icon="user">
        {editing ? (
          <EditForm data={data} onDone={() => setEditing(false)} />
        ) : (
          <>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Info label="Prénom">{profile.prenom || "—"}</Info>
              <Info label="Nom">{profile.nom_famille || (profile.prenom ? "—" : profile.nom || "Sans nom")}</Info>
              <Info label="Email">
                {profile.email ?? "—"}
                <span className="block text-xs text-muted-foreground">
                  {profile.email_confirmed_at ? "Email confirmé" : "Email non confirmé"}
                </span>
              </Info>
              <Info label="Pays">{countryLabel(profile.pays)}</Info>
              <Info label="Devise">{profile.devise}</Info>
              <Info label="Téléphone (usage interne)">
                {profile.whatsapp ? (
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="tabular-nums">{formatPhoneForDisplay(profile.whatsapp)}</span>
                    <a
                      href={`https://wa.me/${profile.whatsapp.replace(/[^0-9]/g, "")}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium text-white"
                      style={{ background: "#25D366" }}
                    >
                      <Icon i="message-circle" size={12} />
                      WhatsApp
                    </a>
                  </span>
                ) : (
                  "—"
                )}
              </Info>
              <Info label="CGU acceptées">{profile.terms_accepted_at ? formatDateTime(profile.terms_accepted_at) : "Pas encore"}</Info>
              <Info label="Parrainage">
                {data.referral.referred_by ? `Parrainé par ${data.referral.referred_by}` : "Inscription directe"}
                <span className="block text-xs text-muted-foreground">{data.referral.referrals} filleul(s)</span>
              </Info>
            </dl>
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="mt-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium text-foreground"
              style={{ borderColor: BORDER }}
            >
              <Icon i="edit-2" size={14} style={{ color: "var(--color-primary)" }} />
              Modifier la fiche et la formule
            </button>
          </>
        )}
      </Section>

      <Section title="Activité" icon="bar-chart-2">
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Info label="Revenus saisis">{activity.incomes}</Info>
          <Info label="Dépenses saisies">{activity.expenses}</Info>
          <Info label="Objectifs">{activity.goals}</Info>
          <Info label="Questions à l'IA">{activity.ai_questions}</Info>
          <Info label="Dernier revenu">{activity.last_income_at ? formatDate(activity.last_income_at) : "—"}</Info>
          <Info label="Dernière dépense">{activity.last_expense_at ? formatDate(activity.last_expense_at) : "—"}</Info>
        </dl>
      </Section>

      <Section title="Paiements et demandes" icon="credit-card">
        {data.payments.length === 0 && data.upgrade_requests.length === 0 && data.free_months.length === 0 ? (
          <p className="text-xs text-muted-foreground">Aucun paiement ni demande.</p>
        ) : (
          <ul className="space-y-2 text-sm">
            {data.payments.map((p) => (
              <li key={p.id} className="flex flex-wrap justify-between gap-x-3">
                <span className="text-foreground">
                  {PLAN_LABELS[p.plan] ?? p.plan} · {p.months} mois · {formatMontant(p.amount_xaf, "FCFA")}
                  {p.offer_code ? ` · offre ${p.offer_code}` : ""}
                </span>
                <span className="text-xs text-muted-foreground">
                  {PAYMENT_STATUS[p.status] ?? p.status} · {formatDate(p.paid_at ?? p.created_at)}
                </span>
              </li>
            ))}
            {data.upgrade_requests.map((r) => (
              <li key={r.id} className="flex flex-wrap justify-between gap-x-3">
                <span className="text-foreground">
                  Demande {PLAN_LABELS[r.requested_plan] ?? r.requested_plan} ({r.billing_period === "yearly" ? "annuel" : "mensuel"})
                </span>
                <span className="text-xs text-muted-foreground">
                  {REQUEST_STATUS[r.status] ?? r.status} · {formatDate(r.created_at)}
                </span>
              </li>
            ))}
            {data.free_months.map((f) => (
              <li key={f.id} className="flex flex-wrap justify-between gap-x-3">
                <span className="text-foreground">Mois offert ({FREE_MONTH_SOURCE[f.source] ?? f.source}){f.reason ? ` — ${f.reason}` : ""}</span>
                <span className="text-xs text-muted-foreground">
                  {f.applied_at ? `Appliqué le ${formatDate(f.applied_at)}` : "À appliquer"} · {formatDate(f.created_at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Notes de suivi" icon="message-circle">
        <Notes data={data} />
      </Section>

      {data.audit.length > 0 && (
        <Section title="Historique administrateur" icon="clock">
          <ul className="space-y-1.5 text-sm">
            {data.audit.map((a, i) => (
              <li key={`${a.created_at}-${i}`} className="flex flex-wrap justify-between gap-x-3">
                <span className="text-foreground">{auditLabel(a.action, profile.id)}</span>
                <span className="text-xs text-muted-foreground">
                  {formatDateTime(a.created_at)}
                  {a.admin ? ` · ${a.admin}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="Supprimer le compte" icon="trash-2">
        <DeleteZone data={data} onDeleted={onClose} />
      </Section>
    </div>
  );
}
