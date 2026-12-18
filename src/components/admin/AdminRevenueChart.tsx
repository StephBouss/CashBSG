import { useState } from "react";
import { formatMontant } from "@/lib/formatters";
import { formatCompactXaf, formatMonthLong, formatMonthShort, niceMax, type KpiSeriesPoint } from "@/lib/adminKpis";
import { isBeforeLaunch, monthTarget } from "@/lib/adminTargets";
import { useMounted } from "@/components/admin/pilotage/pilotageStyle";

// « Revenu et abonnés sur 12 mois » : barres = revenu encaissé, pointillés =
// objectif du plan, ligne fine (axe de droite) = abonnés payants actifs.
// SVG maison sans dépendance (modèle : TrendLineChart). Les formes sont
// dessinées dans un repère 1000 × 1000 étiré ; textes et infobulle en HTML
// pour rester lisibles à toutes les largeurs.

const PLOT_HEIGHT = 220;
const GRID_STEPS = 4;

function pctY(value: number, max: number) {
  return 1000 - (value / max) * 1000;
}

export function AdminRevenueChart({ series }: { series: KpiSeriesPoint[] }) {
  const mounted = useMounted();
  const [active, setActive] = useState<number | null>(null);
  const n = series.length;

  if (n === 0) {
    return <p className="text-sm text-muted-foreground">Pas encore de données.</p>;
  }

  const targets = series.map((p) => monthTarget(p.month)?.revenueXaf ?? null);
  const revenueMax = niceMax(Math.max(...series.map((p) => p.revenue), ...targets.map((t) => t ?? 0)), 1000);
  const subsMax = niceMax(Math.max(...series.map((p) => p.paid_subscribers)), 4);
  const slot = 1000 / n;
  const barWidth = slot * 0.56;
  const xCenter = (i: number) => (i + 0.5) * slot;

  // Objectif : uniquement les mois qui en ont un, en segments continus.
  const targetPath = targets
    .map((t, i) => (t == null ? null : `${i === 0 || targets[i - 1] == null ? "M" : "L"} ${xCenter(i)} ${pctY(t, revenueMax)}`))
    .filter(Boolean)
    .join(" ");
  const subsPath = series.map((p, i) => `${i === 0 ? "M" : "L"} ${xCenter(i)} ${pctY(p.paid_subscribers, subsMax)}`).join(" ");
  const hasPreLaunch = series.some((p) => isBeforeLaunch(p.month));
  const allEmpty = series.every((p) => p.revenue === 0 && p.paid_subscribers === 0);

  const first = series[0];
  const last = series[n - 1];
  const summary =
    `Revenu encaissé et abonnés payants de ${formatMonthLong(first.month)} à ${formatMonthLong(last.month)}. ` +
    `Dernier mois : ${formatMontant(last.revenue)}, ${last.paid_subscribers} abonné${last.paid_subscribers > 1 ? "s" : ""} payant${last.paid_subscribers > 1 ? "s" : ""}.`;

  const activePoint = active != null ? series[active] : null;
  const activeTarget = active != null ? targets[active] : null;
  const gap = activePoint && activeTarget ? Math.round(((activePoint.revenue - activeTarget) / activeTarget) * 100) : null;

  return (
    <figure className="m-0">
      <div className="flex gap-2">
        {/* Axe gauche : FCFA abrégés */}
        <div className="relative w-10 flex-shrink-0 text-[10px] text-muted-foreground" style={{ height: PLOT_HEIGHT }} aria-hidden="true">
          {Array.from({ length: GRID_STEPS + 1 }, (_, k) => (
            <span key={k} className="absolute right-0 -translate-y-1/2 whitespace-nowrap" style={{ top: `${(k / GRID_STEPS) * 100}%` }}>
              {formatCompactXaf(revenueMax * (1 - k / GRID_STEPS))}
            </span>
          ))}
        </div>

        <div className="relative flex-1 min-w-0" style={{ height: PLOT_HEIGHT }} onMouseLeave={() => setActive(null)}>
          <svg
            viewBox="0 0 1000 1000"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full overflow-visible"
            role="img"
            aria-label={summary}
          >
            {Array.from({ length: GRID_STEPS + 1 }, (_, k) => (
              <line
                key={k}
                x1={0}
                x2={1000}
                y1={(k / GRID_STEPS) * 1000}
                y2={(k / GRID_STEPS) * 1000}
                stroke="var(--divider)"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {series.map((p, i) => {
              const h = (p.revenue / revenueMax) * 1000;
              const pre = isBeforeLaunch(p.month);
              return (
                <rect
                  key={p.month}
                  x={xCenter(i) - barWidth / 2}
                  y={1000 - h}
                  width={barWidth}
                  height={h}
                  rx={4}
                  fill={pre ? "var(--color-muted-foreground)" : "var(--color-primary)"}
                  fillOpacity={pre ? 0.35 : active === i ? 1 : 0.85}
                  className="motion-safe:transition-transform motion-safe:duration-700 motion-safe:ease-out"
                  style={{ transformBox: "fill-box", transformOrigin: "50% 100%", transform: mounted ? "scaleY(1)" : "scaleY(0)" }}
                />
              );
            })}
            {targetPath && (
              <path d={targetPath} fill="none" stroke="var(--color-accent)" strokeWidth={2} strokeDasharray="6 5" vectorEffect="non-scaling-stroke" />
            )}
            <path d={subsPath} fill="none" stroke="var(--color-secondary)" strokeWidth={1.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            {active != null && (
              <line x1={xCenter(active)} x2={xCenter(active)} y1={0} y2={1000} stroke="var(--color-muted-foreground)" strokeWidth={1} strokeDasharray="2 3" vectorEffect="non-scaling-stroke" />
            )}
          </svg>

          {/* Zones de survol / toucher, une par mois (doublées par le tableau sr-only). */}
          <div className="absolute inset-0 flex" aria-hidden="true">
            {series.map((p, i) => (
              // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- zone de survol purement visuelle (aria-hidden) ; les mêmes valeurs sont lisibles au clavier et au lecteur d’écran dans le tableau sr-only
              <div
                key={p.month}
                className="flex-1 h-full cursor-pointer"
                onMouseEnter={() => setActive(i)}
                onClick={() => setActive((a) => (a === i ? null : i))}
              />
            ))}
          </div>

          {allEmpty && (
            <p className="absolute inset-x-0 top-1/3 text-center text-xs text-muted-foreground px-4 pointer-events-none">
              Pas encore de paiement encaissé : les barres apparaîtront avec les premiers abonnés.
            </p>
          )}

          {activePoint && (
            <div
              className="absolute top-0 z-10 w-52 rounded-lg px-3 py-2 text-xs pointer-events-none"
              style={{
                left: `${((active! + 0.5) / n) * 100}%`,
                transform: `translateX(${active! < n / 2 ? "8px" : "calc(-100% - 8px)"})`,
                background: "rgba(var(--glass-r),var(--glass-g),var(--glass-b),0.97)",
                border: "1px solid var(--divider)",
                boxShadow: "0 12px 32px rgba(0,0,0,0.18)",
              }}
            >
              <p className="font-semibold text-foreground capitalize">{formatMonthLong(activePoint.month)}</p>
              {isBeforeLaunch(activePoint.month) && <p className="text-muted-foreground">Avant lancement</p>}
              <dl className="mt-1 space-y-0.5">
                <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Revenu</dt><dd className="font-semibold text-foreground">{formatMontant(activePoint.revenue)}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Objectif</dt><dd className="text-foreground">{activeTarget ? formatMontant(activeTarget) : "—"}</dd></div>
                {gap != null && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Écart</dt>
                    <dd className="font-semibold" style={{ color: gap >= 0 ? "var(--status-good-text)" : "var(--status-bad-text)" }}>
                      {gap >= 0 ? "+" : "−"}{Math.abs(gap)} %
                    </dd>
                  </div>
                )}
                <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Abonnés payants</dt><dd className="text-foreground">{activePoint.paid_subscribers}</dd></div>
              </dl>
            </div>
          )}
        </div>

        {/* Axe droit : abonnés */}
        <div className="relative w-6 flex-shrink-0 text-[10px]" style={{ height: PLOT_HEIGHT, color: "var(--color-secondary)" }} aria-hidden="true">
          {Array.from({ length: GRID_STEPS + 1 }, (_, k) => (
            <span key={k} className="absolute left-0 -translate-y-1/2" style={{ top: `${(k / GRID_STEPS) * 100}%` }}>
              {Math.round(subsMax * (1 - k / GRID_STEPS))}
            </span>
          ))}
        </div>
      </div>

      {/* Mois : un sur deux sur mobile pour éviter les chevauchements. */}
      <div className="flex mt-1.5 ml-12 mr-8 text-[10px] text-muted-foreground" aria-hidden="true">
        {series.map((p, i) => (
          <span key={p.month} className={`flex-1 min-w-0 text-center whitespace-nowrap ${i % 2 === (n - 1) % 2 ? "" : "invisible sm:visible"}`}>
            {formatMonthShort(p.month)}
          </span>
        ))}
      </div>

      <figcaption className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm" style={{ background: "var(--color-primary)" }} />Revenu encaissé</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-4 border-t-2 border-dashed" style={{ borderColor: "var(--color-accent)" }} />Objectif du plan</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-4 border-t" style={{ borderColor: "var(--color-secondary)" }} />Abonnés payants (axe de droite)</span>
        {hasPreLaunch && (
          <span className="inline-flex items-center gap-1.5"><span className="w-3 h-3 rounded-sm" style={{ background: "var(--color-muted-foreground)", opacity: 0.35 }} />Avant lancement</span>
        )}
      </figcaption>

      <div className="sr-only"><table>
        <caption>Revenu, objectif et abonnés payants par mois</caption>
        <thead>
          <tr><th scope="col">Mois</th><th scope="col">Revenu encaissé</th><th scope="col">Objectif</th><th scope="col">Abonnés payants</th></tr>
        </thead>
        <tbody>
          {series.map((p, i) => (
            <tr key={p.month}>
              <th scope="row">{formatMonthLong(p.month)}{isBeforeLaunch(p.month) ? " (avant lancement)" : ""}</th>
              <td>{formatMontant(p.revenue)}</td>
              <td>{targets[i] ? formatMontant(targets[i]!) : "aucun"}</td>
              <td>{p.paid_subscribers}</td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </figure>
  );
}
