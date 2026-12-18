import { useEffect, useMemo, useRef, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { useCompleteProfile } from "@/hooks/useProfile";
import { Icon } from "@/components/ui/Icon";
import { CountrySelect } from "@/components/forms/CountrySelect";
import { PhoneField } from "@/components/forms/PhoneField";
import { ERROR_CLASS, FIELD_CLASS, LABEL_CLASS } from "@/components/forms/fieldStyles";
import type { Profile } from "@/types/budget";
import {
  countryByCode,
  DEFAULT_COUNTRY,
  missingProfileFields,
  phoneOf,
  profileIdentitySchema,
  progressLabel,
  serverFieldOf,
  splitGoogleName,
  splitInternationalPhone,
  type ProfileField,
  type ProfileIdentityValues,
} from "@/lib/profileIdentity";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
const FIELD_ID: Record<Exclude<ProfileField, "terms">, string> = {
  prenom: "cp-prenom",
  nom: "cp-nom",
  pays: "cp-pays",
  whatsapp: "cp-telephone",
};

interface CompleteProfileModalProps {
  profile: Profile;
}

/**
 * Popup bloquante « Complétez votre profil » : demande seulement ce qui
 * manque (prénom, nom, pays, téléphone, acceptation des CGU), pré-rempli
 * depuis le profil ou Google. Pas de fermeture possible, sauf « Se déconnecter ».
 */
export function CompleteProfileModal({ profile }: CompleteProfileModalProps) {
  const { user, signOut } = useAuth();
  const save = useCompleteProfile({ deferRefresh: true });
  const panelRef = useRef<HTMLDivElement>(null);
  const [closing, setClosing] = useState(false);
  const [networkError, setNetworkError] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [termsError, setTermsError] = useState<string | null>(null);

  const meta = user?.user_metadata as Record<string, unknown> | undefined;
  const avatarUrl = typeof meta?.avatar_url === "string" && meta.avatar_url.startsWith("https://") ? meta.avatar_url : null;
  const [avatarOk, setAvatarOk] = useState(true);

  // Valeurs de départ et champs à afficher, figés à l'ouverture.
  const { defaults, visible, needsTerms, missing } = useMemo(() => {
    const google = splitGoogleName(meta);
    const pays = countryByCode(profile.pays) ? profile.pays! : DEFAULT_COUNTRY;
    const phone = splitInternationalPhone(profile.whatsapp, pays);
    const values: ProfileIdentityValues = {
      prenom: profile.prenom?.trim() || google.prenom,
      nom: profile.nomFamille?.trim() || google.nom,
      pays,
      dial: countryByCode(pays)?.dial ? "" : phone.dial,
      telephone: phone.national,
    };
    const missingFields = missingProfileFields(profile);
    // Un champ déjà rempli mais refusé par les règles actuelles (ancien nom
    // avec un chiffre, par exemple) est aussi affiché : sinon impossible
    // d'enregistrer.
    const parsed = profileIdentitySchema.safeParse(values);
    const invalid = new Set<ProfileField>(
      parsed.success
        ? []
        : parsed.error.issues.map((i) => {
            const k = String(i.path[0]);
            return k === "telephone" || k === "dial" ? "whatsapp" : (k as ProfileField);
          })
    );
    const show = new Set<ProfileField>([...missingFields.filter((f) => f !== "terms"), ...invalid]);
    // Le téléphone dépend du pays : changer le pays doit rester possible.
    if (show.has("whatsapp") && !countryByCode(profile.pays)) show.add("pays");
    return { defaults: values, visible: show, needsTerms: !profile.termsAcceptedAt, missing: missingFields };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ProfileIdentityValues>({ resolver: zodResolver(profileIdentitySchema), defaultValues: defaults });
  const pays = watch("pays");
  const prenom = (profile.prenom?.trim() || defaults.prenom).trim();

  // Fond figé, focus sur le premier champ vide, piège à focus, Échap neutralisée.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const panel = panelRef.current;
    const order: Exclude<ProfileField, "terms">[] = ["prenom", "nom", "pays", "whatsapp"];
    const firstEmpty = order.find((f) => visible.has(f) && !(f === "whatsapp" ? defaults.telephone : f === "pays" ? true : defaults[f]));
    const first = order.find((f) => visible.has(f));
    const target =
      document.getElementById(FIELD_ID[firstEmpty ?? first ?? "prenom"]) ??
      panel?.querySelector<HTMLElement>(FOCUSABLE);
    target?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.key !== "Tab" || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null);
      if (items.length === 0) return;
      const firstEl = items[0];
      const lastEl = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === firstEl || !panel.contains(document.activeElement))) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && (document.activeElement === lastEl || !panel.contains(document.activeElement))) {
        e.preventDefault();
        firstEl.focus();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSubmit = async (values: ProfileIdentityValues) => {
    setNetworkError(false);
    if (needsTerms && !accepted) {
      setTermsError("Cochez cette case pour continuer.");
      return;
    }
    try {
      await save.mutateAsync({
        prenom: values.prenom.trim(),
        nom: values.nom.trim(),
        pays: values.pays,
        whatsapp: phoneOf(values),
        acceptTerms: needsTerms ? accepted : false,
      });
    } catch (err) {
      const field = serverFieldOf(err as { hint?: string });
      const message = (err as { message?: string }).message ?? "Erreur";
      if (field === "terms") setTermsError(message);
      else if (field) setError(field === "whatsapp" ? "telephone" : field, { message });
      else setNetworkError(true);
      return;
    }
    setClosing(true);
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(() => save.refresh(), reduced ? 0 : 200);
  };

  const fieldError = (key: "prenom" | "nom") => errors[key]?.message;

  return (
    <div
      className={`fixed inset-0 z-[100] flex items-end justify-center bg-black/55 backdrop-blur-sm md:items-center md:p-6 ${
        closing ? "animate-veil-out" : "animate-veil-in"
      }`}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="complete-profile-title"
        aria-describedby="complete-profile-subtitle"
        className={`flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-[var(--color-glass-border)] shadow-[0_24px_64px_rgba(0,0,0,0.35)] md:max-w-[440px] md:rounded-3xl ${
          closing ? "animate-sheet-out" : "animate-sheet-in"
        }`}
        style={{
          background: "color-mix(in srgb, var(--color-background) 94%, transparent)",
          backdropFilter: "blur(24px)",
          WebkitBackdropFilter: "blur(24px)",
        }}
      >
        <div aria-hidden="true" className="mx-auto mt-2.5 h-1.5 w-10 flex-shrink-0 rounded-full bg-[var(--color-border)] md:hidden" />

        <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-4 pt-5">
            <div className="mb-5 flex items-center gap-3.5">
              <span
                className="flex h-12 w-12 flex-shrink-0 items-center justify-center overflow-hidden rounded-full shadow-[0_8px_20px_rgba(4,120,87,0.25)]"
                style={{ background: "var(--primary-gradient)" }}
              >
                {avatarUrl && avatarOk ? (
                  <img
                    src={avatarUrl}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarOk(false)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Icon i="user" size={22} style={{ color: "white" }} />
                )}
              </span>
              <div className="min-w-0">
                <h2 id="complete-profile-title" className="text-lg font-bold leading-tight text-foreground">
                  {prenom ? `Bienvenue ${prenom} !` : "Bienvenue !"}
                </h2>
                <p id="complete-profile-subtitle" className="mt-0.5 text-sm text-muted-foreground">
                  Encore une petite étape pour personnaliser Iwadu Cash.
                </p>
              </div>
            </div>

            <ProgressBar missing={missing} />

            {networkError && (
              <div
                role="alert"
                className="mb-4 flex items-center gap-3 rounded-2xl border border-danger/30 px-4 py-3 text-sm text-danger"
                style={{ background: "color-mix(in srgb, var(--color-danger) 8%, transparent)" }}
              >
                <Icon i="alert-triangle" size={16} className="flex-shrink-0" />
                <span className="flex-1">Connexion impossible. Vérifiez votre réseau.</span>
                <button type="submit" className="font-semibold underline">
                  Réessayer
                </button>
              </div>
            )}

            <div className="flex flex-col gap-3.5">
              {(visible.has("prenom") || visible.has("nom")) && (
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  {(["prenom", "nom"] as const)
                    .filter((k) => visible.has(k))
                    .map((k) => (
                      <div key={k} className={visible.has("prenom") && visible.has("nom") ? "" : "sm:col-span-2"}>
                        <label htmlFor={FIELD_ID[k]} className={LABEL_CLASS}>
                          {k === "prenom" ? "Prénom" : "Nom"}
                        </label>
                        <input
                          id={FIELD_ID[k]}
                          {...register(k)}
                          autoComplete={k === "prenom" ? "given-name" : "family-name"}
                          aria-invalid={fieldError(k) ? true : undefined}
                          aria-describedby={fieldError(k) ? `${FIELD_ID[k]}-error` : undefined}
                          className={FIELD_CLASS}
                        />
                        {fieldError(k) && (
                          <p id={`${FIELD_ID[k]}-error`} className={ERROR_CLASS}>
                            {fieldError(k)}
                          </p>
                        )}
                      </div>
                    ))}
                </div>
              )}
              {visible.has("pays") && <CountrySelect id={FIELD_ID.pays} {...register("pays")} error={errors.pays?.message} />}
              {visible.has("whatsapp") && (
                <PhoneField
                  id={FIELD_ID.whatsapp}
                  pays={pays}
                  telephone={register("telephone")}
                  dial={register("dial")}
                  error={errors.telephone?.message}
                  dialError={errors.dial?.message}
                />
              )}
              {needsTerms && (
                <div>
                  <label className="flex cursor-pointer items-start gap-2.5 text-sm text-foreground">
                    <input
                      type="checkbox"
                      checked={accepted}
                      onChange={(e) => {
                        setAccepted(e.target.checked);
                        if (e.target.checked) setTermsError(null);
                      }}
                      aria-invalid={termsError ? true : undefined}
                      aria-describedby={termsError ? "cp-terms-error" : undefined}
                      className="mt-0.5 h-4 w-4 flex-shrink-0 accent-[var(--color-primary)]"
                    />
                    <span className="leading-snug">
                      J&apos;ai au moins 18 ans et j&apos;accepte les{" "}
                      <Link to="/cgu" target="_blank" className="text-primary underline">
                        CGU
                      </Link>{" "}
                      et la{" "}
                      <Link to="/confidentialite" target="_blank" className="text-primary underline">
                        politique de confidentialité
                      </Link>
                      .
                    </span>
                  </label>
                  {termsError && (
                    <p id="cp-terms-error" className={ERROR_CLASS}>
                      {termsError}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex-shrink-0 border-t border-[var(--color-border)] px-6 pb-[calc(16px+env(safe-area-inset-bottom))] pt-4 md:pb-5">
            <button
              type="submit"
              disabled={isSubmitting || closing}
              className="w-full rounded-2xl px-4 py-3 font-semibold text-white shadow-[0_8px_24px_rgba(4,120,87,0.28)] transition-transform hover:-translate-y-px [background:var(--primary-gradient)] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSubmitting ? "Enregistrement…" : "Enregistrer et continuer"}
            </button>
            <button
              type="button"
              onClick={() => signOut()}
              className="mx-auto mt-3 block text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            >
              Se déconnecter
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ProgressBar({ missing }: { missing: ProfileField[] }) {
  const label = progressLabel(missing);
  const known = 4 - missing.filter((f) => f !== "terms").length;
  return (
    <div className="mb-5">
      <div className="mb-1.5 flex items-center justify-between text-xs">
        <span className="font-medium text-foreground">Votre profil</span>
        <span className="text-muted-foreground">{label}</span>
      </div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={4}
        aria-valuenow={known}
        aria-label={label}
        className="h-1.5 overflow-hidden rounded-full bg-[var(--color-border)]"
      >
        <div
          className="h-full rounded-full transition-[width] duration-500"
          style={{ width: `${(known / 4) * 100}%`, background: "var(--primary-gradient)" }}
        />
      </div>
    </div>
  );
}
