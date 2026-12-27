import type { Page, Route } from "@playwright/test";

/** Supabase simulé : état modifiable par chaque test, journal des appels RPC. */
export interface MockState {
  gamesOn: boolean;
  enabled: boolean;
  tourSeen: number;
  todayDone: boolean;
  theme: string;
  /** Jeu de la semaine : fermé, question prête, ou déjà répondu. */
  guess: "closed" | "question" | "answered";
  guessValue: number | null;
  calls: { name: string; body: unknown }[];
}

export function defaultState(p: Partial<MockState> = {}): MockState {
  return { gamesOn: true, enabled: true, tourSeen: 0, todayDone: false, theme: "default", guess: "closed", guessValue: null, calls: [], ...p };
}

const USER_ID = "00000000-0000-4000-8000-000000000001";
const HOST = "mock-iwadu.supabase.co";
const STORAGE_KEY = "sb-mock-iwadu-auth-token";

function b64url(o: object) {
  return Buffer.from(JSON.stringify(o)).toString("base64url");
}

const exp = Math.floor(Date.now() / 1000) + 3600 * 24;
const user = {
  id: USER_ID,
  aud: "authenticated",
  role: "authenticated",
  email: "testeur@example.com",
  created_at: "2026-12-01T10:00:00Z",
  app_metadata: { provider: "email" },
  user_metadata: {},
};
const session = {
  access_token: `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url({ sub: USER_ID, role: "authenticated", exp, aud: "authenticated", email: user.email })}.c2ln`,
  refresh_token: "mock-refresh",
  token_type: "bearer",
  expires_in: 3600 * 24,
  expires_at: exp,
  user,
};

function today() {
  return new Date().toISOString().slice(0, 10);
}

function streak(s: MockState) {
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.now() - (6 - i) * 86_400_000).toISOString().slice(0, 10);
    const state = i === 6 ? (s.todayDone ? "suivi" : "aujourdhui") : i === 3 ? "repos" : "suivi";
    return { day: d, state };
  });
  return {
    today: today(),
    current: s.todayDone ? 6 : 5,
    best: 12,
    total_days: s.todayDone ? 19 : 18,
    today_done: s.todayDone,
    rest_days_left: 1,
    last_7: days,
  };
}

function profile(s: MockState) {
  return {
    id: USER_ID,
    nom: "Awa Testeur",
    prenom: "Awa",
    nom_famille: "Testeur",
    terms_accepted_at: "2026-12-01T10:00:00Z",
    devise: "FCFA",
    langue: "fr",
    theme: s.theme,
    pays: "GA",
    is_admin: false,
    plan: "pro",
    plan_expires_at: null,
    founder_price_locked: false,
    whatsapp: "+24107712345",
    ai_consent_at: null,
    plan_chosen_at: "2026-12-01T10:00:00Z",
  };
}

function engagement(s: MockState) {
  return {
    gamification_enabled: s.gamesOn,
    enabled: s.enabled,
    reminder_enabled: false,
    reminder_hour: 19,
    tour_seen_version: s.tourSeen,
    tour_latest_version: 2,
  };
}

const WEEK = "2027-03-01";
function weekly(s: MockState) {
  if (s.guess === "closed") return { status: "closed", opens_on: "2027-03-07", last_result: null };
  if (s.guess === "question") return { status: "question", week_start: WEEK, kind: "category", category_name: "Transport" };
  const guess = s.guessValue ?? 10000;
  const actual = 14500;
  const gap = Math.abs(guess - actual) / actual;
  const label = gap <= 0.1 ? "En plein dans le mille !" : gap <= 0.25 ? "Tout près !" : gap <= 0.5 ? "Pas loin." : "Surprise !";
  return { status: "answered", week_start: WEEK, kind: "category", category_name: "Transport", guess, actual, label };
}

function rpc(name: string, body: Record<string, unknown>, s: MockState): unknown {
  switch (name) {
    case "get_gamification":
      return [{ enabled: s.gamesOn }];
    case "get_my_engagement":
      return engagement(s);
    case "set_my_engagement":
      if (typeof body.p_enabled === "boolean") s.enabled = body.p_enabled;
      return engagement(s);
    case "my_streak":
      return streak(s);
    case "declare_no_spend_day":
      s.todayDone = true;
      return streak(s);
    case "mark_tour_seen":
      s.tourSeen = Number(body.p_version);
      return engagement(s);
    case "get_weekly_guess":
      return weekly(s);
    case "submit_weekly_guess":
      s.guess = "answered";
      s.guessValue = Number(body.p_amount);
      return weekly(s);
    case "get_beta_test":
      return [{ active: false, ends_at: null, ai_weekly_limit: null, offer_active: false, offer_discount_pct: 0, offer_months: 0, offer_plans: [], offer_valid_until: null }];
    default:
      return null;
  }
}

async function handle(route: Route, s: MockState) {
  const req = route.request();
  const url = new URL(req.url());
  const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
    route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-expose-headers": "content-range", ...headers }, body: JSON.stringify(body) });

  if (req.method() === "OPTIONS")
    return route.fulfill({
      status: 204,
      headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" },
    });

  const path = url.pathname;
  if (path.startsWith("/auth/v1/user")) return json(200, user);
  if (path.startsWith("/auth/v1/token")) return json(200, session);
  if (path.startsWith("/auth/v1/logout")) return route.fulfill({ status: 204 });
  if (path.startsWith("/functions/v1/")) return json(200, {});

  if (path.startsWith("/rest/v1/rpc/")) {
    const name = path.slice("/rest/v1/rpc/".length);
    const body = (req.postDataJSON?.() ?? {}) as Record<string, unknown>;
    s.calls.push({ name, body });
    return json(200, rpc(name, body, s));
  }

  if (path.startsWith("/rest/v1/")) {
    const table = path.slice("/rest/v1/".length);
    const wantsObject = (req.headers()["accept"] ?? "").includes("vnd.pgrst.object");
    // Compteurs de l'onboarding (head + count) : un revenu et une dépense.
    if (req.method() === "HEAD") return route.fulfill({ status: 200, headers: { "content-range": "0-0/1", "access-control-allow-origin": "*", "access-control-expose-headers": "content-range" } });
    const rows = table === "profiles" ? [profile(s)] : [];
    if (wantsObject) return rows[0] ? json(200, rows[0]) : json(406, { code: "PGRST116", message: "no rows" });
    return json(200, rows, { "content-range": `0-${Math.max(rows.length - 1, 0)}/${rows.length}` });
  }
  return json(404, {});
}

/** Installe le faux Supabase et une session connectée. Bloque toute autre adresse Supabase. */
export async function mockSupabase(page: Page, s: MockState) {
  await page.route(/supabase\.(co|in)/, async (route) => {
    const host = new URL(route.request().url()).host;
    if (host !== HOST) return route.abort("blockedbyclient");
    return handle(route, s);
  });
  await page.routeWebSocket(/supabase\.co/, () => {
    // Temps réel : aucune connexion.
  });
  await page.addInitScript(
    ([key, value, theme]) => {
      window.localStorage.setItem(key, value);
      window.localStorage.setItem("iwadu-theme", theme);
    },
    [STORAGE_KEY, JSON.stringify(session), s.theme] as const,
  );
}
