import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { Link } from "react-router-dom";
import { Icon } from "@/components/ui/Icon";
import { AmountInput } from "@/components/ui/AmountInput";
import { GlassCard } from "@/components/ui/GlassCard";
import { useAuth } from "@/hooks/useAuth";
import { createTrackedExpense } from "@/hooks/useExpenseTracker";
import type { Category } from "@/types/budget";

const schema = z.object({
  nom: z.string().min(1, "Le nom de la dépense est requis"),
  categoryId: z.string().min(1, "La catégorie est requise"),
  montant: z.coerce.number().positive("Le coût doit être positif"),
});

// z.coerce : l'entrée du formulaire (texte saisi) diffère de la sortie validée.
type FormInput = z.input<typeof schema>;
type FormValues = z.output<typeof schema>;

interface TrackerFormProps {
  categories: Category[];
  onCreated: () => void;
  limitReached: boolean;
  limit: number | null;
}

export function TrackerForm({ categories, onCreated, limitReached, limit }: TrackerFormProps) {
  const { user } = useAuth();
  const depenseCategories = categories.filter((c) => c.type === "depense");
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormInput, unknown, FormValues>({ resolver: zodResolver(schema) });

  const onSubmit = async (values: FormValues) => {
    if (!user || limitReached) return;
    setServerError(null);
    try {
      await createTrackedExpense(user.id, {
        nom: values.nom,
        categoryId: values.categoryId,
        montant: values.montant,
      });
      reset({ nom: "", categoryId: "", montant: undefined });
      onCreated();
    } catch (err) {
      setServerError((err as Error).message);
    }
  };

  return (
    <GlassCard tone="warning" className="p-5 mb-6">
      <div className="flex items-center gap-2 mb-1">
        <span
          className="flex h-7 w-7 items-center justify-center rounded-full text-white"
          style={{ background: "linear-gradient(135deg, var(--accent-action-from), var(--accent-action-to))" }}
        >
          <Icon i="zap" size={14} />
        </span>
        <p className="text-sm font-semibold text-foreground">Nouvelle dépense</p>
      </div>
      <p className="text-xs text-muted-foreground mb-4">
        Pour une dépense déjà réglée, à saisir en un instant. Pour une facture à échéance à venir, utilisez la page Dépenses.
      </p>

      {limitReached && (
        <p className="text-xs mb-4" style={{ color: "#B91C1C" }}>
          Vous avez atteint la limite de {limit} entrées du Tracker ce mois-ci pour votre formule.{" "}
          <Link to="/app/mise-a-niveau" className="underline font-medium">
            Passez à un plan supérieur
          </Link>
          .
        </p>
      )}
      {serverError && <p className="text-xs text-danger mb-4">{serverError}</p>}

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col sm:flex-row sm:items-start gap-4">
        <div className="flex-1 min-w-0">
          <label htmlFor="tracker-nom" className="text-xs font-semibold text-foreground block mb-1.5">Nom de la dépense</label>
          <div
            className="flex items-center gap-3 px-4 py-3 rounded-lg text-sm"
            style={{ background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.7)", border: "1px solid rgba(0,0,0,0.08)" }}
          >
            <Icon i="edit-2" size={14} />
            <input
              id="tracker-nom"
              {...register("nom")}
              placeholder="Ex: Déjeuner"
              className="flex-1 bg-transparent outline-none text-foreground placeholder:text-muted-foreground min-w-0"
            />
          </div>
          {errors.nom && <p className="text-xs text-danger mt-1">{errors.nom.message}</p>}
        </div>

        <div className="flex-1 min-w-0">
          <label htmlFor="tracker-category" className="text-xs font-semibold text-foreground block mb-1.5">Catégorie</label>
          <div
            className="flex items-center justify-between px-4 py-3 rounded-lg text-sm"
            style={{ background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.7)", border: "1px solid rgba(0,0,0,0.08)" }}
          >
            <select
              id="tracker-category"
              {...register("categoryId")}
              defaultValue=""
              className="flex-1 bg-transparent outline-none text-foreground min-w-0"
            >
              <option value="" disabled>
                Sélectionner
              </option>
              {depenseCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nom}
                </option>
              ))}
            </select>
            <Icon i="chevron-down" size={14} />
          </div>
          {errors.categoryId && <p className="text-xs text-danger mt-1">{errors.categoryId.message}</p>}
        </div>

        <div className="flex-1 min-w-0">
          <label htmlFor="tracker-montant" className="text-xs font-semibold text-foreground block mb-1.5">Coût total (FCFA)</label>
          <div
            className="flex items-center gap-3 px-4 py-3 rounded-lg text-sm"
            style={{ background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.7)", border: "1px solid rgba(0,0,0,0.08)" }}
          >
            <Controller
              control={control}
              name="montant"
              render={({ field }) => (
                <AmountInput
                  id="tracker-montant"
                  value={field.value as number | undefined}
                  onChange={field.onChange}
                  placeholder="0"
                  className="flex-1 bg-transparent outline-none text-foreground placeholder:text-muted-foreground min-w-0"
                />
              )}
            />
            <span className="text-xs font-semibold text-muted-foreground">FCFA</span>
          </div>
          {errors.montant && <p className="text-xs text-danger mt-1">{errors.montant.message}</p>}
        </div>

        <div className="flex-shrink-0 sm:pt-6">
          <button
            type="submit"
            disabled={isSubmitting || limitReached}
            className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-semibold text-sm text-white transition-transform hover:-translate-y-px disabled:opacity-60"
            style={{
              background: "linear-gradient(135deg, var(--accent-action-from), var(--accent-action-to))",
              boxShadow: "0 8px 22px rgba(194,65,12,0.3)",
            }}
          >
            <Icon i="zap" size={14} className="text-white" />
            Tracker dépense
          </button>
        </div>
      </form>
    </GlassCard>
  );
}
