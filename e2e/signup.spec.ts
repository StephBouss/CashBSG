import { test, expect } from "@playwright/test";
import { adminClient } from "./helpers";

/** Parcours 1/4 — Inscription et confirmation.
 * Va jusqu'à l'écran "vérifiez votre boîte mail" : on ne peut pas aller plus
 * loin sans accès à la boîte mail réelle (pas de webhook/inbox de test ici).
 * Nettoie le compte créé via service_role dans tous les cas (afterEach). */
test.describe("Inscription", () => {
  // Supabase Auth vérifie la délivrabilité réelle du domaine à l'inscription
  // publique : ni .invalid (RFC 2606) ni example.com ne passent. On utilise
  // un alias "+" sur une vraie adresse (délivrable, unique par run, définie
  // dans .env.test — jamais commitée) : les emails de confirmation
  // atterrissent dans la boîte de l'adresse de base et peuvent être ignorés.
  const [localPart, domain] = process.env.E2E_SIGNUP_BASE_EMAIL!.split("@");
  const email = `${localPart}+e2e-signup-${Date.now()}@${domain}`;
  const password = "MotDePasseTest123";

  test.afterEach(async () => {
    const admin = adminClient();
    const { data } = await admin.auth.admin.listUsers({ page: 1, perPage: 200 });
    const created = data.users.find((u) => u.email === email);
    if (created) await admin.auth.admin.deleteUser(created.id);
  });

  test("crée un compte en deux étapes (vous, puis accès)", async ({ page }) => {
    await page.goto("/signup");

    // Case obligatoire (18 ans et plus, CGU, confidentialité), au-dessus de Google.
    await page.getByRole("checkbox").check();

    // Étape 1 — Vous
    await page.locator("#signup-prenom").fill("Awa");
    await page.locator("#signup-nom").fill("Test E2E");
    await page.locator("#signup-pays").selectOption("GA");
    await page.locator("#signup-telephone").fill("07 12 34 56");
    await page.getByRole("button", { name: "Continuer", exact: true }).click();

    // Étape 2 — Votre accès
    await page.locator("#signup-email").fill(email);
    await page.locator("#signup-password").fill(password);
    await page.locator("#signup-confirm").fill(password);
    await page.getByRole("button", { name: "Créer mon compte" }).click();

    // Avec confirmation par email : écran « Merci Awa ! ». Sans (réglage
    // actuel) : session ouverte et redirection hors de /signup.
    await expect
      .poll(async () =>
        new URL(page.url()).pathname.startsWith("/signup")
          ? await page.getByText("Merci Awa !").isVisible()
          : true,
      )
      .toBe(true);
  });
});
