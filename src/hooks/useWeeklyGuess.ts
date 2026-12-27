import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/useAuth";

export interface GuessResult {
  weekStart: string;
  categoryName: string | null;
  guess: number;
  actual: number;
  label: string;
}

/** État renvoyé par get_weekly_guess() : jamais le montant réel avant la réponse. */
export type WeeklyGuess =
  | { status: "disabled" }
  | { status: "closed"; opensOn: string; lastResult: GuessResult | null }
  | { status: "not_enough"; lastResult: GuessResult | null }
  | { status: "question"; weekStart: string; kind: "category" | "total"; categoryName: string | null }
  | ({ status: "answered"; kind: "category" | "total" } & GuessResult);

interface ResultRow {
  week_start: string;
  category_name: string | null;
  guess: number | string;
  actual: number | string;
  label: string;
}

type Row = {
  status: WeeklyGuess["status"];
  opens_on?: string;
  last_result?: ResultRow | null;
  week_start?: string;
  kind?: "category" | "total";
  category_name?: string | null;
} & Partial<ResultRow>;

function toResult(r: ResultRow | null | undefined): GuessResult | null {
  if (!r) return null;
  return {
    weekStart: r.week_start,
    categoryName: r.category_name ?? null,
    guess: Number(r.guess),
    actual: Number(r.actual),
    label: r.label,
  };
}

export function toWeeklyGuess(row: Row | null | undefined): WeeklyGuess {
  switch (row?.status) {
    case "closed":
      return { status: "closed", opensOn: row.opens_on ?? "", lastResult: toResult(row.last_result) };
    case "not_enough":
      return { status: "not_enough", lastResult: toResult(row.last_result) };
    case "question":
      return { status: "question", weekStart: row.week_start ?? "", kind: row.kind ?? "total", categoryName: row.category_name ?? null };
    case "answered":
      return { status: "answered", kind: row.kind ?? "total", ...toResult(row as ResultRow)! };
    default:
      return { status: "disabled" };
  }
}

export function useWeeklyGuess(enabled = true) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["weekly-guess", user?.id],
    enabled: !!user && enabled,
    queryFn: async (): Promise<WeeklyGuess> => {
      const { data, error } = await supabase.rpc("get_weekly_guess");
      if (error) throw error;
      return toWeeklyGuess(data as Row);
    },
  });
}

export function useSubmitWeeklyGuess() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (amount: number) => {
      const { data, error } = await supabase.rpc("submit_weekly_guess", { p_amount: amount });
      if (error) throw error;
      return toWeeklyGuess(data as Row);
    },
    onSuccess: (state) => queryClient.setQueryData(["weekly-guess", user?.id], state),
  });
}

const SEEN_KEY = (week: string) => `iwadu_guess_seen_${week}`;

/** Résultat déjà vu sur cet appareil : la carte du tableau de bord disparaît. */
export function guessResultSeen(week: string): boolean {
  try {
    return window.localStorage.getItem(SEEN_KEY(week)) === "1";
  } catch {
    return false;
  }
}

export function markGuessResultSeen(week: string) {
  try {
    window.localStorage.setItem(SEEN_KEY(week), "1");
  } catch {
    // stockage indisponible
  }
}
