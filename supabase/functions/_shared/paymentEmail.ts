// Email de confirmation de paiement (Resend). Contenu construit ici, sans
// dépendance Deno, pour être testé côté Vitest.

export interface PaymentEmailInput {
  planLabel: string;
  amountXaf: number;
  expiresAt: string | null;
  appUrl: string;
  name: string | null;
}

const amount = new Intl.NumberFormat("fr-FR");
const date = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Africa/Libreville",
});

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export function formatXaf(value: number): string {
  return `${amount.format(value).replace(/[\u202f\u00a0]/g, " ")} FCFA`;
}

export function buildPaymentEmail(input: PaymentEmailInput): { subject: string; html: string; text: string } {
  const plan = escapeHtml(input.planLabel);
  const until = input.expiresAt ? date.format(new Date(input.expiresAt)) : null;
  const hello = input.name ? `Bonjour ${escapeHtml(input.name)},` : "Bonjour,";
  const link = `${input.appUrl}/app`;
  const subject = `Paiement confirmé : formule ${input.planLabel} activée`;

  const text = [
    input.name ? `Bonjour ${input.name},` : "Bonjour,",
    "",
    `Votre paiement de ${formatXaf(input.amountXaf)} a bien été reçu.`,
    `Votre formule ${input.planLabel} est active${until ? ` jusqu'au ${until}` : ""}.`,
    "",
    `Accéder à votre espace : ${link}`,
    "",
    "Merci de votre confiance,",
    "L'équipe Iwadu Cash",
  ].join("\n");

  const html = `<!DOCTYPE html>
<html lang="fr"><body style="margin:0;padding:24px;background:#f1f5f4;font-family:Arial,Helvetica,sans-serif;color:#1a1d2e">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:16px;padding:32px">
<tr><td>
<p style="margin:0 0 8px;font-size:13px;color:#047857;font-weight:bold">Iwadu Cash</p>
<h1 style="margin:0 0 16px;font-size:22px">Paiement confirmé</h1>
<p style="margin:0 0 12px;font-size:15px;line-height:1.5">${hello}</p>
<p style="margin:0 0 12px;font-size:15px;line-height:1.5">Votre paiement de <strong>${formatXaf(input.amountXaf)}</strong> a bien été reçu.</p>
<p style="margin:0 0 24px;font-size:15px;line-height:1.5">Votre formule <strong>${plan}</strong> est active${until ? ` jusqu&#39;au <strong>${until}</strong>` : ""}.</p>
<p style="margin:0 0 24px"><a href="${link}" style="display:inline-block;background:#047857;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 24px;border-radius:12px">Accéder à mon espace</a></p>
<p style="margin:0;font-size:13px;color:#64748b;line-height:1.5">Merci de votre confiance,<br>L&#39;équipe Iwadu Cash</p>
</td></tr></table>
</body></html>`;

  return { subject, html, text };
}
