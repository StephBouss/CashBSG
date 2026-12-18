import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonthsClamped,
  countOccurrences,
  describeRecurrence,
  earliestRecurrenceStart,
  isRecurrenceFrequence,
  listOccurrences,
  monthEnd,
  occurrenceDate,
  recurrenceState,
  toMonthValue,
} from "./recurrence";

describe("earliestRecurrenceStart", () => {
  it("remonte d'un an au plus", () => {
    expect(earliestRecurrenceStart("2026-12-18")).toBe("2025-12-18");
    expect(earliestRecurrenceStart("2028-02-29")).toBe("2027-02-28");
    expect(earliestRecurrenceStart("2027-01-01")).toBe("2026-01-01");
  });
});

describe("addMonthsClamped", () => {
  it("garde le même jour quand il existe", () => {
    expect(addMonthsClamped("2026-12-15", 1)).toBe("2027-01-15");
    expect(addMonthsClamped("2026-12-15", 13)).toBe("2028-01-15");
  });

  it("ramène au dernier jour des mois courts", () => {
    expect(addMonthsClamped("2027-01-31", 1)).toBe("2027-02-28");
    expect(addMonthsClamped("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonthsClamped("2027-01-31", 3)).toBe("2027-04-30");
    expect(addMonthsClamped("2027-03-30", -1)).toBe("2027-02-28");
  });
});

describe("occurrenceDate", () => {
  it("calcule toujours depuis la date de début (pas de dérive au 28)", () => {
    expect(occurrenceDate("2027-01-31", "mensuel", 1)).toBe("2027-02-28");
    expect(occurrenceDate("2027-01-31", "mensuel", 2)).toBe("2027-03-31");
  });

  it("gère les fréquences quotidienne, hebdomadaire et annuelle", () => {
    expect(occurrenceDate("2026-12-30", "quotidien", 3)).toBe("2027-01-02");
    expect(occurrenceDate("2026-12-28", "hebdomadaire", 1)).toBe("2027-01-04");
    expect(occurrenceDate("2024-02-29", "annuel", 1)).toBe("2025-02-28");
    expect(occurrenceDate("2024-02-29", "annuel", 4)).toBe("2028-02-29");
  });
});

describe("listOccurrences", () => {
  it("liste les échéances d'une série sans fin", () => {
    expect(listOccurrences({ dateDebut: "2026-10-31", frequence: "mensuel", dateFin: null }, 4)).toEqual([
      "2026-10-31",
      "2026-11-30",
      "2026-12-31",
      "2027-01-31",
    ]);
  });

  it("s'arrête à la date de fin incluse", () => {
    expect(
      listOccurrences({ dateDebut: "2026-12-28", frequence: "mensuel", dateFin: monthEnd("2027-02") }, 12)
    ).toEqual(["2026-12-28", "2027-01-28", "2027-02-28"]);
  });

  it("ne renvoie rien si la fin précède le début", () => {
    expect(listOccurrences({ dateDebut: "2026-12-28", frequence: "mensuel", dateFin: "2026-11-30" }, 3)).toEqual([]);
  });
});

describe("countOccurrences", () => {
  it("compte les occurrences d'une série bornée, null si sans fin", () => {
    expect(countOccurrences({ dateDebut: "2026-12-15", frequence: "mensuel", dateFin: monthEnd("2027-12") })).toBe(13);
    expect(countOccurrences({ dateDebut: "2026-12-15", frequence: "mensuel", dateFin: null })).toBeNull();
    expect(countOccurrences({ dateDebut: "2026-12-15", frequence: "mensuel", dateFin: "2026-12-01" })).toBe(0);
  });
});

describe("monthEnd / toMonthValue", () => {
  it("renvoie le dernier jour du mois choisi", () => {
    expect(monthEnd("2027-02")).toBe("2027-02-28");
    expect(monthEnd("2028-02")).toBe("2028-02-29");
    expect(monthEnd("2027-12")).toBe("2027-12-31");
    expect(toMonthValue("2027-03-31")).toBe("2027-03");
  });

  it("refuse une valeur invalide", () => {
    expect(() => monthEnd("2027-3")).toThrow();
  });
});

describe("addDays", () => {
  it("traverse les changements de mois et d'année", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });
});

describe("describeRecurrence", () => {
  it("décrit une série mensuelle sans fin", () => {
    expect(describeRecurrence({ dateDebut: "2026-12-05", frequence: "mensuel", dateFin: null })).toBe(
      "Chaque mois, le 5 · sans date de fin"
    );
  });

  it("signale le report au dernier jour pour les jours > 28 et la fin", () => {
    expect(describeRecurrence({ dateDebut: "2026-12-31", frequence: "mensuel", dateFin: "2027-03-31" })).toBe(
      "Chaque mois, le 31 (ou dernier jour du mois) · jusqu'en mars 2027"
    );
  });

  it("écrit 1er pour le premier du mois", () => {
    expect(describeRecurrence({ dateDebut: "2027-01-01", frequence: "mensuel", dateFin: null })).toMatch(/^Chaque mois, le 1er/);
  });
});

describe("recurrenceState", () => {
  it("distingue active, arrêtée et terminée", () => {
    expect(recurrenceState({ actif: true, dateFin: null }, "2026-12-15")).toBe("active");
    expect(recurrenceState({ actif: true, dateFin: "2026-12-31" }, "2026-12-15")).toBe("active");
    expect(recurrenceState({ actif: true, dateFin: "2026-11-30" }, "2026-12-15")).toBe("terminee");
    expect(recurrenceState({ actif: false, dateFin: null }, "2026-12-15")).toBe("arretee");
  });
});

describe("isRecurrenceFrequence", () => {
  it("valide les fréquences connues", () => {
    expect(isRecurrenceFrequence("mensuel")).toBe(true);
    expect(isRecurrenceFrequence("bimensuel")).toBe(false);
    expect(isRecurrenceFrequence(null)).toBe(false);
  });
});
