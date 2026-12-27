import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { TrendLineChart } from "./TrendLineChart";

function gradientRefs(html: string) {
  const ids = [...html.matchAll(/<linearGradient id="([^"]+)"/g)].map((m) => m[1]);
  const refs = [...html.matchAll(/fill="url\(#([^)]+)\)"/g)].map((m) => m[1]);
  return { ids, refs };
}

describe("TrendLineChart", () => {
  it("référence un dégradé valide même quand la couleur est une variable CSS", () => {
    const html = renderToStaticMarkup(
      <TrendLineChart color="var(--color-primary)" points={[{ label: "a", value: 1 }, { label: "b", value: 3 }]} />
    );
    const { ids, refs } = gradientRefs(html);
    expect(ids).toHaveLength(1);
    expect(refs).toEqual(ids);
    expect(ids[0]).toMatch(/^[a-zA-Z0-9_-]+$/);
  });

  it("donne un identifiant distinct à chaque graphique de la page", () => {
    const html = renderToStaticMarkup(
      <>
        <TrendLineChart color="var(--x)" points={[{ label: "a", value: 1 }]} />
        <TrendLineChart color="var(--x)" points={[{ label: "a", value: 2 }]} />
      </>
    );
    const { ids } = gradientRefs(html);
    expect(new Set(ids).size).toBe(2);
  });

  it("trace une ligne plate sur toute la largeur pour un seul point", () => {
    const html = renderToStaticMarkup(<TrendLineChart points={[{ label: "a", value: 5 }]} />);
    const line = html.match(/<path d="(M [^"]+)" fill="none"/)?.[1] ?? "";
    const ys = [...line.matchAll(/[ML] [\d.]+ ([\d.]+)/g)].map((m) => m[1]);
    expect(ys).toHaveLength(2);
    expect(ys[0]).toBe(ys[1]);
    // un seul point affiché
    expect(html.match(/<circle/g)).toHaveLength(1);
  });
});
