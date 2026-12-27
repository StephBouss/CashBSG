import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// Modèles d'e-mails Supabase Auth (supabase/templates) : à coller dans le
// tableau de bord. Ces tests gardent les règles du README.
const dir = resolve(__dirname, "../../supabase/templates");
const files = readdirSync(dir).filter((f) => f.endsWith(".html"));
const read = (f: string) => readFileSync(resolve(dir, f), "utf8");

// Seules variables autorisées : liens et adresses générés par Supabase.
const ALLOWED = new Set(["{{ .ConfirmationURL }}", "{{ .Email }}", "{{ .NewEmail }}"]);

describe("modèles d'e-mails d'authentification", () => {
  it("couvre les e-mails attendus", () => {
    expect(files.sort()).toEqual([
      "confirmation.html",
      "email_change.html",
      "invite.html",
      "magic_link.html",
      "password_changed_notification.html",
      "recovery.html",
    ]);
  });

  it.each(files)("%s : en français, sans données saisies par l'utilisateur", (f) => {
    const html = read(f);
    expect(html).toContain('<html lang="fr">');
    // Aucune variable hors liste blanche (en particulier pas de .Data.*).
    const vars = html.match(/\{\{[^}]*\}\}/g) ?? [];
    for (const v of vars) expect(ALLOWED.has(v), `variable interdite ${v}`).toBe(true);
    expect(html).not.toMatch(/\.Data\b/);
    // Pas d'image ni de script externes.
    expect(html).not.toMatch(/<img|<script|<link/i);
    // Vouvoiement : pas de tutoiement courant.
    // (lettres accentuées comprises : « n'êtes » ne doit pas compter.)
    expect(html).not.toMatch(/(?<![\p{L}])(ton|ta|tes|toi|tu)(?![\p{L}])/iu);
  });

  it.each(files.filter((f) => f !== "password_changed_notification.html"))("%s : bouton et lien de secours", (f) => {
    const html = read(f);
    expect(html.match(/\{\{ \.ConfirmationURL \}\}/g)?.length).toBe(3); // bouton + lien affiché + href du lien
  });
});
