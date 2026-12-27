import { useEffect, useRef, useState } from "react";
import { translateAuthError } from "@/lib/authErrors";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, type Resolver } from "react-hook-form";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { safeNext } from "@/lib/safeNext";
import { z } from "zod";
import { useAuth } from "@/hooks/useAuth";
import { GlassCard } from "@/components/ui/GlassCard";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { Icon } from "@/components/ui/Icon";
import { GoogleIcon } from "@/components/ui/GoogleIcon";
import { CountrySelect } from "@/components/forms/CountrySelect";
import { PhoneField } from "@/components/forms/PhoneField";
import { ERROR_CLASS, FIELD_CLASS, LABEL_CLASS } from "@/components/forms/fieldStyles";
import { isPhoneAvailable } from "@/hooks/useProfile";
import { DEFAULT_COUNTRY, PHONE_TAKEN_MESSAGE, phoneOf, profileIdentitySchema, type ProfileIdentityValues } from "@/lib/profileIdentity";
import logoFull from "@/assets/logo-full.svg";
import logoFullDark from "@/assets/logo-full-dark.svg";

const accessSchema = z
  .object({
    email: z.string().trim().email("Email invalide"),
    password: z.string().min(8, "8 caractères minimum"),
    confirmPassword: z.string().min(1, "Veuillez confirmer le mot de passe"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Les mots de passe ne correspondent pas",
    path: ["confirmPassword"],
  });

type SignupFormValues = ProfileIdentityValues & z.infer<typeof accessSchema>;
type Step = 1 | 2;

const PRIMARY_BUTTON =
  "rounded-2xl px-4 py-3 font-semibold text-white shadow-[0_8px_24px_rgba(4,120,87,0.28)] transition-transform hover:-translate-y-px [background:var(--primary-gradient)] disabled:cursor-not-allowed disabled:opacity-50";

function StepIndicator({ step }: { step: Step }) {
  const items = [
    { n: 1, label: "Vous" },
    { n: 2, label: "Accès" },
  ] as const;
  return (
    <ol className="mb-4 flex items-center gap-2 text-xs font-medium" aria-label="Étapes de l'inscription">
      {items.map((it, i) => {
        const active = step === it.n;
        const done = step > it.n;
        return (
          <li key={it.n} className="flex flex-1 items-center gap-2" aria-current={active ? "step" : undefined}>
            <span
              className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-[11px] font-bold transition-colors"
              style={{
                background: active || done ? "var(--color-primary)" : "transparent",
                color: active || done ? "var(--color-primary-foreground, #fff)" : "var(--color-muted-foreground)",
                border: active || done ? "none" : "1.5px solid var(--color-border)",
              }}
            >
              {done ? <Icon i="check" size={12} /> : it.n}
            </span>
            <span className={active ? "text-foreground" : "text-muted-foreground"}>{it.label}</span>
            {i === 0 && (
              <span
                aria-hidden="true"
                className="h-px flex-1 transition-colors"
                style={{ background: done ? "var(--color-primary)" : "var(--color-border)" }}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

export function SignupForm() {
  const { signUpWithPassword, signInWithGoogle } = useAuth();
  const navigate = useNavigate();
  const { search } = useLocation();
  const [confirmation, setConfirmation] = useState<{ email: string; prenom: string } | null>(null);
  const [step, setStep] = useState<Step>(1);
  // Réservé aux 18 ans et plus ; acceptation expresse des CGU et de la
  // politique de confidentialité, exigée pour les deux parcours (email, Google).
  const [accepted, setAccepted] = useState(false);
  const [termsError, setTermsError] = useState(false);
  const termsRef = useRef<HTMLInputElement>(null);

  const {
    register,
    handleSubmit,
    setError,
    getValues,
    watch,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<SignupFormValues>({
    // Un schéma par étape : l'étape 1 ne bloque pas sur les champs de l'étape 2.
    resolver: zodResolver(step === 1 ? profileIdentitySchema : accessSchema) as unknown as Resolver<SignupFormValues>,
    defaultValues: { prenom: "", nom: "", pays: DEFAULT_COUNTRY, dial: "", telephone: "", email: "", password: "", confirmPassword: "" },
  });
  const pays = watch("pays");

  useEffect(() => {
    setFocus(step === 1 ? "prenom" : "email");
  }, [step, setFocus]);

  const requireTerms = () => {
    if (accepted) return true;
    setTermsError(true);
    termsRef.current?.focus();
    return false;
  };

  const onStep1 = async (values: SignupFormValues) => {
    if (!requireTerms()) return;
    // Un numéro = un seul compte : prévenu dès l'étape 1 plutôt qu'après.
    if (!(await isPhoneAvailable(phoneOf(values)))) {
      setError("telephone", { message: PHONE_TAKEN_MESSAGE });
      setFocus("telephone");
      return;
    }
    setStep(2);
  };

  const onStep2 = async (values: SignupFormValues) => {
    if (!requireTerms()) return;
    const identity = getValues();
    const prenom = identity.prenom.trim();
    const { data, error } = await signUpWithPassword(values.email.trim(), values.password, {
      prenom,
      nom: identity.nom.trim(),
      pays: identity.pays,
      whatsapp: phoneOf(identity),
    });
    if (error) {
      setError("root", { message: translateAuthError(error) });
      return;
    }
    if (data.session) {
      navigate(safeNext(search));
      return;
    }
    setConfirmation({ email: values.email.trim(), prenom });
  };

  const onGoogle = () => {
    if (!requireTerms()) return;
    signInWithGoogle();
  };

  if (confirmation) {
    return (
      <GlassCard className="w-full max-w-md text-center">
        <div
          className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full"
          style={{ background: "color-mix(in srgb, var(--color-primary) 14%, transparent)" }}
        >
          <Icon i="mail" size={22} style={{ color: "var(--color-primary)" }} />
        </div>
        <h1 className="mb-2 text-xl font-bold text-foreground">Merci {confirmation.prenom} !</h1>
        <p className="text-sm text-muted-foreground">
          Un email de confirmation vient d&apos;être envoyé à <strong>{confirmation.email}</strong>.
          Cliquez sur le lien qu&apos;il contient pour activer votre compte, puis connectez-vous.
        </p>
        <Link to={`/login${search}`} className={`mt-6 inline-block w-full ${PRIMARY_BUTTON}`}>
          Retour à la connexion
        </Link>
      </GlassCard>
    );
  }

  return (
    <GlassCard className="w-full max-w-md">
      <Link to="/" className="mb-5 flex justify-center">
        <img src={logoFull} alt="Iwadu Cash" className="lp-logo-light h-14" />
        <img src={logoFullDark} alt="Iwadu Cash" className="lp-logo-dark h-14" />
      </Link>
      <h1 className="mb-5 text-center text-2xl font-bold text-foreground">Créer un compte</h1>

      <label className="flex cursor-pointer items-start gap-2.5 text-sm text-foreground">
        <input
          ref={termsRef}
          type="checkbox"
          checked={accepted}
          onChange={(e) => {
            setAccepted(e.target.checked);
            if (e.target.checked) setTermsError(false);
          }}
          aria-invalid={termsError || undefined}
          aria-describedby={termsError ? "signup-terms-error" : undefined}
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
        <p id="signup-terms-error" className={ERROR_CLASS} role="alert">
          Cochez cette case pour créer votre compte.
        </p>
      )}

      <button
        type="button"
        onClick={onGoogle}
        className="mt-4 flex w-full items-center justify-center gap-3 rounded-2xl border border-border bg-input px-4 py-2.5 font-medium text-foreground transition-colors hover:bg-black/5"
      >
        <GoogleIcon size={18} />
        Continuer avec Google
      </button>

      <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground" role="separator">
        <span className="h-px flex-1 bg-border" />
        ou avec votre email
        <span className="h-px flex-1 bg-border" />
      </div>

      <StepIndicator step={step} />

      {step === 1 ? (
        <form key="step-1" onSubmit={handleSubmit(onStep1, () => {
            if (!accepted) setTermsError(true);
          })} noValidate className="animate-step-in flex flex-col gap-3.5">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="signup-prenom" className={LABEL_CLASS}>
                Prénom
              </label>
              <input
                id="signup-prenom"
                {...register("prenom")}
                autoComplete="given-name"
                aria-invalid={errors.prenom ? true : undefined}
                aria-describedby={errors.prenom ? "signup-prenom-error" : undefined}
                className={FIELD_CLASS}
              />
              {errors.prenom && (
                <p id="signup-prenom-error" className={ERROR_CLASS}>
                  {errors.prenom.message}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="signup-nom" className={LABEL_CLASS}>
                Nom
              </label>
              <input
                id="signup-nom"
                {...register("nom")}
                autoComplete="family-name"
                aria-invalid={errors.nom ? true : undefined}
                aria-describedby={errors.nom ? "signup-nom-error" : undefined}
                className={FIELD_CLASS}
              />
              {errors.nom && (
                <p id="signup-nom-error" className={ERROR_CLASS}>
                  {errors.nom.message}
                </p>
              )}
            </div>
          </div>
          <CountrySelect id="signup-pays" {...register("pays")} error={errors.pays?.message} />
          <PhoneField
            id="signup-telephone"
            pays={pays}
            telephone={register("telephone")}
            dial={register("dial")}
            error={errors.telephone?.message}
            dialError={errors.dial?.message}
          />
          <button type="submit" disabled={isSubmitting} className={`mt-1 ${PRIMARY_BUTTON}`}>
            {isSubmitting ? "Vérification…" : "Continuer"}
          </button>
        </form>
      ) : (
        <form key="step-2" onSubmit={handleSubmit(onStep2)} noValidate className="animate-step-in flex flex-col gap-3.5">
          <div>
            <label htmlFor="signup-email" className={LABEL_CLASS}>
              Email
            </label>
            <input
              id="signup-email"
              {...register("email")}
              type="email"
              autoComplete="email"
              aria-invalid={errors.email ? true : undefined}
              aria-describedby={errors.email ? "signup-email-error" : undefined}
              className={FIELD_CLASS}
            />
            {errors.email && (
              <p id="signup-email-error" className={ERROR_CLASS}>
                {errors.email.message}
              </p>
            )}
          </div>
          <div>
            <label htmlFor="signup-password" className={LABEL_CLASS}>
              Mot de passe
            </label>
            <PasswordInput
              id="signup-password"
              {...register("password")}
              autoComplete="new-password"
              placeholder="8 caractères minimum"
              aria-invalid={errors.password ? true : undefined}
              aria-describedby={errors.password ? "signup-password-error" : undefined}
              className={FIELD_CLASS}
            />
            {errors.password && (
              <p id="signup-password-error" className={ERROR_CLASS}>
                {errors.password.message}
              </p>
            )}
          </div>
          <div>
            <label htmlFor="signup-confirm" className={LABEL_CLASS}>
              Confirmer le mot de passe
            </label>
            <PasswordInput
              id="signup-confirm"
              {...register("confirmPassword")}
              autoComplete="new-password"
              aria-invalid={errors.confirmPassword ? true : undefined}
              aria-describedby={errors.confirmPassword ? "signup-confirm-error" : undefined}
              className={FIELD_CLASS}
            />
            {errors.confirmPassword && (
              <p id="signup-confirm-error" className={ERROR_CLASS}>
                {errors.confirmPassword.message}
              </p>
            )}
          </div>
          {errors.root && (
            <p className={ERROR_CLASS} role="alert">
              {errors.root.message}
            </p>
          )}
          <div className="mt-1 flex items-center gap-3">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="rounded-2xl px-3 py-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              ← Retour
            </button>
            <button type="submit" disabled={isSubmitting} className={`flex-1 ${PRIMARY_BUTTON}`}>
              {isSubmitting ? "Création…" : "Créer mon compte"}
            </button>
          </div>
        </form>
      )}

      <p className="mt-5 text-center text-sm text-muted-foreground">
        Déjà un compte ? <Link to={`/login${search}`} className="text-primary">Se connecter</Link>
      </p>
    </GlassCard>
  );
}
