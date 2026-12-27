import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/useAuth";
import { REFERENCE_QUERY_OPTIONS } from "@/lib/queryConfig";

/** Interrupteur général (app_settings.gamification), ouvert par l'administrateur. */
export function useGamificationSwitch() {
  return useQuery({
    queryKey: ["gamification"],
    ...REFERENCE_QUERY_OPTIONS,
    queryFn: async (): Promise<boolean> => {
      const { data, error } = await supabase.rpc("get_gamification");
      if (error) throw error;
      const row = (Array.isArray(data) ? data[0] : data) as { enabled?: boolean } | undefined;
      return !!row?.enabled;
    },
  });
}

export interface Engagement {
  gamificationEnabled: boolean;
  /** Réglage du compte : « Activer les jeux et la série ». */
  enabled: boolean;
  reminderEnabled: boolean;
  reminderHour: number;
  tourSeenVersion: number;
  tourLatestVersion: number;
}

interface EngagementRow {
  gamification_enabled: boolean;
  enabled: boolean;
  reminder_enabled: boolean;
  reminder_hour: number;
  tour_seen_version: number;
  tour_latest_version: number;
}

export function toEngagement(row: EngagementRow | null | undefined): Engagement {
  return {
    gamificationEnabled: !!row?.gamification_enabled,
    enabled: row?.enabled ?? true,
    reminderEnabled: !!row?.reminder_enabled,
    reminderHour: row?.reminder_hour ?? 19,
    tourSeenVersion: row?.tour_seen_version ?? 0,
    tourLatestVersion: row?.tour_latest_version ?? 0,
  };
}

export function useEngagement() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["engagement", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<Engagement> => {
      const { data, error } = await supabase.rpc("get_my_engagement");
      if (error) throw error;
      return toEngagement(data as EngagementRow);
    },
  });
}

/**
 * Les jeux s'affichent-ils ? Interrupteur général ouvert ET jeux activés sur
 * le compte. `switchOn` seul décide de l'entrée « Jeux » du menu.
 */
export function useGamesActive() {
  const { data: switchOn, isLoading: switchLoading } = useGamificationSwitch();
  const { data: engagement, isLoading: engagementLoading } = useEngagement();
  return {
    loading: switchLoading || (!!switchOn && engagementLoading),
    switchOn: !!switchOn,
    active: !!switchOn && (engagement?.enabled ?? false),
    engagement,
  };
}

export function useSetEngagement() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (patch: { enabled?: boolean; reminderEnabled?: boolean; reminderHour?: number }) => {
      const { data, error } = await supabase.rpc("set_my_engagement", {
        p_enabled: patch.enabled ?? null,
        p_reminder_enabled: patch.reminderEnabled ?? null,
        p_reminder_hour: patch.reminderHour ?? null,
      });
      if (error) throw error;
      return toEngagement(data as EngagementRow);
    },
    onSuccess: (engagement) => {
      queryClient.setQueryData(["engagement", user?.id], engagement);
      queryClient.invalidateQueries({ queryKey: ["streak"] });
    },
  });
}

export type StreakDayState = "suivi" | "repos" | "vide" | "aujourdhui";

export interface Streak {
  today: string;
  current: number;
  best: number;
  totalDays: number;
  todayDone: boolean;
  restDaysLeft: number;
  last7: { day: string; state: StreakDayState }[];
}

interface StreakRow {
  today: string;
  current: number;
  best: number;
  total_days: number;
  today_done: boolean;
  rest_days_left: number;
  last_7: { day: string; state: StreakDayState }[];
}

export function toStreak(row: StreakRow): Streak {
  return {
    today: row.today,
    current: row.current ?? 0,
    best: row.best ?? 0,
    totalDays: row.total_days ?? 0,
    todayDone: !!row.today_done,
    restDaysLeft: row.rest_days_left ?? 0,
    last7: row.last_7 ?? [],
  };
}

/** my_streak() : seule source de vérité (compteurs et jours, jamais d'opérations). */
export function useStreak(enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["streak", user?.id],
    enabled: !!user && enabled,
    queryFn: async (): Promise<Streak> => {
      const { data, error } = await supabase.rpc("my_streak");
      if (error) throw error;
      return toStreak(data as StreakRow);
    },
  });
}

export function useDeclareNoSpendDay() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("declare_no_spend_day");
      if (error) throw error;
      return toStreak(data as StreakRow);
    },
    onSuccess: (streak) => {
      queryClient.setQueryData(["streak", user?.id], streak);
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

export function useMarkTourSeen() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (version: number) => {
      const { error } = await supabase.rpc("mark_tour_seen", { p_version: version });
      if (error) throw error;
      return version;
    },
    onSuccess: (version) => {
      queryClient.setQueryData<Engagement>(["engagement", user?.id], (old) =>
        old ? { ...old, tourSeenVersion: Math.max(old.tourSeenVersion, version) } : old,
      );
    },
  });
}

/**
 * Données dont le rafraîchissement suit une écriture (tracker, dépenses,
 * revenus, récurrences, épargne, objectifs, bouton « + ») : chaque fois
 * qu'elles sont relues, la série l'est aussi, sans recharger la page.
 */
export const STREAK_SOURCE_KEYS = [
  "expenses",
  "incomes",
  "expense-tracker",
  "recurring-transactions",
  "savings-movements",
  "savings-accounts",
  "savings-account-balance",
  "goals",
  "financial-summary",
];

/** À monter une fois (AppLayout). */
export function useStreakAutoRefresh() {
  const queryClient = useQueryClient();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTotal = useRef<number | null>(null);

  useEffect(() => {
    const cache = queryClient.getQueryCache();
    const unsubscribe = cache.subscribe((event) => {
      if (event.type !== "updated" || event.action.type !== "success") return;
      const key = String(event.query.queryKey[0]);
      if (key === "streak") {
        // Nouvelle étape du baobab : la notification est créée côté serveur.
        const total = (event.query.state.data as Streak | undefined)?.totalDays ?? null;
        if (lastTotal.current !== null && total !== null && total > lastTotal.current) {
          queryClient.invalidateQueries({ queryKey: ["notifications"] });
        }
        lastTotal.current = total;
        return;
      }
      // Première lecture d'une liste : pas d'écriture, rien à faire.
      if (!STREAK_SOURCE_KEYS.includes(key) || event.query.state.dataUpdateCount < 2) return;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => queryClient.invalidateQueries({ queryKey: ["streak"] }), 300);
    });
    return () => {
      unsubscribe();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [queryClient]);
}
