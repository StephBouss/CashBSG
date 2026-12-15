import { test, expect } from "@playwright/test";
import { adminClient, loginAsTestAccount, uniqueLabel } from "./helpers";

/** Parcours 3/4 — Onboarding jusqu'au déverrouillage d'Iwadu (IA).
 * Le compte de test a déjà un nom mais aucun revenu/dépense au départ :
 * Iwadu doit être verrouillé, puis se débloquer une fois les deux derniers
 * critères remplis (revenu + dépense). Nettoie les deux lignes créées. */
test.describe("Déverrouillage d'Iwadu via l'onboarding", () => {
  const incomeLabel = uniqueLabel("Revenu");
  const expenseLabel = uniqueLabel("Dépense");

  test.afterEach(async () => {
    const admin = adminClient();
    await admin.from("incomes").delete().eq("nom", incomeLabel);
    await admin.from("expenses").delete().eq("nom", expenseLabel);
  });

  test("verrouillé sans revenu/dépense, débloqué une fois le profil complété", async ({ page }) => {
    await loginAsTestAccount(page);

    await page.goto("/app/conseiller-ia");
    await expect(page.getByText("Iwadu n'est pas encore débloqué")).toBeVisible();

    // Ajoute le revenu manquant (le type "Revenu" est présélectionné depuis cette page).
    await page.goto("/app/revenus");
    await page.getByRole("button", { name: "Ajouter un revenu" }).click();
    await expect(page.getByText("Ajouter une transaction")).toBeVisible();
    await page.getByPlaceholder("Ex: Salaire principal").fill(incomeLabel);
    await page.getByPlaceholder("0").fill("2000");
    await page.getByRole("button", { name: "Ajouter", exact: true }).click();
    await expect(page.getByText(incomeLabel)).toBeVisible();

    // Ajoute la dépense manquante (le type "Dépense" est présélectionné depuis cette page).
    await page.goto("/app/depenses");
    await page.getByRole("button", { name: "Ajouter une dépense" }).click();
    await expect(page.getByText("Ajouter une transaction")).toBeVisible();
    await page.getByPlaceholder("Ex: Salaire principal").fill(expenseLabel);
    await page.getByPlaceholder("0").fill("500");
    await page.getByRole("button", { name: "Ajouter", exact: true }).click();
    await expect(page.getByText(expenseLabel).first()).toBeVisible();

    // Iwadu est débloqué ; il demande ensuite le consentement exprès (DeepSeek).
    await page.goto("/app/conseiller-ia");
    await expect(page.getByText("Iwadu n'est pas encore débloqué")).not.toBeVisible();
    const consent = page.getByText("Activer l'assistant IA");
    if (await consent.isVisible()) {
      await page.getByRole("checkbox").check();
      await page.getByRole("button", { name: "Activer l'assistant" }).click();
    }
    await expect(page.getByPlaceholder("Posez une question...")).toBeVisible();
  });
});
