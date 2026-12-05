import { supabase } from "@/lib/supabase";

/**
 * Droit d'accès et de portabilité (loi gabonaise n°001/2011 modifiée par la
 * loi n°025/2023) : export_my_data() renvoie toutes les données du compte,
 * y compris l'historique au-delà de la fenêtre de la formule Free.
 */

type Row = Record<string, unknown>;

export interface ExportPayload {
  incomes?: Row[];
  expenses?: Row[];
  categories?: Row[];
  [key: string]: unknown;
}

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = String(value);
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** CSV des transactions (séparateur « ; » et BOM UTF-8 pour Excel en français). */
export function transactionsToCsv(data: ExportPayload): string {
  const categoryName = new Map((data.categories ?? []).map((c) => [c.id as string, c.nom as string]));
  const header = ["type", "date", "libelle", "montant", "categorie", "statut", "date_paiement", "source"];
  const lines = [header.join(";")];

  for (const r of data.incomes ?? []) {
    lines.push(
      ["revenu", r.date, r.nom, r.montant, categoryName.get(r.category_id as string) ?? "", "", "", ""].map(csvCell).join(";")
    );
  }
  for (const r of data.expenses ?? []) {
    lines.push(
      [
        "depense",
        r.date_echeance,
        r.nom,
        r.montant,
        categoryName.get(r.category_id as string) ?? "",
        r.statut,
        r.date_paiement,
        r.source,
      ]
        .map(csvCell)
        .join(";")
    );
  }
  return "﻿" + lines.join("\r\n");
}

function download(filename: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportMyData(): Promise<void> {
  const { data, error } = await supabase.rpc("export_my_data");
  if (error) throw error;
  const payload = data as ExportPayload;
  const day = new Date().toISOString().slice(0, 10);
  download(`iwadu-cash-donnees-${day}.json`, JSON.stringify(payload, null, 2), "application/json");
  download(`iwadu-cash-transactions-${day}.csv`, transactionsToCsv(payload), "text/csv;charset=utf-8");
}
