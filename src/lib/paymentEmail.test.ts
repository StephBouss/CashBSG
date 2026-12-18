import { describe, expect, it } from "vitest";
import { buildPaymentEmail, formatXaf } from "../../supabase/functions/_shared/paymentEmail";

describe("email de confirmation de paiement", () => {
  const base = {
    planLabel: "Essentiel",
    amountXaf: 200,
    expiresAt: "2027-01-17T10:00:00Z",
    appUrl: "https://app.example",
    name: "Awa",
  };

  it("mentionne la formule, le montant, l'échéance et le lien vers l'espace", () => {
    const mail = buildPaymentEmail(base);
    expect(mail.subject).toBe("Paiement confirmé : formule Essentiel activée");
    expect(mail.text).toContain("Bonjour Awa,");
    expect(mail.text).toContain("200 FCFA");
    expect(mail.text).toContain("17 janvier 2027");
    expect(mail.text).toContain("https://app.example/app");
    expect(mail.html).toContain("<strong>Essentiel</strong>");
    expect(mail.html).toContain('href="https://app.example/app"');
  });

  it("échappe le nom saisi par l'utilisateur dans le HTML", () => {
    const mail = buildPaymentEmail({ ...base, name: '<img src=x onerror="x">' });
    expect(mail.html).not.toContain("<img src=x");
    expect(mail.html).toContain("&lt;img");
  });

  it("reste correct sans nom ni date d'échéance", () => {
    const mail = buildPaymentEmail({ ...base, name: null, expiresAt: null });
    expect(mail.text.startsWith("Bonjour,")).toBe(true);
    expect(mail.text).toContain("Votre formule Essentiel est active.");
  });

  it("formate les montants avec des espaces simples", () => {
    expect(formatXaf(2500)).toBe("2 500 FCFA");
  });
});
