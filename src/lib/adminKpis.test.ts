import { describe, expect, it } from "vitest";
import {
  conversionRate,
  cohortConversionRate,
  daysLeftLabel,
  daysLeftTone,
  formatCompactXaf,
  formatDayLibreville,
  formatMonthLong,
  formatMonthShort,
  formatRate,
  formatUpdatedAgo,
  librevilleMonth,
  missingReceipts,
  monthlyGoals,
  niceMax,
  pilotageAlerts,
  pilotageErrorMessage,
  sparkWindow,
  paymentSuccessRate,
  rateVariation,
  personalizeMessage,
  relanceMessage,
  renewalRate,
  safeRate,
  shiftMonth,
  targetProgress,
  variation,
  whatsappLink,
  type KpiSeriesPoint,
  type MonthKpis,
} from "./adminKpis";
import { isBeforeLaunch, monthTarget } from "./adminTargets";

function kpis(over: Partial<MonthKpis> = {}): MonthKpis {
  return {
    month: "2027-02",
    as_of: "2027-02-28T23:00:00Z",
    is_current: false,
    revenue: { amount: 0, payments: 0 },
    subscribers: { mrr: 0, paid: 0, offered: null, by_plan: [] },
    renewal: { base: 0, renewed: 0, pending: 0 },
    conversion: { signups: 0, new_paid: 0, cohort: { month: "2027-01", signups: 0, converted: 0, complete: true } },
    payments: { created: 0, paid: 0, failed: 0, expired: 0, cancelled: 0, pending: 0, pending_stale: 0, receipts_sent: 0 },
    ...over,
  };
}

describe("variation", () => {
  it("calcule une hausse et une baisse en pourcentage", () => {
    expect(variation(112, 100)).toEqual({ kind: "up", label: "+12 %" });
    expect(variation(92, 100)).toEqual({ kind: "down", label: "−8 %" });
  });
  it("affiche « = » quand rien ne bouge", () => {
    expect(variation(50, 50)).toEqual({ kind: "flat", label: "=" });
    expect(variation(1000, 1001)).toEqual({ kind: "flat", label: "=" });
  });
  it("mois précédent à 0 : jamais d'Infinity", () => {
    expect(variation(5000, 0)).toEqual({ kind: "up", label: "nouveau" });
    expect(variation(0, 0)).toEqual({ kind: "flat", label: "=" });
  });
  it("valeur inconnue : pas de variation", () => {
    expect(variation(null, 10).kind).toBe("none");
    expect(variation(10, null).kind).toBe("none");
    expect(variation(Number.NaN, 10).kind).toBe("none");
  });
  it("variation d'un taux en points", () => {
    expect(rateVariation(0.95, 0.9)).toEqual({ kind: "up", label: "+5 pts" });
    expect(rateVariation(0.89, 0.9)).toEqual({ kind: "down", label: "−1 pt" });
    expect(rateVariation(null, 0.9).kind).toBe("none");
  });
});

describe("statut par rapport à l'objectif", () => {
  it("en avance, dans la cible, en retard", () => {
    expect(targetProgress(62500, 62500)?.status).toBe("ahead");
    expect(targetProgress(50000, 62500)?.status).toBe("on_track");
    expect(targetProgress(43750, 62500)?.status).toBe("on_track"); // 70 % pile
    expect(targetProgress(40000, 62500)?.status).toBe("behind");
  });
  it("inversé pour les coûts", () => {
    expect(targetProgress(60, 80, true)?.status).toBe("ahead");
    expect(targetProgress(100, 80, true)?.status).toBe("on_track");
    expect(targetProgress(200, 80, true)?.status).toBe("behind");
    expect(targetProgress(0, 80, true)?.status).toBe("ahead");
  });
  it("sans objectif ou valeur : rien", () => {
    expect(targetProgress(null, 100)).toBeNull();
    expect(targetProgress(10, null)).toBeNull();
    expect(targetProgress(10, 0)).toBeNull();
  });
});

describe("objectifs du plan", () => {
  it("lit l'objectif du mois", () => {
    expect(monthTarget("2027-02")).toEqual({ month: "2027-02", activeSubscribers: 16, revenueXaf: 62500, signups: 400, newSubscribers: 16 });
    expect(monthTarget("2029-01")?.revenueXaf).toBe(2472500);
  });
  it("aucun objectif avant février 2027 ni après le plan", () => {
    expect(isBeforeLaunch("2027-01")).toBe(true);
    expect(isBeforeLaunch("2027-02")).toBe(false);
    expect(monthlyGoals("2026-12")).toBeNull();
    expect(monthlyGoals("2029-02")).toBeNull();
    expect(monthlyGoals("2027-03")?.activeSubscribers).toBe(32);
  });
});

describe("taux protégés", () => {
  it("jamais de NaN ni d'Infinity", () => {
    expect(safeRate(3, 0)).toBeNull();
    expect(safeRate(0, 0)).toBeNull();
    expect(safeRate(1, 4)).toBe(0.25);
    expect(safeRate(4, 4, 5)).toBeNull();
  });
  it("renouvellement : « pas encore assez d'échéances » sous 5", () => {
    expect(renewalRate(kpis({ renewal: { base: 4, renewed: 4, pending: 0 } }))).toBeNull();
    expect(renewalRate(kpis({ renewal: { base: 10, renewed: 9, pending: 1 } }))).toBe(0.9);
  });
  it("conversion du mois et de la cohorte", () => {
    const k = kpis({
      conversion: { signups: 50, new_paid: 2, cohort: { month: "2027-01", signups: 40, converted: 2, complete: true } },
    });
    expect(conversionRate(k)).toBe(0.04);
    expect(cohortConversionRate(k)).toBe(0.05);
    expect(conversionRate(kpis())).toBeNull();
  });
  it("santé des paiements : les sessions en attente n'entrent pas dans le taux", () => {
    const k = kpis({
      payments: { created: 10, paid: 6, failed: 1, expired: 1, cancelled: 0, pending: 2, pending_stale: 1, receipts_sent: 4 },
    });
    expect(paymentSuccessRate(k)).toBe(0.75);
    expect(missingReceipts(k)).toBe(2);
    expect(paymentSuccessRate(kpis())).toBeNull();
  });
});

describe("formats", () => {
  it("montants abrégés", () => {
    expect(formatCompactXaf(950)).toBe("950");
    expect(formatCompactXaf(62500)).toBe("62,5 k");
    expect(formatCompactXaf(1_200_000)).toBe("1,2 M");
  });
  it("mois", () => {
    expect(formatMonthShort("2027-02")).toBe("févr. 27");
    expect(formatMonthLong("2026-12")).toBe("décembre 2026");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
  });
  it("mois en heure de Libreville (UTC+1)", () => {
    expect(librevilleMonth(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01");
    expect(librevilleMonth(new Date("2026-12-31T22:30:00Z"))).toBe("2026-12");
  });
  it("date d'échéance au jour de Libreville", () => {
    expect(formatDayLibreville("2026-12-20T23:30:00Z")).toBe("21 décembre 2026");
  });
  it("taux et fraîcheur", () => {
    expect(formatRate(0.934)).toBe("93 %");
    expect(formatRate(null)).toBe("—");
    expect(formatUpdatedAgo(0, 30_000)).toBe("à l'instant");
    expect(formatUpdatedAgo(0, 5 * 60_000)).toBe("il y a 5 min");
  });
});

describe("relances", () => {
  it("couleur du badge selon les jours restants", () => {
    expect(daysLeftTone(1)).toBe("urgent");
    expect(daysLeftTone(2)).toBe("urgent");
    expect(daysLeftTone(4)).toBe("soon");
    expect(daysLeftTone(7)).toBe("later");
    expect(daysLeftLabel(3)).toBe("J-3");
    expect(daysLeftLabel(0)).toBe("Aujourd'hui");
  });
  it("message et lien WhatsApp", () => {
    const msg = relanceMessage({ nom: "Awa Ndong", planLabel: "Pro", expiresOn: "21 décembre 2026", link: "https://x/app" });
    expect(msg).toBe(
      "Bonjour Awa, votre formule Pro Iwadu Cash arrive à échéance le 21 décembre 2026. Vous pouvez la renouveler en 1 minute depuis l'application : https://x/app. Merci de votre confiance !",
    );
    expect(relanceMessage({ nom: null, planLabel: "Start", expiresOn: "1 mars 2027", link: "l" })).toMatch(/^Bonjour, votre/);
    expect(whatsappLink("+241 07 48 26 06", "Salut !")).toBe("https://wa.me/24107482606?text=Salut%20!");
    expect(whatsappLink("00241 74 82 60 61", "a")).toBe("https://wa.me/24174826061?text=a");
    expect(whatsappLink("123", "a")).toBeNull();
    expect(whatsappLink(null, "a")).toBeNull();
  });
  it("personnalise le message libre par le prénom", () => {
    expect(personalizeMessage("Bonjour {prénom}, ici Iwadu. ", "Awa Ndong")).toBe("Bonjour Awa, ici Iwadu.");
    expect(personalizeMessage("Bonjour {prénom}, ici Iwadu.", null)).toBe("Bonjour, ici Iwadu.");
    expect(personalizeMessage("{prénom} ! Merci {prénom}", "Bio")).toBe("Bio ! Merci Bio");
    expect(personalizeMessage("Message sans repère", "Awa")).toBe("Message sans repère");
  });
});

describe("pilotage : erreurs, axe, mini-courbes, alertes", () => {
  it("explique une fonction SQL absente (migration non appliquée) et un accès refusé", () => {
    expect(pilotageErrorMessage({ code: "PGRST202", message: "Could not find the function" })).toMatch(/pas encore installé/);
    expect(pilotageErrorMessage({ code: "42883" })).toMatch(/migration à appliquer/);
    expect(pilotageErrorMessage({ code: "42501", message: "forbidden" })).toBe("Accès réservé aux administrateurs.");
    expect(pilotageErrorMessage(null)).toBeNull();
  });

  it("arrondit le plafond de l'axe sans jamais renvoyer 0", () => {
    expect(niceMax(0, 1000)).toBe(1000);
    expect(niceMax(Number.NaN, 5)).toBe(5);
    expect(niceMax(62_500, 1)).toBe(100_000);
    expect(niceMax(1_200_000, 1)).toBe(2_000_000);
    expect(niceMax(23, 1)).toBe(25);
  });

  it("garde les 6 derniers mois jusqu'au mois affiché", () => {
    const series = Array.from({ length: 12 }, (_, i) => ({ month: shiftMonth("2027-01", i), revenue: i }) as KpiSeriesPoint);
    expect(sparkWindow(series, "2027-08", (p) => p.revenue)).toEqual([2, 3, 4, 5, 6, 7]);
    expect(sparkWindow(undefined, "2027-08", (p) => p.revenue)).toEqual([]);
  });

  it("signale reçus manquants, paiements bloqués, relances et retard sur l'objectif", () => {
    const cur = kpis({
      month: "2027-02",
      revenue: { amount: 1000, payments: 1 },
      payments: { created: 3, paid: 2, failed: 0, expired: 0, cancelled: 0, pending: 1, pending_stale: 1, receipts_sent: 1 },
    });
    expect(pilotageAlerts(cur, 3).map((a) => a.key)).toEqual(["receipts", "stale", "expiring", "revenue"]);
    // Avant février 2027 : aucun objectif, donc pas d'alerte de retard.
    expect(pilotageAlerts({ ...cur, month: "2026-12" }, 0).map((a) => a.key)).toEqual(["receipts", "stale"]);
  });
});
