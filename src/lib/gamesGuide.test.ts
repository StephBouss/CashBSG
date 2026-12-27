import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TREE_STAGES } from "@/lib/baobab";
import { GAME_CARDS, GAMES_FAQ, REMINDER_HOURS, REST_DAYS_PER_MONTH, TOUR_STEPS, TOUR_VERSION } from "@/lib/gamesGuide";
import { COUNTRY_TIMEZONES } from "@/lib/timezones";

const sql = readFileSync("supabase/migrations/20261228090000_gamification_serie_baobab.sql", "utf8");
// tour_latest_version() est redéfinie par chaque lot : la dernière migration fait foi.
const latestTourSql = readFileSync("supabase/migrations/20261229090000_gamification_devinez.sql", "utf8");

describe("guide des jeux : mêmes règles que le SQL", () => {
  it("jours de repos par mois", () => {
    expect(sql).toMatch(new RegExp(`c_rest_per_month constant integer := ${REST_DAYS_PER_MONTH};`));
  });

  it("seuils et noms des étapes du baobab", () => {
    const thresholds = sql.match(/v_thresholds integer\[\] := array\[([^\]]+)\]/)?.[1];
    const names = sql.match(/v_names text\[\] := array\[([^\]]+)\]/)?.[1];
    expect(thresholds?.split(",").map((n) => Number(n.trim()))).toEqual(TREE_STAGES.slice(1).map((s) => s.minDays));
    expect(names?.split(",").map((n) => n.trim().replace(/^'|'$/g, ""))).toEqual(TREE_STAGES.slice(1).map((s) => s.name));
  });

  it("heures du rappel", () => {
    expect(sql).toContain(
      `reminder_hour integer not null default ${REMINDER_HOURS.default} check (reminder_hour between ${REMINDER_HOURS.min} and ${REMINDER_HOURS.max})`,
    );
  });

  it("version du parcours", () => {
    // La dernière définition fait foi (le bloc Rollback de l'en-tête en contient une plus ancienne).
    const bodies = [...latestTourSql.matchAll(/create or replace function public\.tour_latest_version\(\)[\s\S]*?\$\$([\s\S]*?)\$\$/g)];
    const body = bodies[bodies.length - 1]?.[1] ?? "";
    expect(body).toMatch(new RegExp(`\\b${TOUR_VERSION}\\b`));
    expect(Math.max(...TOUR_STEPS.map((s) => s.version))).toBe(TOUR_VERSION);
  });

  it("fuseaux : la liste SQL est identique à COUNTRY_TIMEZONES", () => {
    const block = sql.match(/function public\.country_time_zone[\s\S]*?\(values([\s\S]*?)\) as/)?.[1] ?? "";
    const pairs = Object.fromEntries([...block.matchAll(/\('([A-Z]{2})', '([^']+)'\)/g)].map((m) => [m[1], m[2]]));
    expect(pairs).toEqual(COUNTRY_TIMEZONES);
    expect(sql).toContain("'Africa/Libreville'");
  });
});

describe("guide des jeux : fiches complètes", () => {
  it("chaque fiche a un objectif, des étapes et un bénéfice", () => {
    for (const c of GAME_CARDS) {
      expect(c.objective.length).toBeGreaterThan(10);
      expect(c.steps.length).toBeGreaterThanOrEqual(3);
      expect(c.benefit.length).toBeGreaterThan(10);
    }
    expect(GAME_CARDS.map((c) => c.id)).toEqual(["serie", "baobab", "defi-7-jours", "devinez"]);
  });

  it("les textes citent les constantes", () => {
    expect(GAME_CARDS[0].steps[2]).toContain(`${REST_DAYS_PER_MONTH} jours de repos`);
    expect(GAME_CARDS[1].steps[1]).toContain(`${TREE_STAGES.length} étapes`);
    expect(GAME_CARDS[2].steps.join(" ")).toMatch(/accord/);
  });

  it("aucun texte ne parle de montant à atteindre, de classement ou de gain", () => {
    const all = JSON.stringify([GAME_CARDS, GAMES_FAQ, TOUR_STEPS]).toLowerCase();
    expect(all).not.toMatch(/échou|classement des|gagnez|points/);
  });
});
