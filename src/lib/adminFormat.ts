/** Petits formateurs partagés par les écrans d'administration. */
const numberFormatter = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

export function formatDevise(montant: number, devise: string) {
  return `${numberFormatter.format(Math.round(montant))} ${devise}`;
}

export function initials(nom: string | null, email: string | null) {
  const source = nom || email || "?";
  return source.charAt(0).toUpperCase();
}

export function firstName(nom: string | null) {
  if (!nom) return null;
  return nom.split(" ")[0];
}
