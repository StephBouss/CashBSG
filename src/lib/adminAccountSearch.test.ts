import { describe, expect, it } from "vitest";
import type { AdminUserRow } from "@/hooks/useAdminDashboard";
import { filterAccounts, matchesAccount, paginateAccounts } from "./adminAccountSearch";

function row(over: Partial<AdminUserRow>): AdminUserRow {
  return {
    id: "x",
    nom: null,
    email: null,
    pays: null,
    whatsapp: null,
    devise: "FCFA",
    plan: "free",
    isAdmin: false,
    status: "actif",
    createdAt: "2026-12-01T00:00:00Z",
    lastSignInAt: null,
    revenusMois: 0,
    depensesMois: 0,
    messagesIaMois: 0,
    tokensIaTotal: 0,
    objectifs: 0,
    objectifsAtteints: 0,
    ...over,
  };
}

const awa = row({ id: "a", nom: "Awa Ndiaye", email: "awa@exemple.test", whatsapp: "+24107482606", plan: "pro" });
const stephane = row({ id: "s", nom: "Stéphane Boussougou", email: "steph@exemple.test", plan: "free" });

describe("matchesAccount", () => {
  it("trouve par nom, sans tenir compte des accents ni de la casse", () => {
    expect(matchesAccount(stephane, "stephane")).toBe(true);
    expect(matchesAccount(stephane, "BOUSS")).toBe(true);
    expect(matchesAccount(awa, "stephane")).toBe(false);
  });

  it("trouve par e-mail", () => {
    expect(matchesAccount(awa, "awa@exemple")).toBe(true);
  });

  it("trouve par offre, en français ou par code", () => {
    expect(matchesAccount(awa, "pro")).toBe(true);
    expect(matchesAccount(stephane, "gratuit")).toBe(true);
    expect(matchesAccount(stephane, "pro")).toBe(false);
  });

  it("trouve par téléphone, quel que soit le format saisi", () => {
    expect(matchesAccount(awa, "07 48 26 06")).toBe(true);
    expect(matchesAccount(awa, "+241 07 48")).toBe(true);
    expect(matchesAccount(awa, "0748")).toBe(true);
    expect(matchesAccount(awa, "99 99 99")).toBe(false);
    // Moins de 3 chiffres : trop vague, pas de correspondance par téléphone.
    expect(matchesAccount(awa, "07")).toBe(false);
    expect(matchesAccount(stephane, "0748")).toBe(false);
  });

  it("exige que chaque mot corresponde", () => {
    expect(matchesAccount(awa, "awa pro")).toBe(true);
    expect(matchesAccount(awa, "awa gratuit")).toBe(false);
  });

  it("une recherche vide garde tout le monde", () => {
    expect(matchesAccount(awa, "   ")).toBe(true);
  });
});

describe("filterAccounts", () => {
  it("combine la recherche et le filtre d'offre", () => {
    expect(filterAccounts([awa, stephane], "", "pro").map((u) => u.id)).toEqual(["a"]);
    expect(filterAccounts([awa, stephane], "steph", "pro")).toEqual([]);
    expect(filterAccounts([awa, stephane], "", "all")).toHaveLength(2);
  });
});

describe("paginateAccounts", () => {
  const many = Array.from({ length: 23 }, (_, i) => row({ id: String(i) }));

  it("découpe par lots de 10", () => {
    const p1 = paginateAccounts(many, 1);
    expect(p1.items.map((u) => u.id)).toEqual(["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"]);
    expect(p1).toMatchObject({ page: 1, pageCount: 3, from: 1, to: 10, total: 23 });
    const p3 = paginateAccounts(many, 3);
    expect(p3.items).toHaveLength(3);
    expect(p3).toMatchObject({ from: 21, to: 23 });
  });

  it("ramène une page hors bornes à la dernière ou à la première", () => {
    expect(paginateAccounts(many, 9).page).toBe(3);
    expect(paginateAccounts(many, 0).page).toBe(1);
  });

  it("gère une liste vide", () => {
    expect(paginateAccounts([], 1)).toMatchObject({ items: [], page: 1, pageCount: 1, from: 0, to: 0, total: 0 });
  });
});
