import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useAuth } from "@/hooks/useAuth";
import { createIncome } from "@/hooks/useIncomes";
import type { Category } from "@/types/budget";

const incomeSchema = z.object({
  nom: z.string().min(1, "Le nom est requis"),
  montant: z.coerce.number().positive("Le montant doit être positif"),
  categoryId: z.string().optional(),
  date: z.string().min(1, "La date est requise"),
  frequence: z.string().optional(),
});

// z.coerce : l'entrée du formulaire (texte saisi) diffère de la sortie validée.
type FormInput = z.input<typeof incomeSchema>;
type IncomeFormValues = z.output<typeof incomeSchema>;

interface IncomeFormProps {
  categories: Category[];
  onCreated: () => void;
}

export function IncomeForm({ categories, onCreated }: IncomeFormProps) {
  const { user } = useAuth();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormInput, unknown, IncomeFormValues>({ resolver: zodResolver(incomeSchema) });

  const onSubmit = async (values: IncomeFormValues) => {
    if (!user) return;
    await createIncome(user.id, {
      nom: values.nom,
      montant: values.montant,
      categoryId: values.categoryId,
      date: values.date,
      frequence: values.frequence,
    });
    reset();
    onCreated();
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
      <input
        {...register("nom")}
        placeholder="Nom du revenu"
        className="rounded-2xl border border-black/10 bg-white/70 px-4 py-2 text-foreground placeholder:text-muted-foreground"
      />
      <input
        {...register("montant")}
        type="number"
        placeholder="Montant (FCFA)"
        className="rounded-2xl border border-black/10 bg-white/70 px-4 py-2 text-foreground placeholder:text-muted-foreground"
      />
      <select
        {...register("categoryId")}
        className="rounded-2xl border border-black/10 bg-white/70 px-4 py-2 text-foreground"
      >
        <option value="">Catégorie</option>
        {categories.map((category) => (
          <option key={category.id} value={category.id}>
            {category.nom}
          </option>
        ))}
      </select>
      <input
        {...register("date")}
        type="date"
        className="rounded-2xl border border-black/10 bg-white/70 px-4 py-2 text-foreground"
      />
      <select
        {...register("frequence")}
        className="rounded-2xl border border-black/10 bg-white/70 px-4 py-2 text-foreground"
      >
        <option value="">Une seule fois</option>
        <option value="quotidien">Quotidien</option>
        <option value="hebdomadaire">Hebdomadaire</option>
        <option value="mensuel">Mensuel</option>
        <option value="annuel">Annuel</option>
      </select>
      <button
        type="submit"
        disabled={isSubmitting}
        className="rounded-2xl bg-primary px-4 py-2 font-medium text-white hover:opacity-90 sm:col-span-4"
      >
        Ajouter le revenu
      </button>
      {Object.values(errors).map((error, i) => (
        <p key={i} className="text-sm text-danger sm:col-span-4">
          {error?.message as string}
        </p>
      ))}
    </form>
  );
}
