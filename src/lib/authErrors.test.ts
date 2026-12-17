import { describe, expect, it } from "vitest";
import { translateAuthError } from "./authErrors";

describe("translateAuthError", () => {
  it("traduit par code d'erreur", () => {
    expect(translateAuthError({ code: "over_email_send_rate_limit", message: "email rate limit exceeded" })).toMatch(
      /Trop d'emails/,
    );
    expect(translateAuthError({ code: "invalid_credentials", message: "Invalid login credentials" })).toBe(
      "Email ou mot de passe incorrect.",
    );
  });

  it("traduit par message quand le code manque", () => {
    expect(translateAuthError({ message: "email rate limit exceeded" })).toMatch(/Trop d'emails/);
    expect(translateAuthError({ message: "User already registered" })).toMatch(/existe déjà/);
  });

  it("utilise le statut 429 en dernier recours", () => {
    expect(translateAuthError({ message: "?", status: 429 })).toMatch(/Trop de tentatives/);
  });

  it("ne laisse jamais passer de texte anglais", () => {
    expect(translateAuthError({ code: "unknown_code", message: "Something odd happened" })).toBe(
      "Une erreur est survenue. Réessayez dans un instant.",
    );
    expect(translateAuthError(null)).toBe("Une erreur est survenue. Réessayez dans un instant.");
  });
});
