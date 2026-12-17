import { useState } from "react";
import { translateAuthError } from "@/lib/authErrors";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { safeNext } from "@/lib/safeNext";
import { z } from "zod";
import { useAuth } from "@/hooks/useAuth";
import { GlassCard } from "@/components/ui/GlassCard";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { Icon } from "@/components/ui/Icon";
import { GoogleIcon } from "@/components/ui/GoogleIcon";
import logoFull from "@/assets/logo-full.svg";

const signupSchema = z
  .object({
    email: z.string().email("Email invalide"),
    password: z.string().min(8, "8 caractères minimum"),
    confirmPassword: z.string().min(1, "Veuillez confirmer le mot de passe"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Les mots de passe ne correspondent pas",
    path: ["confirmPassword"],
  });

type SignupFormValues = z.infer<typeof signupSchema>;

export function SignupForm() {
  const { signUpWithPassword, signInWithGoogle } = useAuth();
  const navigate = useNavigate();
  const { search } = useLocation();
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);
  // Réservé aux 18 ans et plus ; acceptation expresse des CGU et de la
  // politique de confidentialité, aussi exigée avant « Continuer avec Google ».
  const [accepted, setAccepted] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SignupFormValues>({ resolver: zodResolver(signupSchema) });

  const onSubmit = async (values: SignupFormValues) => {
    if (!accepted) return;
    const { data, error } = await signUpWithPassword(values.email, values.password);
    if (error) {
      setError("root", { message: translateAuthError(error) });
      return;
    }
    if (data.session) {
      navigate(safeNext(search));
      return;
    }
    setConfirmationEmail(values.email);
  };

  if (confirmationEmail) {
    return (
      <GlassCard className="w-full max-w-sm text-center">
        <div
          className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full"
          style={{ background: "rgba(16,185,129,0.12)" }}
        >
          <Icon i="mail" size={22} style={{ color: "#10B981" }} />
        </div>
        <h1 className="mb-2 text-xl font-bold text-foreground">Vérifiez votre boîte mail</h1>
        <p className="text-sm text-muted-foreground">
          Un email de confirmation vient d&apos;être envoyé à <strong>{confirmationEmail}</strong>.
          Cliquez sur le lien qu&apos;il contient pour activer votre compte, puis connectez-vous.
        </p>
        <Link
          to={`/login${search}`}
          className="mt-6 inline-block w-full rounded-2xl px-4 py-3 font-semibold text-white shadow-[0_8px_24px_rgba(4,120,87,0.28)] transition-transform hover:-translate-y-px [background:var(--primary-gradient)]"
        >
          Retour à la connexion
        </Link>
      </GlassCard>
    );
  }

  return (
    <GlassCard className="w-full max-w-sm">
      <Link to="/" className="mb-6 flex justify-center">
        <img src={logoFull} alt="Iwadu Cash" className="h-14" />
      </Link>
      <h1 className="mb-6 text-center text-2xl font-bold text-foreground">Créer un compte</h1>
      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-3">
        <input
          {...register("email")}
          type="email"
          placeholder="Email"
          className="rounded-2xl border border-black/10 bg-white/70 px-4 py-2 text-foreground placeholder:text-muted-foreground"
        />
        {errors.email && <p className="text-sm text-danger">{errors.email.message}</p>}
        <PasswordInput
          {...register("password")}
          placeholder="Mot de passe"
          className="rounded-2xl border border-black/10 bg-white/70 px-4 py-2 text-foreground placeholder:text-muted-foreground"
        />
        {errors.password && <p className="text-sm text-danger">{errors.password.message}</p>}
        <PasswordInput
          {...register("confirmPassword")}
          placeholder="Confirmer le mot de passe"
          className="rounded-2xl border border-black/10 bg-white/70 px-4 py-2 text-foreground placeholder:text-muted-foreground"
        />
        {errors.confirmPassword && <p className="text-sm text-danger">{errors.confirmPassword.message}</p>}
        {errors.root && <p className="text-sm text-danger">{errors.root.message}</p>}
        <label className="mt-1 flex cursor-pointer items-start gap-2.5 text-sm text-foreground">
          <input
            type="checkbox"
            checked={accepted}
            onChange={(e) => setAccepted(e.target.checked)}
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
        <button
          type="submit"
          disabled={isSubmitting || !accepted}
          className="rounded-2xl px-4 py-3 font-semibold text-white shadow-[0_8px_24px_rgba(4,120,87,0.28)] transition-transform hover:-translate-y-px [background:var(--primary-gradient)] disabled:cursor-not-allowed disabled:opacity-50"
        >
          Créer mon compte
        </button>
      </form>
      <button
        type="button"
        disabled={!accepted}
        onClick={() => signInWithGoogle()}
        className="mt-3 flex w-full items-center justify-center gap-3 rounded-2xl border border-black/10 px-4 py-2 font-medium text-foreground hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <GoogleIcon size={18} />
        Continuer avec Google
      </button>
      <p className="mt-4 text-center text-sm text-muted-foreground">
        Déjà un compte ? <Link to={`/login${search}`} className="text-primary">Se connecter</Link>
      </p>
    </GlassCard>
  );
}
