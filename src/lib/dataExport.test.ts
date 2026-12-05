import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase", () => ({ supabase: {} }));

import { transactionsToCsv } from "@/lib/dataExport";

describe("transactionsToCsv", () => {
  it("produit un CSV « ; » avec BOM, dans l'ordre reçu du serveur", () => {
    const csv = transactionsToCsv([
      { kind: "revenu", jour: "2026-12-01", libelle: "Salaire", montant: 300000, categorie: null, statut: null, date_paiement: null, source: null },
      {
        kind: "depense",
        jour: "2026-12-05",
        libelle: "Loyer; décembre",
        montant: "150000",
        categorie: "Loyer",
        statut: "paye",
        date_paiement: "2026-12-04",
        source: "facture",
      },
    ]);

    expect(csv.startsWith("﻿")).toBe(true);
    const lines = csv.slice(1).split("\r\n");
    expect(lines[0]).toBe("type;date;libelle;montant;categorie;statut;date_paiement;source");
    expect(lines[1]).toBe("revenu;2026-12-01;Salaire;300000;;;;");
    expect(lines[2]).toBe('depense;2026-12-05;"Loyer; décembre";150000;Loyer;paye;2026-12-04;facture');
  });

  it("échappe les guillemets", () => {
    const csv = transactionsToCsv([
      { kind: "depense", jour: null, libelle: 'Achat "promo"', montant: 1, categorie: null, statut: null, date_paiement: null, source: null },
    ]);
    expect(csv).toContain('"Achat ""promo"""');
  });

  it("sans transaction, ne contient que l'en-tête", () => {
    expect(transactionsToCsv([]).slice(1)).toBe("type;date;libelle;montant;categorie;statut;date_paiement;source");
  });
});
