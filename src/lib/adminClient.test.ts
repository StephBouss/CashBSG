import { describe, expect, it } from "vitest";
import { accountAge, auditLabel, daysUntil, fromDateInput, toDateInput } from "./adminClient";

const NOW = new Date(2026, 11, 17, 12, 0, 0);

describe("accountAge", () => {
  it("affiche aujourd'hui puis les jours", () => {
    expect(accountAge(new Date(2026, 11, 17, 8).toISOString(), NOW)).toBe("aujourd'hui");
    expect(accountAge(new Date(2026, 11, 16, 11).toISOString(), NOW)).toBe("1 jour");
    expect(accountAge(new Date(2026, 11, 7, 12).toISOString(), NOW)).toBe("10 jours");
  });

  it("passe aux mois puis aux années", () => {
    expect(accountAge(new Date(2026, 9, 10).toISOString(), NOW)).toBe("2 mois");
    expect(accountAge(new Date(2025, 11, 17).toISOString(), NOW)).toBe("1 an");
    expect(accountAge(new Date(2024, 8, 1).toISOString(), NOW)).toBe("2 ans et 3 mois");
  });
});

describe("daysUntil", () => {
  it("compte les jours restants ou dépassés", () => {
    expect(daysUntil(null, NOW)).toBeNull();
    expect(daysUntil(new Date(2026, 11, 27, 12).toISOString(), NOW)).toBe(10);
    expect(daysUntil(new Date(2026, 11, 15, 12).toISOString(), NOW)).toBe(-2);
  });
});

describe("auditLabel", () => {
  const id = "11111111-2222-3333-4444-555555555555";
  it("rend lisible les actions connues sans répéter l'identifiant", () => {
    expect(auditLabel(`client_modifie:${id}:nom, formule free→pro`, id)).toBe("Fiche modifiée — nom, formule free→pro");
    expect(auditLabel(`mois_offert:${id}:guarantee`, id)).toBe("Mois offert — guarantee");
  });
  it("garde une action inconnue lisible", () => {
    expect(auditLabel(`autre_action:${id}`, id)).toBe("autre action");
  });
});

describe("dates du formulaire", () => {
  it("fait l'aller-retour date ISO ↔ champ date", () => {
    expect(toDateInput(null)).toBe("");
    expect(fromDateInput("")).toBeNull();
    const iso = fromDateInput("2027-01-31");
    expect(iso).not.toBeNull();
    expect(toDateInput(iso)).toBe("2027-01-31");
  });
});
