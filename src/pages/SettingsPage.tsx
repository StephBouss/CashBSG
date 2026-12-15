import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { ReferralSection } from "@/components/growth/ReferralSection";
import { useAuth } from "@/hooks/useAuth";
import { useProfile, updateProfileName, updateProfileWhatsapp, useUpdateProfilePreferences, useSetAiConsent } from "@/hooks/useProfile";
import { useTheme, THEMES } from "@/hooks/useTheme";
import { deleteAccount } from "@/hooks/useDeleteAccount";
import { exportMyDataJson, exportMyTransactionsCsv } from "@/lib/dataExport";
import { findPlanEntry, usePlanCatalog } from "@/hooks/usePlanCatalog";
import { canExport, effectivePlan } from "@/lib/plan";
import { LANGUAGES, COUNTRIES, CURRENCIES } from "@/lib/preferences";
import type { CountryOption, CurrencyOption, LanguageOption } from "@/lib/preferences";
import { PageHeader } from "@/components/ui/PageHeader";

function SettingsSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div
      className="rounded-2xl p-6"
      style={{
        background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.6)",
        backdropFilter: "blur(20px)",
        border: "1px solid rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.8)",
        boxShadow: "0 12px 40px rgba(120,120,180,0.12)",
      }}
    >
      <h2 className="text-lg font-headings font-semibold text-foreground mb-5">{title}</h2>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function SettingsRow({
  icon,
  label,
  desc,
  badge,
  onClick,
  danger,
}: {
  icon: string;
  label: string;
  desc: string;
  badge?: string;
  onClick?: () => void;
  danger?: boolean;
}) {
  const color = danger ? "#EF4444" : "var(--color-primary)";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className="w-full flex items-center justify-between p-4 rounded-lg border text-left transition disabled:cursor-default"
      style={{
        borderColor: danger ? "rgba(239,68,68,0.3)" : "rgba(16,185,129,0.15)",
        background: danger ? "rgba(239,68,68,0.05)" : "rgba(16,185,129,0.02)",
      }}
    >
      <div className="flex items-center gap-4">
        <Icon i={icon} size={20} style={{ color }} />
        <div>
          <p className="text-sm font-medium" style={{ color: danger ? color : "var(--color-foreground)" }}>
            {label}
          </p>
          <p className="text-xs text-muted-foreground mt-0.5">{desc}</p>
        </div>
      </div>
      {badge ? (
        <span className="text-xs font-medium px-2 py-1 rounded-full text-muted-foreground" style={{ background: "rgba(0,0,0,0.05)" }}>
          {badge}
        </span>
      ) : (
        onClick && <Icon i="chevron-right" size={18} style={{ color }} />
      )}
    </button>
  );
}

function ThemePicker() {
  const { theme, setTheme } = useTheme();
  const [pending, setPending] = useState(theme);
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    setPending(theme);
  }, [theme]);

  const dirty = pending !== theme;

  const handleValidate = () => {
    setTheme(pending);
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 2500);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
        {THEMES.map((t) => {
          const isPending = t.id === pending;
          const isActive = t.id === theme;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setPending(t.id)}
              className="flex flex-col items-center gap-2 p-3 rounded-xl transition"
              style={{
                border: isPending ? `2px solid ${t.accent}` : "1px solid rgba(0,0,0,0.08)",
                background: isPending ? `${t.accent}12` : "transparent",
              }}
            >
              <span
                className="w-full h-12 rounded-lg block relative"
                style={{ background: t.gradient, border: "1px solid rgba(0,0,0,0.06)" }}
              >
                {isActive && (
                  <span
                    className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full flex items-center justify-center"
                    style={{ background: t.accent }}
                  >
                    <Icon i="check" size={10} style={{ color: "white" }} />
                  </span>
                )}
              </span>
              <span
                className="flex items-center gap-1.5 text-xs font-medium"
                style={{ color: isPending ? t.accent : "var(--color-foreground)" }}
              >
                <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: t.accent }} />
                {t.label}
              </span>
            </button>
          );
        })}
      </div>
      {dirty && (
        <button
          type="button"
          onClick={handleValidate}
          className="self-start px-4 py-2 rounded-lg text-sm font-semibold text-white"
          style={{ background: "linear-gradient(135deg, var(--color-primary), var(--color-primary-dark))" }}
        >
          Valider le thème
        </button>
      )}
      {!dirty && justSaved && (
        <span className="flex items-center gap-1.5 text-xs font-medium" style={{ color: "var(--color-primary)" }}>
          <Icon i="check" size={12} /> Thème appliqué
        </span>
      )}
    </div>
  );
}

function PreferenceSelect<T extends { code: string; label: string; flag: string }>({
  icon,
  label,
  desc,
  options,
  value,
  onValidate,
}: {
  icon: string;
  label: string;
  desc: string;
  options: T[];
  value: string;
  onValidate: (value: string) => Promise<void>;
}) {
  const [pending, setPending] = useState(value);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPending(value);
  }, [value]);

  const dirty = pending !== value;

  const handleValidate = async () => {
    setSaving(true);
    setError(null);
    try {
      await onValidate(pending);
      setJustSaved(true);
      setTimeout(() => setJustSaved(false), 2500);
    } catch (e) {
      setPending(value);
      setError(e instanceof Error ? e.message : "Une erreur est survenue.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="w-full flex items-center justify-between gap-4 p-4 rounded-lg border flex-wrap"
      style={{ borderColor: "rgba(16,185,129,0.15)", background: "rgba(16,185,129,0.02)" }}
    >
      <div className="flex items-center gap-4 min-w-0">
        <Icon i={icon} size={20} style={{ color: "var(--color-primary)" }} />
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground">{label}</p>
          <p className="text-xs text-muted-foreground mt-0.5 truncate">{desc}</p>
        </div>
      </div>
      <div className="flex items-center gap-2 flex-shrink-0">
        <select
          value={pending}
          onChange={(e) => setPending(e.target.value)}
          className="text-sm font-medium rounded-lg px-3 py-2.5 border outline-none flex-shrink-0 max-w-[160px]"
          style={{ background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.8)", borderColor: "rgba(0,0,0,0.1)", color: "var(--color-ink)" }}
        >
          {options.map((opt) => (
            <option key={opt.code} value={opt.code}>
              {opt.flag} {opt.label}
            </option>
          ))}
        </select>
        {dirty ? (
          <button
            type="button"
            onClick={handleValidate}
            disabled={saving}
            className="text-xs font-semibold px-3 py-2.5 rounded-lg text-white disabled:opacity-60 whitespace-nowrap"
            style={{ background: "linear-gradient(135deg, var(--color-primary), var(--color-primary-dark))" }}
          >
            {saving ? "…" : "Valider"}
          </button>
        ) : (
          justSaved && (
            <span className="flex items-center gap-1 text-xs font-medium whitespace-nowrap" style={{ color: "var(--color-primary)" }}>
              <Icon i="check" size={12} /> Enregistré
            </span>
          )
        )}
      </div>
      {error && <p className="text-xs text-danger w-full">{error}</p>}
    </div>
  );
}

export default function SettingsPage() {
  const { user, signOut, resetPasswordForEmail } = useAuth();
  const { data: profile } = useProfile();
  const setAiConsent = useSetAiConsent();
  const queryClient = useQueryClient();
  const updatePreferences = useUpdateProfilePreferences();
  const navigate = useNavigate();

  const { data: catalog } = usePlanCatalog();
  const csvAllowed = canExport(findPlanEntry(catalog, profile ? effectivePlan(profile.plan, profile.planExpiresAt) : "free"));
  const [exporting, setExporting] = useState<"json" | "csv" | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const handleExport = async (kind: "json" | "csv") => {
    setExporting(kind);
    setExportError(null);
    try {
      await (kind === "json" ? exportMyDataJson() : exportMyTransactionsCsv());
    } catch {
      setExportError("L'export a échoué. Réessayez dans quelques instants.");
    } finally {
      setExporting(null);
    }
  };

  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(profile?.nom ?? "");
  const [savingName, setSavingName] = useState(false);
  const [editingWhatsapp, setEditingWhatsapp] = useState(false);
  const [whatsappInput, setWhatsappInput] = useState(profile?.whatsapp ?? "");
  const [savingWhatsapp, setSavingWhatsapp] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteEmailInput, setDeleteEmailInput] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const startEditName = () => {
    setNameInput(profile?.nom ?? "");
    setEditingName(true);
  };

  const saveName = async () => {
    if (!user) return;
    setSavingName(true);
    try {
      await updateProfileName(user.id, nameInput.trim());
      await queryClient.invalidateQueries({ queryKey: ["profile", user.id] });
      setEditingName(false);
    } finally {
      setSavingName(false);
    }
  };

  const startEditWhatsapp = () => {
    setWhatsappInput(profile?.whatsapp ?? "");
    setEditingWhatsapp(true);
  };

  const saveWhatsapp = async () => {
    if (!user) return;
    setSavingWhatsapp(true);
    try {
      await updateProfileWhatsapp(user.id, whatsappInput.trim());
      await queryClient.invalidateQueries({ queryKey: ["profile", user.id] });
      setEditingWhatsapp(false);
    } finally {
      setSavingWhatsapp(false);
    }
  };

  const sendPasswordReset = async () => {
    if (!user?.email) return;
    await resetPasswordForEmail(user.email);
    setResetSent(true);
  };

  const confirmEmailMatches = deleteEmailInput.trim().toLowerCase() === (user?.email ?? "").toLowerCase();

  const handleConfirmDeleteAccount = async () => {
    if (!confirmEmailMatches || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteAccount(deleteEmailInput.trim());
      await signOut();
      navigate("/", { replace: true });
    } catch (err) {
      setDeleteError((err as Error).message);
      setDeleting(false);
    }
  };

  const cancelDeleteAccount = () => {
    setConfirmDelete(false);
    setDeleteEmailInput("");
    setDeleteError(null);
  };

  return (
    <div className="max-w-4xl">
      <PageHeader
        title={
          <>
            Vos <PageHeader.Highlight>paramètres</PageHeader.Highlight>
          </>
        }
        subtitle="Compte, préférences, thème, données et parrainage."
      />

      <div className="space-y-4">
        {/* Compte */}
        <SettingsSection title="Compte">
          {editingName ? (
            <div
              className="p-4 rounded-lg border flex flex-col gap-3"
              style={{ borderColor: "rgba(16,185,129,0.15)", background: "rgba(16,185,129,0.02)" }}
            >
              <label htmlFor="settings-nom" className="text-xs font-semibold text-foreground">Nom complet</label>
              <input
                id="settings-nom"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Votre nom"
                className="px-4 py-2.5 rounded-lg text-sm bg-white/70 border border-black/10 text-foreground outline-none"
              />
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={saveName}
                  disabled={savingName}
                  className="flex-1 py-2.5 rounded-lg text-sm font-semibold text-white disabled:opacity-60"
                  style={{ background: "linear-gradient(135deg, var(--color-primary), var(--color-primary-dark))" }}
                >
                  {savingName ? "…" : "Valider"}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingName(false)}
                  className="flex-1 py-2.5 rounded-lg text-sm font-medium"
                  style={{ background: "rgba(0,0,0,0.06)", color: "var(--color-ink)" }}
                >
                  Annuler
                </button>
              </div>
            </div>
          ) : (
            <SettingsRow
              icon="user"
              label="Profil"
              desc={profile?.nom ? `Nom actuel : ${profile.nom}` : "Ajoutez votre nom complet"}
              onClick={startEditName}
            />
          )}

          {editingWhatsapp ? (
            <div
              className="p-4 rounded-lg border flex flex-col gap-3"
              style={{ borderColor: "rgba(16,185,129,0.15)", background: "rgba(16,185,129,0.02)" }}
            >
              <label htmlFor="settings-whatsapp" className="text-xs font-semibold text-foreground">Numéro WhatsApp (facultatif)</label>
              <input
                id="settings-whatsapp"
                value={whatsappInput}
                onChange={(e) => setWhatsappInput(e.target.value)}
                placeholder="Ex : +221 77 123 45 67"
                className="px-4 py-2.5 rounded-lg text-sm bg-white/70 border border-black/10 text-foreground outline-none"
              />
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={saveWhatsapp}
                  disabled={savingWhatsapp}
                  className="flex-1 py-2.5 rounded-lg text-sm font-semibold text-white disabled:opacity-60"
                  style={{ background: "linear-gradient(135deg, var(--color-primary), var(--color-primary-dark))" }}
                >
                  {savingWhatsapp ? "…" : "Valider"}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingWhatsapp(false)}
                  className="flex-1 py-2.5 rounded-lg text-sm font-medium"
                  style={{ background: "rgba(0,0,0,0.06)", color: "var(--color-ink)" }}
                >
                  Annuler
                </button>
              </div>
            </div>
          ) : (
            <SettingsRow
              icon="smartphone"
              label="WhatsApp"
              desc={profile?.whatsapp ? profile.whatsapp : "Ajoutez votre numéro (facultatif)"}
              onClick={startEditWhatsapp}
            />
          )}

          <SettingsRow icon="mail" label="Email" desc={user?.email ?? ""} badge="Non modifiable" />

          <SettingsRow
            icon="lock"
            label="Mot de passe"
            desc={resetSent ? "Lien de réinitialisation envoyé, vérifiez vos emails" : "Recevoir un lien de réinitialisation par email"}
            onClick={resetSent ? undefined : sendPasswordReset}
            badge={resetSent ? "Envoyé" : undefined}
          />

          <SettingsRow icon="smartphone" label="2FA" desc="Authentification à deux facteurs" badge="Bientôt disponible" />
        </SettingsSection>

        {/* Préférences */}
        <SettingsSection title="Préférences">
          <div className="p-1">
            <p className="text-xs font-semibold text-foreground mb-3 flex items-center gap-2">
              <Icon i="palette" size={16} style={{ color: "var(--color-primary)" }} />
              Thème
            </p>
            <ThemePicker />
          </div>

          <PreferenceSelect<LanguageOption>
            icon="globe"
            label="Langue"
            desc="Utilisée pour l'IA et les exports"
            options={LANGUAGES}
            value={profile?.langue ?? "fr"}
            onValidate={(langue) => updatePreferences({ langue })}
          />

          <PreferenceSelect<CountryOption>
            icon="map-pin"
            label="Pays d'utilisation"
            desc={profile?.pays ? "Compte associé à ce pays" : "Non renseigné"}
            options={COUNTRIES}
            value={profile?.pays ?? "SN"}
            onValidate={(pays) => updatePreferences({ pays })}
          />

          <PreferenceSelect<CurrencyOption>
            icon="dollar-sign"
            label="Devise"
            desc="Devise d'affichage de votre compte"
            options={CURRENCIES}
            value={profile?.devise ?? "FCFA"}
            onValidate={(devise) => updatePreferences({ devise })}
          />

          <SettingsRow icon="bell" label="Notifications" desc="Gérez vos alertes" badge="Bientôt disponible" />
        </SettingsSection>

        {/* Parrainage */}
        <SettingsSection title="Parrainage">
          <ReferralSection />
        </SettingsSection>

        {/* Aide & Support */}
        <SettingsSection title="Aide & Support">
          <SettingsRow icon="help-circle" label="FAQ" desc="Questions fréquemment posées" onClick={() => window.location.assign("/#fonctionnalites")} />
          <SettingsRow
            icon="message-circle"
            label="Nous contacter"
            desc="stephboussougou@gmail.com"
            onClick={() => window.location.assign("mailto:stephboussougou@gmail.com")}
          />
          <SettingsRow icon="info" label="À propos" desc="Iwadu Cash — version bêta" />
        </SettingsSection>

        {/* Mes données */}
        <SettingsSection title="Mes données">
          <SettingsRow
            icon="download"
            label={exporting === "json" ? "Export en cours…" : "Télécharger toutes mes données"}
            desc={exportError ?? "Fichier JSON complet, inclus dans toutes les formules"}
            onClick={exporting ? undefined : () => handleExport("json")}
          />
          {csvAllowed ? (
            <SettingsRow
              icon="download"
              label={exporting === "csv" ? "Export en cours…" : "Exporter mes transactions (CSV)"}
              desc="Revenus et dépenses, compatible Excel"
              onClick={exporting ? undefined : () => handleExport("csv")}
            />
          ) : (
            <SettingsRow
              icon="lock"
              label="Exporter mes transactions (CSV)"
              desc="Inclus dans les formules Pro et Duo"
              badge="Pro"
              onClick={() => navigate("/app/mise-a-niveau")}
            />
          )}
          {profile?.aiConsentAt ? (
            <SettingsRow
              icon="sparkles"
              label={setAiConsent.isPending ? "Retrait en cours…" : "Retirer mon accord à l'assistant IA"}
              desc={
                setAiConsent.isError
                  ? "Le retrait a échoué, réessayez."
                  : `Accord donné le ${new Date(profile.aiConsentAt).toLocaleDateString("fr-FR")} : envoi à DeepSeek (Chine)`
              }
              onClick={
                setAiConsent.isPending
                  ? undefined
                  : () => {
                      if (window.confirm("Retirer votre accord ? L'assistant IA sera désactivé : plus aucune donnée ne sera envoyée à DeepSeek.")) {
                        setAiConsent.mutate(false);
                      }
                    }
              }
            />
          ) : (
            <SettingsRow
              icon="sparkles"
              label="Assistant IA désactivé"
              desc="Aucune donnée envoyée à DeepSeek. Activez-le depuis la page Iwadu."
              onClick={() => navigate("/app/conseiller-ia")}
            />
          )}
        </SettingsSection>

        {/* Zone dangereuse */}
        <SettingsSection title="Zone dangereuse">
          <SettingsRow icon="log-out" label="Se déconnecter" desc="Quitter cet appareil" onClick={() => signOut()} danger />
          {!confirmDelete ? (
            <SettingsRow
              icon="trash-2"
              label="Supprimer le compte"
              desc="Action irréversible — supprime définitivement votre compte et toutes vos données"
              onClick={() => setConfirmDelete(true)}
              danger
            />
          ) : (
            <div
              className="p-4 rounded-lg border space-y-3"
              style={{ borderColor: "rgba(239,68,68,0.3)", background: "rgba(239,68,68,0.05)" }}
            >
              <p className="text-sm font-medium" style={{ color: "#EF4444" }}>
                Cette action est définitive : toutes vos données (dépenses, revenus, épargne, objectifs,
                conversations IA) seront supprimées immédiatement et ne pourront pas être récupérées.
              </p>
              <p className="text-xs text-muted-foreground">
                Pour confirmer, saisissez votre email ({user?.email}) ci-dessous.
              </p>
              <input
                type="email"
                value={deleteEmailInput}
                onChange={(e) => setDeleteEmailInput(e.target.value)}
                placeholder={user?.email ?? ""}
                disabled={deleting}
                className="w-full px-3 py-2 rounded-md text-sm border"
                style={{ borderColor: "rgba(239,68,68,0.3)", background: "rgba(255,255,255,0.6)" }}
              />
              {deleteError && <p className="text-xs text-danger">{deleteError}</p>}
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={cancelDeleteAccount}
                  disabled={deleting}
                  className="text-xs font-medium px-3 py-2 rounded-md"
                  style={{ background: "rgba(0,0,0,0.05)", color: "var(--color-foreground)" }}
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteAccount}
                  disabled={!confirmEmailMatches || deleting}
                  className="text-xs font-semibold px-3 py-2 rounded-md text-white disabled:opacity-50"
                  style={{ background: "#EF4444" }}
                >
                  {deleting ? "Suppression en cours…" : "Confirmer la suppression définitive"}
                </button>
              </div>
            </div>
          )}
        </SettingsSection>
      </div>
    </div>
  );
}
