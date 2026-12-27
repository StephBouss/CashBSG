import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import type { Profile } from "@/types/budget";
import { useAuth } from "@/hooks/useAuth";
import { REFERENCE_QUERY_OPTIONS } from "@/lib/queryConfig";
import { setCurrentCountry } from "@/lib/timezones";

export function useProfile() {
  const { user } = useAuth();

  const query = useQuery({
    queryKey: ["profile", user?.id],
    enabled: !!user,
    ...REFERENCE_QUERY_OPTIONS,
    queryFn: async (): Promise<Profile> => {
      const { data, error } = await supabase
        .from("profiles")
        .select("id, nom, prenom, nom_famille, terms_accepted_at, devise, langue, theme, pays, is_admin, plan, plan_expires_at, founder_price_locked, whatsapp, ai_consent_at, plan_chosen_at")
        .eq("id", user!.id)
        .single();

      if (error) throw error;
      setCurrentCountry(data.pays);

      return {
        id: data.id,
        nom: data.nom,
        prenom: data.prenom ?? null,
        nomFamille: data.nom_famille ?? null,
        termsAcceptedAt: data.terms_accepted_at ?? null,
        devise: data.devise,
        langue: data.langue,
        theme: data.theme,
        pays: data.pays,
        isAdmin: data.is_admin,
        plan: data.plan,
        planExpiresAt: data.plan_expires_at,
        founderPriceLocked: data.founder_price_locked ?? false,
        whatsapp: data.whatsapp,
        aiConsentAt: data.ai_consent_at ?? null,
        planChosenAt: data.plan_chosen_at ?? null,
      };
    },
  });

  // Le prénom et le nom d'un compte Google sont désormais posés par
  // handle_new_user() ; ce qui manque est demandé par la popup
  // « Complétez votre profil » (CompleteProfileModal).
  return query;
}

export interface CompleteProfileInput {
  prenom: string;
  nom: string;
  pays: string;
  /** Numéro international déjà construit (« +241… »). */
  whatsapp: string;
  acceptTerms: boolean;
}

/**
 * Enregistre l'identité du profil via complete_my_profile (popup et
 * Paramètres). L'erreur Supabase est relancée telle quelle : son `hint`
 * nomme le champ fautif (voir serverFieldOf).
 */
export function useCompleteProfile(options: { deferRefresh?: boolean } = {}) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  // deferRefresh : la popup rafraîchit le profil elle-même, après son
  // animation de fermeture (sinon elle disparaîtrait d'un coup).
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["profile", user?.id] });

  const mutation = useMutation({
    mutationFn: async (input: CompleteProfileInput) => {
      const { error } = await supabase.rpc("complete_my_profile", {
        p_prenom: input.prenom,
        p_nom: input.nom,
        p_pays: input.pays,
        p_whatsapp: input.whatsapp,
        p_accept_terms: input.acceptTerms,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      if (!options.deferRefresh) return refresh();
    },
  });
  return { ...mutation, refresh };
}

/**
 * Le numéro est-il libre ? (un numéro = un seul compte). En cas d'erreur
 * réseau, on laisse passer : le serveur revérifie de toute façon à
 * l'enregistrement (déclencheur profiles_phone_unique_guard).
 */
export async function isPhoneAvailable(phone: string): Promise<boolean> {
  const { data, error } = await supabase.rpc("phone_is_available", { p_whatsapp: phone });
  if (error) return true;
  return data !== false;
}

export async function updateProfilePreferences(
  userId: string,
  patch: Partial<{ theme: string; langue: string; pays: string; devise: string }>
) {
  const { error } = await supabase.from("profiles").update(patch).eq("id", userId);
  if (error) throw error;
}

export function useUpdateProfilePreferences() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return async (patch: Partial<{ theme: string; langue: string; pays: string; devise: string }>) => {
    if (!user) return;
    await updateProfilePreferences(user.id, patch);
    queryClient.invalidateQueries({ queryKey: ["profile", user.id] });
  };
}

/** Donne (true) ou retire (false) le consentement à l'assistant IA. */
export function useSetAiConsent() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (consent: boolean) => {
      const { error } = await supabase.rpc("set_ai_consent", { p_consent: consent });
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["profile", user?.id] }),
  });
}

/** Choix de la formule Gratuite à l'inscription : le compte entre dans l'app. */
export function useChooseFreePlan() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("profiles")
        .update({ plan_chosen_at: new Date().toISOString() })
        .eq("id", user!.id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["profile", user?.id] }),
  });
}
