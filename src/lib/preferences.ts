export interface LanguageOption {
  code: string;
  label: string;
  flag: string;
}

export const LANGUAGES: LanguageOption[] = [
  { code: "fr", label: "Français", flag: "🇫🇷" },
  { code: "en", label: "Anglais", flag: "🇬🇧" },
  { code: "es", label: "Espagnol", flag: "🇪🇸" },
  { code: "ar", label: "Arabe", flag: "🇸🇦" },
  { code: "zh", label: "Mandarin", flag: "🇨🇳" },
];

export interface CurrencyOption {
  code: string;
  label: string;
  flag: string;
}

export const CURRENCIES: CurrencyOption[] = [
  { code: "FCFA", label: "Franc CFA", flag: "🌍" },
  { code: "EUR", label: "Euro", flag: "🇪🇺" },
  { code: "USD", label: "Dollar américain", flag: "🇺🇸" },
  { code: "CNY", label: "Yuan (monnaie chinoise)", flag: "🇨🇳" },
  { code: "GBP", label: "Livre sterling (anglaise)", flag: "🇬🇧" },
  { code: "AED", label: "Dirham des Émirats (arabe)", flag: "🇦🇪" },
];

export interface CountryOption {
  code: string;
  label: string;
  flag: string;
  /** Indicatif téléphonique international (« +241 »). Vide pour « Autre » : saisi par l'utilisateur. */
  dial: string;
}

export const COUNTRIES: CountryOption[] = [
  { code: "SN", label: "Sénégal", flag: "🇸🇳", dial: "+221" },
  { code: "CI", label: "Côte d'Ivoire", flag: "🇨🇮", dial: "+225" },
  { code: "ML", label: "Mali", flag: "🇲🇱", dial: "+223" },
  { code: "BF", label: "Burkina Faso", flag: "🇧🇫", dial: "+226" },
  { code: "BJ", label: "Bénin", flag: "🇧🇯", dial: "+229" },
  { code: "TG", label: "Togo", flag: "🇹🇬", dial: "+228" },
  { code: "NE", label: "Niger", flag: "🇳🇪", dial: "+227" },
  { code: "GW", label: "Guinée-Bissau", flag: "🇬🇼", dial: "+245" },
  { code: "CM", label: "Cameroun", flag: "🇨🇲", dial: "+237" },
  { code: "GA", label: "Gabon", flag: "🇬🇦", dial: "+241" },
  { code: "CG", label: "Congo-Brazzaville", flag: "🇨🇬", dial: "+242" },
  { code: "CD", label: "RD Congo", flag: "🇨🇩", dial: "+243" },
  { code: "TD", label: "Tchad", flag: "🇹🇩", dial: "+235" },
  { code: "CF", label: "Centrafrique", flag: "🇨🇫", dial: "+236" },
  { code: "GQ", label: "Guinée équatoriale", flag: "🇬🇶", dial: "+240" },
  { code: "GN", label: "Guinée", flag: "🇬🇳", dial: "+224" },
  { code: "MR", label: "Mauritanie", flag: "🇲🇷", dial: "+222" },
  { code: "MA", label: "Maroc", flag: "🇲🇦", dial: "+212" },
  { code: "DZ", label: "Algérie", flag: "🇩🇿", dial: "+213" },
  { code: "TN", label: "Tunisie", flag: "🇹🇳", dial: "+216" },
  { code: "EG", label: "Égypte", flag: "🇪🇬", dial: "+20" },
  { code: "NG", label: "Nigéria", flag: "🇳🇬", dial: "+234" },
  { code: "GH", label: "Ghana", flag: "🇬🇭", dial: "+233" },
  { code: "SA", label: "Arabie Saoudite", flag: "🇸🇦", dial: "+966" },
  { code: "AE", label: "Émirats Arabes Unis", flag: "🇦🇪", dial: "+971" },
  { code: "FR", label: "France", flag: "🇫🇷", dial: "+33" },
  { code: "BE", label: "Belgique", flag: "🇧🇪", dial: "+32" },
  { code: "CH", label: "Suisse", flag: "🇨🇭", dial: "+41" },
  { code: "CA", label: "Canada", flag: "🇨🇦", dial: "+1" },
  { code: "GB", label: "Royaume-Uni", flag: "🇬🇧", dial: "+44" },
  { code: "US", label: "États-Unis", flag: "🇺🇸", dial: "+1" },
  { code: "ES", label: "Espagne", flag: "🇪🇸", dial: "+34" },
  { code: "CN", label: "Chine", flag: "🇨🇳", dial: "+86" },
  { code: "OTHER", label: "Autre", flag: "🌍", dial: "" },
];
