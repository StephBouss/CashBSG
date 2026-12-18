import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COUNTRIES } from "@/lib/preferences";
import {
  buildInternationalPhone,
  formatPhoneForDisplay,
  missingProfileFields,
  orderedCountries,
  profileIdentitySchema,
  progressLabel,
  splitGoogleName,
  splitInternationalPhone,
} from "./profileIdentity";

describe("buildInternationalPhone", () => {
  it("retire espaces, tirets, points et parenthèses, garde le 0 national", () => {
    expect(buildInternationalPhone("+241", "077 12 34 56")).toBe("+241077123456");
    expect(buildInternationalPhone("+241", "077-12.34.56")).toBe("+241077123456");
    expect(buildInternationalPhone("+237", "(6) 99 12 34 56")).toBe("+237699123456");
  });

  it("une saisie en 00… remplace l'indicatif", () => {
    expect(buildInternationalPhone("+241", "00241 077 12 34 56")).toBe("+241077123456");
    expect(buildInternationalPhone("+241", "0033 6 12 34 56 78")).toBe("+33612345678");
  });

  it("une saisie en +… remplace l'indicatif", () => {
    expect(buildInternationalPhone("+241", "+241 77 12 34 56")).toBe("+24177123456");
    expect(buildInternationalPhone("+33", "+221 77 123 45 67")).toBe("+221771234567");
  });

  it("accepte un indicatif sans +", () => {
    expect(buildInternationalPhone("241", "077123456")).toBe("+241077123456");
  });

  it("refuse trop court, trop long, lettres, vide", () => {
    expect(buildInternationalPhone("+241", "1234")).toBeNull();
    expect(buildInternationalPhone("+241", "1234567890123456")).toBeNull();
    expect(buildInternationalPhone("+241", "07a123456")).toBeNull();
    expect(buildInternationalPhone("+241", "abc")).toBeNull();
    expect(buildInternationalPhone("+241", "   ")).toBeNull();
  });

  it("refuse un indicatif vide sans + dans la saisie (pays « Autre »)", () => {
    expect(buildInternationalPhone("", "077123456")).toBeNull();
    expect(buildInternationalPhone("", "+225 07 12 34 56 78")).toBe("+2250712345678");
  });
});

describe("formatPhoneForDisplay", () => {
  it("groupe par 2 chiffres après l'indicatif connu", () => {
    expect(formatPhoneForDisplay("+241077123456")).toBe("+241 07 71 23 45 6");
    expect(formatPhoneForDisplay("+33612345678")).toBe("+33 61 23 45 67 8");
  });

  it("indicatif inconnu : renvoie le numéro tel quel ; vide → chaîne vide", () => {
    expect(formatPhoneForDisplay("+9991234567")).toBe("+9991234567");
    expect(formatPhoneForDisplay(null)).toBe("");
  });
});

describe("splitInternationalPhone", () => {
  it("sépare indicatif du pays et numéro national", () => {
    expect(splitInternationalPhone("+241077123456", "GA")).toEqual({ dial: "+241", national: "077123456" });
    expect(splitInternationalPhone("+33612345678", "GA")).toEqual({ dial: "+33", national: "612345678" });
    expect(splitInternationalPhone(null, "GA")).toEqual({ dial: "+241", national: "" });
  });
});

describe("splitGoogleName", () => {
  it("utilise given_name / family_name", () => {
    expect(splitGoogleName({ given_name: "Awa", family_name: "Diop", full_name: "X Y" })).toEqual({ prenom: "Awa", nom: "Diop" });
  });

  it("sans given_name : découpe full_name puis name", () => {
    expect(splitGoogleName({ full_name: "  Marie  Claire Obame " })).toEqual({ prenom: "Marie", nom: "Claire Obame" });
    expect(splitGoogleName({ name: "Cher" })).toEqual({ prenom: "Cher", nom: "" });
    expect(splitGoogleName(undefined)).toEqual({ prenom: "", nom: "" });
    expect(splitGoogleName({ given_name: 12 })).toEqual({ prenom: "", nom: "" });
  });
});

describe("profileIdentitySchema", () => {
  const base = { prenom: "Jean-Marc", nom: "N'Dong", pays: "GA", dial: "", telephone: "077 12 34 56" };

  it("accepte noms composés, apostrophes et accents", () => {
    expect(profileIdentitySchema.safeParse(base).success).toBe(true);
    expect(profileIdentitySchema.safeParse({ ...base, prenom: "Éloïse", nom: "Mba’Obame" }).success).toBe(true);
  });

  it("refuse chiffres, symboles, vide, plus de 60 caractères", () => {
    expect(profileIdentitySchema.safeParse({ ...base, prenom: "Jean2" }).success).toBe(false);
    expect(profileIdentitySchema.safeParse({ ...base, nom: "<b>" }).success).toBe(false);
    expect(profileIdentitySchema.safeParse({ ...base, prenom: "  " }).success).toBe(false);
    expect(profileIdentitySchema.safeParse({ ...base, nom: "a".repeat(61) }).success).toBe(false);
  });

  it("refuse un pays inconnu et un numéro invalide (erreur sur le bon champ)", () => {
    expect(profileIdentitySchema.safeParse({ ...base, pays: "XX" }).success).toBe(false);
    const r = profileIdentitySchema.safeParse({ ...base, telephone: "abc" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].path).toEqual(["telephone"]);
  });

  it("pays « Autre » : l'indicatif saisi est utilisé", () => {
    expect(profileIdentitySchema.safeParse({ ...base, pays: "OTHER", dial: "+225", telephone: "0712345678" }).success).toBe(true);
    expect(profileIdentitySchema.safeParse({ ...base, pays: "OTHER", dial: "", telephone: "0712345678" }).success).toBe(false);
  });
});

describe("missingProfileFields / progressLabel (popup)", () => {
  const complete = { prenom: "A", nomFamille: "B", pays: "GA", whatsapp: "+241077123456", termsAcceptedAt: "2026-12-18" };

  it("profil complet → rien", () => {
    expect(missingProfileFields(complete)).toEqual([]);
  });

  it("liste seulement les champs manquants, dans l'ordre d'affichage", () => {
    expect(missingProfileFields({ ...complete, pays: null, termsAcceptedAt: null })).toEqual(["pays", "terms"]);
    expect(missingProfileFields({ prenom: " ", nomFamille: null, pays: null, whatsapp: null, termsAcceptedAt: null })).toEqual([
      "prenom",
      "nom",
      "pays",
      "whatsapp",
      "terms",
    ]);
  });

  it("compte « X informations sur 4 » sans la case CGU", () => {
    expect(progressLabel(["pays", "whatsapp"])).toBe("2 informations sur 4");
    expect(progressLabel(["prenom", "nom", "pays", "whatsapp", "terms"])).toBe("0 information sur 4");
    expect(progressLabel(["whatsapp", "terms"])).toBe("3 informations sur 4");
  });
});

describe("orderedCountries", () => {
  it("CEMAC en tête, puis alphabétique, « Autre » en dernier", () => {
    const codes = orderedCountries().map((c) => c.code);
    expect(codes.slice(0, 6)).toEqual(["CM", "CF", "CG", "GA", "GQ", "TD"]);
    expect(codes[codes.length - 1]).toBe("OTHER");
    expect(codes).toHaveLength(COUNTRIES.length);
  });
});

describe("cohérence avec la migration SQL", () => {
  it("la liste des pays de profile_valid_country correspond à COUNTRIES", () => {
    const sql = readFileSync("supabase/migrations/20261218100000_profil_identite.sql", "utf8");
    const block = sql.match(/function public\.profile_valid_country[\s\S]*?array\[([\s\S]*?)\]::text\[\]/);
    const codes = [...(block?.[1] ?? "").matchAll(/'([A-Z]+)'/g)].map((m) => m[1]).sort();
    expect(codes).toEqual(COUNTRIES.map((c) => c.code).sort());
  });

  it("chaque pays sauf « Autre » a un indicatif", () => {
    for (const c of COUNTRIES) {
      if (c.code === "OTHER") expect(c.dial).toBe("");
      else expect(c.dial).toMatch(/^\+[1-9][0-9]{0,3}$/);
    }
  });
});
