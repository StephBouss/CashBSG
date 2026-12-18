import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useCompleteProfile } from "@/hooks/useProfile";
import { CountrySelect } from "@/components/forms/CountrySelect";
import { PhoneField } from "@/components/forms/PhoneField";
import { ERROR_CLASS, FIELD_CLASS, LABEL_CLASS } from "@/components/forms/fieldStyles";
import type { Profile } from "@/types/budget";
import {
  countryByCode,
  DEFAULT_COUNTRY,
  phoneOf,
  profileIdentitySchema,
  serverFieldOf,
  splitInternationalPhone,
  type ProfileIdentityValues,
} from "@/lib/profileIdentity";

/** Formulaire « Profil » des Paramètres : prénom, nom, pays et téléphone, enregistrés via complete_my_profile. */
export function ProfileIdentityForm({ profile, onDone }: { profile: Profile; onDone: () => void }) {
  const save = useCompleteProfile();
  const [failure, setFailure] = useState<string | null>(null);
  const pays0 = countryByCode(profile.pays) ? profile.pays! : DEFAULT_COUNTRY;
  const phone = splitInternationalPhone(profile.whatsapp, pays0);
  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ProfileIdentityValues>({
    resolver: zodResolver(profileIdentitySchema),
    defaultValues: {
      prenom: profile.prenom ?? "",
      nom: profile.nomFamille ?? "",
      pays: pays0,
      dial: countryByCode(pays0)?.dial ? "" : phone.dial,
      telephone: phone.national,
    },
  });
  const pays = watch("pays");

  const onSubmit = async (v: ProfileIdentityValues) => {
    setFailure(null);
    try {
      await save.mutateAsync({ prenom: v.prenom.trim(), nom: v.nom.trim(), pays: v.pays, whatsapp: phoneOf(v), acceptTerms: false });
      onDone();
    } catch (err) {
      const field = serverFieldOf(err as { hint?: string });
      const message = (err as { message?: string }).message ?? "Erreur";
      if (field && field !== "terms") setError(field === "whatsapp" ? "telephone" : field, { message });
      else setFailure(field === "terms" ? message : "Enregistrement impossible. Vérifiez votre connexion et réessayez.");
    }
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="flex flex-col gap-3.5 rounded-lg border p-4"
      style={{
        borderColor: "color-mix(in srgb, var(--color-primary) 18%, transparent)",
        background: "color-mix(in srgb, var(--color-primary) 3%, transparent)",
      }}
    >
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        {(["prenom", "nom"] as const).map((k) => (
          <div key={k}>
            <label htmlFor={`settings-${k}`} className={LABEL_CLASS}>
              {k === "prenom" ? "Prénom" : "Nom"}
            </label>
            <input
              id={`settings-${k}`}
              {...register(k)}
              autoComplete={k === "prenom" ? "given-name" : "family-name"}
              aria-invalid={errors[k] ? true : undefined}
              aria-describedby={errors[k] ? `settings-${k}-error` : undefined}
              className={FIELD_CLASS}
            />
            {errors[k] && (
              <p id={`settings-${k}-error`} className={ERROR_CLASS}>
                {errors[k]?.message}
              </p>
            )}
          </div>
        ))}
      </div>
      <CountrySelect id="settings-pays" label="Pays d'utilisation" {...register("pays")} error={errors.pays?.message} />
      <PhoneField
        id="settings-telephone"
        pays={pays}
        telephone={register("telephone")}
        dial={register("dial")}
        error={errors.telephone?.message}
        dialError={errors.dial?.message}
      />
      {failure && (
        <p className={ERROR_CLASS} role="alert">
          {failure}
        </p>
      )}
      <div className="flex gap-3">
        <button
          type="submit"
          disabled={isSubmitting}
          className="flex-1 rounded-lg py-2.5 text-sm font-semibold text-white disabled:opacity-60"
          style={{ background: "linear-gradient(135deg, var(--color-primary), var(--color-primary-dark))" }}
        >
          {isSubmitting ? "…" : "Valider"}
        </button>
        <button
          type="button"
          onClick={onDone}
          className="flex-1 rounded-lg py-2.5 text-sm font-medium text-foreground"
          style={{ background: "color-mix(in srgb, var(--color-foreground) 6%, transparent)" }}
        >
          Annuler
        </button>
      </div>
    </form>
  );
}
