import { describe, expect, it } from "vitest";
import { todayInTimeZone } from "./timezones";

describe("todayInTimeZone", () => {
  it("à 00 h 30 à Libreville, donne la date locale et non la veille (UTC)", () => {
    // 00 h 30 à Libreville (UTC+1) = 23 h 30 UTC la veille.
    expect(todayInTimeZone("GA", new Date("2027-03-01T23:30:00Z"))).toBe("2027-03-02");
  });

  it("à 23 h 30 à New York, reste sur la date locale alors qu'il est déjà demain en UTC", () => {
    // 23 h 30 à New York (UTC-5 en mars avant l'heure d'été) = 04 h 30 UTC le lendemain.
    expect(todayInTimeZone("US", new Date("2027-03-02T04:30:00Z"))).toBe("2027-03-01");
  });

  it("se rabat sur Libreville pour un pays inconnu", () => {
    expect(todayInTimeZone(null, new Date("2027-03-01T23:30:00Z"))).toBe("2027-03-02");
    expect(todayInTimeZone("ZZ", new Date("2027-03-01T23:30:00Z"))).toBe("2027-03-02");
  });
});
