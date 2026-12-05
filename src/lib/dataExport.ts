import { supabase } from "@/lib/supabase";

/**
 * Deux exports distincts :
 * - JSON complet (export_my_data) : ouvert à TOUS les plans. C'est le droit
 *   d'accès et de portabilité de la loi gabonaise n°001/2011 modifiée par la
 *   loi n°025/2023 ; il inclut l'historique au-delà de la fenêtre du plan.
 * - CSV des transactions (export_my_transactions) : confort réservé aux
 *   plans plan_catalog.export_enabled (Pro, Duo), refusé par le serveur sinon.
 */

export interface TransactionRow {
  kind: string;
  jour: string | null;
  libelle: string | null;
  montant: number | string | null;
  categorie: string | null;
  statut: string | null;
  date_paiement: string | null;
  source: string | null;
}

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = String(value);
  return /[";\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const HEADER = ["type", "date", "libelle", "montant", "categorie", "statut", "date_paiement", "source"];

/** CSV des transactions (séparateur « ; » et BOM UTF-8 pour Excel en français). */
export function transactionsToCsv(rows: TransactionRow[]): string {
  const lines = [HEADER.join(";")];
  for (const r of rows) {
    lines.push(
      [r.kind, r.jour, r.libelle, r.montant, r.categorie, r.statut, r.date_paiement, r.source].map(csvCell).join(";")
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

const today = () => new Date().toISOString().slice(0, 10);

/** Droit d'accès : toutes les données du compte, quel que soit le plan. */
export async function exportMyDataJson(): Promise<void> {
  const { data, error } = await supabase.rpc("export_my_data");
  if (error) throw error;
  download(`iwadu-cash-donnees-${today()}.json`, JSON.stringify(data, null, 2), "application/json");
}

/** Export CSV / Excel des transactions : Pro et Duo (contrôlé par le serveur). */
export async function exportMyTransactionsCsv(): Promise<void> {
  const { data, error } = await supabase.rpc("export_my_transactions");
  if (error) throw error;
  download(`iwadu-cash-transactions-${today()}.csv`, transactionsToCsv((data ?? []) as TransactionRow[]), "text/csv;charset=utf-8");
}
