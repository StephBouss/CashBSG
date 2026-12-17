import { describe, expect, it } from "vitest";
import { safeNext } from "./safeNext";

describe("safeNext", () => {
  it("garde un chemin de l'application", () => {
    expect(safeNext("?next=/app/test-paiement")).toBe("/app/test-paiement");
    expect(safeNext("?next=/app")).toBe("/app");
  });
  it("refuse les destinations externes ou hors /app", () => {
    expect(safeNext("?next=https://exemple.com")).toBe("/app");
    expect(safeNext("?next=//exemple.com")).toBe("/app");
    expect(safeNext("?next=/admin")).toBe("/app");
    expect(safeNext("?next=/application")).toBe("/app");
    expect(safeNext("?next=/app/../admin")).toBe("/app");
    expect(safeNext("")).toBe("/app");
  });
});
