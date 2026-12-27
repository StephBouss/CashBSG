import { describe, expect, it } from "vitest";
import { challengeSegments, librevilleDate } from "./challengeProgress";

describe("challengeSegments", () => {
  it("ne remplit pas les jours sans saisie, même quand le temps passe", () => {
    const r = challengeSegments("2027-03-01", new Date("2027-03-04T10:00:00Z"), []);
    expect(r.days).toEqual(["manque", "manque", "manque", "avenir", "avenir", "avenir", "avenir"]);
    expect(r.noted).toBe(0);
  });

  it("compte les jours où une dépense du tracker a été créée", () => {
    const r = challengeSegments("2027-03-01", new Date("2027-03-04T10:00:00Z"), [
      "2027-03-01T08:00:00Z",
      "2027-03-01T09:00:00Z",
      "2027-03-03T12:00:00Z",
      "2027-03-04T07:00:00Z",
    ]);
    expect(r.days).toEqual(["note", "manque", "note", "note", "avenir", "avenir", "avenir"]);
    expect(r.noted).toBe(3);
  });

  it("utilise l'heure de Libreville : 23 h 30 UTC compte pour le lendemain", () => {
    expect(librevilleDate("2027-03-01T23:30:00Z")).toBe("2027-03-02");
    const r = challengeSegments("2027-03-01", new Date("2027-03-02T10:00:00Z"), ["2027-03-01T23:30:00Z"]);
    expect(r.days.slice(0, 2)).toEqual(["manque", "note"]);
  });

  it("ignore les saisies hors de la fenêtre du défi", () => {
    const r = challengeSegments("2027-03-01", new Date("2027-03-08T10:00:00Z"), [
      "2027-02-28T10:00:00Z",
      "2027-03-09T10:00:00Z",
    ]);
    expect(r.noted).toBe(0);
  });
});
