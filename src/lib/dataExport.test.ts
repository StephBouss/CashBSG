import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase", () => ({ supabase: {} }));

import { transactionsToCsv } from "@/lib/dataExport";

describe("transactionsToCsv", () => {
  it("produit un CSV « ; » avec BOM, revenus puis dépenses, catégories résolues", () => {
    const csv = transactionsToCsv({
      categories: [{ id: "c1", nom: "Loyer" }],
      incomes: [{ date: "2026-12-01", nom: "Salaire", montant: 300000, category_id: null }],
      expenses: [
        {
          date_echeance: "2026-12-05",
          nom: "Loyer; décembre",
          montant: 150000,
          category_id: "c1",
          statut: "paye",
          date_paiement: "2026-12-04",
          source: "facture",
        },
      ],
    });

    expect(csv.startsWith("﻿")).toBe(true);
    const lines = csv.slice(1).split("\r\n");
    expect(lines[0]).toBe("type;date;libelle;montant;categorie;statut;date_paiement;source");
    expect(lines[1]).toBe("revenu;2026-12-01;Salaire;300000;;;;");
    expect(lines[2]).toBe('depense;2026-12-05;"Loyer; décembre";150000;Loyer;paye;2026-12-04;facture');
  });

  it("échappe les guillemets", () => {
    const csv = transactionsToCsv({ expenses: [{ nom: 'Achat "promo"', montant: 1 }] });
    expect(csv).toContain('"Achat ""promo"""');
  });
});
