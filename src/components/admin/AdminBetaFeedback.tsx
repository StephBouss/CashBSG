import { useMemo, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { formatDate } from "@/lib/formatters";
import { useAdminBetaFeedback } from "@/hooks/useBetaFeedback";
import { buildMarketStudy, feedbackToCsv, type CountryStudy, type Ranked } from "@/lib/betaMarketStudy";
import { marketCountry } from "@/lib/betaMarket";

function countryLabel(code: string): string {
  if (code === "ALL") return "🌍 Tous les pays";
  const c = marketCountry(code);
  return `${c.flag} ${c.label}`;
}

function Top({ items, max = 3 }: { items: Ranked[]; max?: number }) {
  if (items.length === 0) return <span className="text-muted-foreground">—</span>;
  return (
    <span>
      {items.slice(0, max).map((i, idx) => (
        <span key={i.label}>
          {idx > 0 && ", "}
          {i.label} <span className="text-muted-foreground">({i.count})</span>
        </span>
      ))}
    </span>
  );
}

function StudyCard({ s }: { s: CountryStudy }) {
  return (
    <div className="rounded-xl p-4 flex flex-col gap-2 text-sm" style={{ border: "1px solid rgba(0,0,0,0.08)", background: s.country === "ALL" ? "rgba(16,185,129,0.06)" : undefined }}>
      <div className="flex items-center justify-between gap-2">
        <p className="font-semibold text-foreground">{countryLabel(s.country)}</p>
        <span className="text-xs text-muted-foreground">{s.responses} avis</span>
      </div>
      <div className="flex gap-4 text-xs">
        <span>
          Note : <strong className="text-foreground">{s.avgRating ?? "—"}</strong>
          {s.avgRating != null && " /5"}
        </span>
        <span title="% de promoteurs (9-10) moins % de détracteurs (0-6)">
          Recommandation : <strong className="text-foreground">{s.nps ?? "—"}</strong>
        </span>
      </div>
      <p className="text-xs"><span className="text-muted-foreground">Prix acceptable : </span><Top items={s.priceRanges} max={2} /></p>
      <p className="text-xs"><span className="text-muted-foreground">Paiement : </span><Top items={s.paymentMethods} /></p>
      <p className="text-xs"><span className="text-muted-foreground">Outils actuels : </span><Top items={s.tools} /></p>
      <p className="text-xs"><span className="text-muted-foreground">Profils : </span><Top items={s.profiles} /></p>
    </div>
  );
}

function download(filename: string, content: string) {
  // BOM UTF-8 : Excel affiche correctement les accents.
  const blob = new Blob(["﻿" + content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Section Admin : avis de la phase de test et étude de marché par pays. */
export function AdminBetaFeedback() {
  const { data: rows = [], isLoading, error } = useAdminBetaFeedback();
  const [country, setCountry] = useState<string>("ALL");
  const study = useMemo(() => buildMarketStudy(rows), [rows]);
  const visible = country === "ALL" ? rows : rows.filter((r) => r.country === country);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b" style={{ borderColor: "rgba(0,0,0,0.08)" }}>
        <div>
          <p className="text-sm font-semibold text-foreground">Avis des testeurs ({rows.length})</p>
          <p className="text-xs text-muted-foreground mt-0.5">Étude de marché par pays, à partir des formulaires /avis et /app/avis</p>
        </div>
        <button
          type="button"
          disabled={rows.length === 0}
          onClick={() => download(`avis-testeurs-${new Date().toISOString().slice(0, 10)}.csv`, feedbackToCsv(rows))}
          className="min-h-[40px] inline-flex items-center gap-2 px-4 rounded-md text-sm font-medium border disabled:opacity-50"
          style={{ borderColor: "rgba(0,0,0,0.15)" }}
        >
          <Icon i="download" size={14} />
          Export CSV
        </button>
      </div>

      {error && <p className="px-6 py-5 text-sm" style={{ color: "#EF4444" }}>{(error as Error).message}</p>}
      {isLoading && <p className="px-6 py-5 text-sm text-muted-foreground">Chargement…</p>}
      {!isLoading && !error && rows.length === 0 && (
        <p className="px-6 py-5 text-sm text-muted-foreground">Aucun avis pour l&apos;instant. Partagez le lien /avis à vos testeurs.</p>
      )}

      {rows.length > 0 && (
        <>
          <div className="grid gap-3 p-6 sm:grid-cols-2 xl:grid-cols-3">
            {study.map((s) => (
              <StudyCard key={s.country} s={s} />
            ))}
          </div>

          <div className="px-6 pb-2 flex items-center gap-2">
            <label htmlFor="avis-pays" className="text-xs text-muted-foreground">Afficher :</label>
            <select
              id="avis-pays"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="min-h-[36px] rounded-md px-2 text-sm bg-transparent border"
              style={{ borderColor: "rgba(0,0,0,0.15)" }}
            >
              {study.map((s) => (
                <option key={s.country} value={s.country}>{countryLabel(s.country)}</option>
              ))}
            </select>
          </div>

          <ul>
            {visible.map((r) => (
              <li key={r.id} className="px-6 py-4 border-t text-sm flex flex-col gap-1.5" style={{ borderColor: "rgba(0,0,0,0.06)" }}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-semibold text-foreground">{r.name}</span>
                  <span className="text-xs text-muted-foreground">{countryLabel(r.country)}</span>
                  <span className="text-xs text-muted-foreground">{formatDate(r.createdAt)}</span>
                  <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: "rgba(0,0,0,0.05)" }}>
                    {r.source === "app" ? "Application" : "Page publique"}
                  </span>
                  {r.rating != null && <span className="text-xs" style={{ color: "#047857" }}>{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</span>}
                  {r.nps != null && <span className="text-xs text-muted-foreground">Recommandation {r.nps}/10</span>}
                </div>
                <p className="text-foreground whitespace-pre-wrap">{r.impressions}</p>
                {r.improvements && (
                  <p className="whitespace-pre-wrap"><span className="text-muted-foreground">À modifier / ajouter : </span>{r.improvements}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  {[r.profile, r.priceRange && `Prix : ${r.priceRange}`, r.paymentMethods.length > 0 && `Paiement : ${r.paymentMethods.join(", ")}`, r.currentTools.length > 0 && `Outils : ${r.currentTools.join(", ")}`]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
