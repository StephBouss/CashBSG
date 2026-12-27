import { expect, test, type Page } from "@playwright/test";
import { defaultState, mockSupabase, type MockState } from "./mockSupabase";

const SHOTS = "test-results/mock/captures";
const shot = async (page: Page, name: string) => {
  // Laisse finir le défilement doux avant la capture.
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-${name}.png`, fullPage: false });
};

async function open(page: Page, s: MockState, path = "/app") {
  await mockSupabase(page, s);
  await page.goto(path);
}

const tourDialog = (page: Page) => page.locator("[data-guided-tour] [role=dialog]");

test.describe("Lot 1 : série, baobab, parcours guidé (Supabase simulé)", () => {
  test("parcours complet, élément mis en avant non cliquable, mémorisation", async ({ page }) => {
    const s = defaultState();
    await open(page, s);
    const dialog = tourDialog(page);
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    await expect(dialog.getByRole("heading")).toHaveText("Bienvenue dans vos habitudes");
    await expect(dialog).toBeFocused();
    await shot(page, "tour-1");

    const titles: string[] = [];
    for (let i = 2; i <= 7; i++) {
      await dialog.getByRole("button", { name: "Suivant" }).click();
      await expect(dialog.getByText(`${i} sur 7`)).toBeVisible();
      titles.push(await dialog.getByRole("heading").innerText());
      // La bulle reste entièrement dans l'écran.
      const box = (await dialog.boundingBox())!;
      const vp = page.viewportSize()!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(vp.width);
      expect(box.y + box.height).toBeLessThanOrEqual(vp.height);
      await shot(page, `tour-${i}`);
      if (i === 3) {
        // L'élément mis en avant ne peut pas être actionné pendant le parcours.
        const target = page.locator('[data-tour="no-spend"]').first();
        const r = (await target.boundingBox())!;
        await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
        expect(s.calls.some((c) => c.name === "declare_no_spend_day")).toBe(false);
      }
    }
    expect(titles).toEqual([
      "Notez au fil de la journée",
      "Une journée sans dépense compte aussi",
      "Votre série",
      "Votre baobab",
      "Besoin d'un rappel ?",
      "Devinez votre semaine",
    ]);
    await expect(dialog.getByRole("button", { name: "Noter ma première dépense" })).toBeVisible();
    await dialog.getByRole("button", { name: "Plus tard" }).click();
    await expect(dialog).toHaveCount(0);
    expect(s.calls.filter((c) => c.name === "mark_tour_seen").map((c) => c.body)).toEqual([{ p_version: 2 }]);

    await page.reload();
    await expect(page.getByText("5 jours de suite")).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(tourDialog(page)).toHaveCount(0);
  });

  test("« Passer » ferme sans confirmation et ne revient pas au rechargement", async ({ page }) => {
    const s = defaultState();
    await open(page, s);
    await expect(tourDialog(page)).toBeVisible({ timeout: 10_000 });
    await page.keyboard.press("Escape");
    await expect(tourDialog(page)).toHaveCount(0);
    expect(s.tourSeen).toBe(2);
    await page.reload();
    await page.waitForTimeout(1500);
    await expect(tourDialog(page)).toHaveCount(0);
  });

  test("journée déjà suivie : 6 étapes, « Terminer »", async ({ page }) => {
    const s = defaultState({ todayDone: true });
    await open(page, s);
    const dialog = tourDialog(page);
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    await expect(dialog.getByText("1 sur 6")).toBeVisible();
    for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowRight");
    await expect(dialog.getByRole("button", { name: "Terminer" })).toBeVisible();
    await expect(page.getByText("C'est noté pour aujourd'hui. À demain !").filter({ visible: true }).first()).toBeVisible();
  });

  test("relance depuis la page Jeux et ouverture de chaque ancre", async ({ page }) => {
    const s = defaultState({ tourSeen: 2 });
    await open(page, s, "/app/jeux");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("jeux et habitudes");
    await shot(page, "jeux");
    await page.getByRole("button", { name: "Revoir le parcours guidé" }).click();
    await expect(page).toHaveURL(/\/app$/);
    await expect(tourDialog(page).getByText("1 sur 7")).toBeVisible({ timeout: 10_000 });
    await page.keyboard.press("Escape");

    for (const id of ["serie", "baobab", "defi-7-jours", "devinez"]) {
      await page.goto(`/app/jeux#${id}`);
      const title = page.locator(`#fiche-${id}-titre`);
      await expect(title).toBeFocused();
      await expect(title).toBeInViewport();
      await expect(page.locator(`#${id}`).getByRole("button", { name: "Comment ça marche" })).toHaveAttribute("aria-expanded", "true");
    }
    await page.goto("/app/jeux#baobab");
    await page.getByRole("button", { name: "Voir les 8 étapes" }).click();
    await expect(page.getByRole("list", { name: "Les 8 étapes du baobab" }).getByRole("listitem")).toHaveCount(8);
    await shot(page, "jeux-8-etapes");
  });

  test("« Rien dépensé aujourd'hui » et détail de la série", async ({ page }) => {
    const s = defaultState({ tourSeen: 2 });
    await open(page, s);
    await page.getByRole("button", { name: "Rien dépensé aujourd'hui" }).first().click();
    await expect(page.getByText("C'est noté pour aujourd'hui. À demain !").filter({ visible: true }).first()).toBeVisible();
    await expect(page.getByText("6 jours de suite")).toBeVisible();
    await page.getByRole("button", { name: /Voir le détail de votre série/ }).click();
    const detail = page.getByRole("dialog", { name: "Arbuste" });
    await expect(detail).toBeVisible();
    await expect(detail.getByText("1 jour de repos restant ce mois-ci")).toBeVisible();
    await shot(page, "detail-serie");
    await page.keyboard.press("Escape");
    await expect(detail).toHaveCount(0);
  });

  test("interrupteur général fermé : ni carte, ni menu, /app/jeux renvoie vers /app", async ({ page }) => {
    const s = defaultState({ gamesOn: false });
    await open(page, s, "/app/jeux");
    await expect(page).toHaveURL(/\/app$/);
    await page.waitForTimeout(1500);
    await expect(page.getByText(/jours de suite/)).toHaveCount(0);
    await expect(tourDialog(page)).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Jeux" })).toHaveCount(0);
  });

  test("jeux coupés dans les Paramètres : carte masquée, page Jeux avec « Réactiver »", async ({ page }) => {
    const s = defaultState({ tourSeen: 2 });
    await open(page, s, "/app/parametres");
    const toggle = page.getByRole("switch", { name: "Activer les jeux et la série" });
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await page.goto("/app");
    await page.waitForTimeout(1500);
    await expect(page.getByText(/jours de suite/)).toHaveCount(0);
    await page.goto("/app/jeux");
    await page.getByRole("button", { name: "Réactiver les jeux" }).click();
    expect(s.enabled).toBe(true);
  });

  test("compte qui a déjà vu le lot 1 : seule la nouvelle étape, une fois", async ({ page }) => {
    const s = defaultState({ tourSeen: 1 });
    await open(page, s);
    const dialog = tourDialog(page);
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    await expect(dialog.getByText("1 sur 1")).toBeVisible();
    await expect(dialog.getByRole("heading")).toHaveText("Devinez votre semaine");
    await shot(page, "tour-nouvelle-etape");
    await page.keyboard.press("Escape");
    expect(s.tourSeen).toBe(2);
  });

  test("Devinez votre semaine : question, vrai montant, comparaison, puis carte masquée", async ({ page }) => {
    const s = defaultState({ tourSeen: 2, guess: "question" });
    await open(page, s);
    const card = page.locator('[data-tour="weekly-guess"]');
    await expect(card).toBeVisible();
    await shot(page, "devinez-carte");
    await card.getByRole("button", { name: "Jouer" }).click();
    const sheet = page.getByRole("dialog", { name: "Devinez votre semaine" });
    await expect(sheet.getByText("« Transport »")).toBeVisible();
    // Le montant réel n'est jamais demandé ni affiché avant la réponse.
    expect(JSON.stringify(s.calls)).not.toContain("14500");
    await sheet.getByLabel(/Combien pensez-vous/).fill("10000");
    await shot(page, "devinez-question");
    await sheet.getByRole("button", { name: "Découvrir le vrai montant" }).click();
    await expect(sheet.getByText("Pas loin.")).toBeVisible();
    await expect(sheet.getByText(/4\s500 FCFA de plus/)).toBeVisible();
    await shot(page, "devinez-resultat");
    await sheet.getByRole("button", { name: "Fermer" }).first().click();
    await expect(card).toHaveCount(0);
    await page.reload();
    await expect(page.getByText("5 jours de suite")).toBeVisible();
    await expect(page.locator('[data-tour="weekly-guess"]')).toHaveCount(0);
  });

  test("jeu fermé : pas de carte, fiche « Ouvre dimanche à 18 h »", async ({ page }) => {
    const s = defaultState({ tourSeen: 2 });
    await open(page, s, "/app/jeux#devinez");
    await expect(page.locator("#fiche-devinez-titre")).toBeFocused();
    await expect(page.locator("#devinez").getByText(/Ouvre dimanche à 18 h/)).toBeVisible();
    await page.goto("/app");
    await expect(page.getByText("5 jours de suite")).toBeVisible();
    await expect(page.locator('[data-tour="weekly-guess"]')).toHaveCount(0);
  });

  for (const theme of ["default", "vert-nuit"]) {
    test(`captures du thème ${theme}`, async ({ page }) => {
      const s = defaultState({ tourSeen: 2, theme });
      await open(page, s);
      await expect(page.getByText("5 jours de suite")).toBeVisible();
      await shot(page, `dashboard-${theme}`);
      await page.goto("/app/jeux#baobab");
      await expect(page.locator("#fiche-baobab-titre")).toBeFocused();
      await shot(page, `jeux-${theme}`);
      // Pas de défilement horizontal.
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
});
