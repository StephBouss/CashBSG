// Traduit en français les erreurs renvoyées par Supabase Auth (toujours en anglais).
// On se fie d'abord au code d'erreur, puis au texte pour les anciennes réponses sans code.

type AuthErrorLike = { code?: string | null; message?: string | null; status?: number | null };

const GENERIC = "Une erreur est survenue. Réessayez dans un instant.";

const BY_CODE: Record<string, string> = {
  over_email_send_rate_limit:
    "Trop d'emails envoyés pour le moment. Réessayez dans une heure ou continuez avec Google.",
  over_request_rate_limit: "Trop de tentatives. Patientez quelques minutes avant de réessayer.",
  over_sms_send_rate_limit: "Trop de demandes pour le moment. Réessayez plus tard.",
  user_already_exists: "Un compte existe déjà avec cet email. Connectez-vous ou réinitialisez votre mot de passe.",
  email_exists: "Un compte existe déjà avec cet email. Connectez-vous ou réinitialisez votre mot de passe.",
  invalid_credentials: "Email ou mot de passe incorrect.",
  email_not_confirmed: "Votre email n'est pas encore confirmé. Cliquez sur le lien reçu par email.",
  weak_password: "Mot de passe trop faible. Utilisez au moins 8 caractères avec lettres et chiffres.",
  same_password: "Le nouveau mot de passe doit être différent de l'ancien.",
  signup_disabled: "Les inscriptions sont momentanément fermées.",
  email_provider_disabled: "L'inscription par email est momentanément indisponible. Continuez avec Google.",
  email_address_invalid: "Cette adresse email n'est pas acceptée. Vérifiez-la ou utilisez-en une autre.",
  email_address_not_authorized: "Cette adresse email n'est pas acceptée pour le moment.",
  validation_failed: "Les informations saisies sont invalides. Vérifiez l'email et le mot de passe.",
  user_banned: "Ce compte est suspendu. Contactez le support.",
  user_not_found: "Aucun compte ne correspond à cet email.",
  session_not_found: "Votre session a expiré. Reconnectez-vous.",
  session_expired: "Votre session a expiré. Reconnectez-vous.",
  refresh_token_not_found: "Votre session a expiré. Reconnectez-vous.",
  otp_expired: "Le lien a expiré ou a déjà été utilisé. Demandez-en un nouveau.",
  flow_state_expired: "Le lien a expiré. Recommencez l'opération.",
  reauthentication_needed: "Pour des raisons de sécurité, reconnectez-vous avant de changer votre mot de passe.",
  request_timeout: "Le serveur met trop de temps à répondre. Réessayez.",
};

const BY_MESSAGE: Array<[RegExp, string]> = [
  [/email rate limit/i, BY_CODE.over_email_send_rate_limit],
  [/rate limit|too many requests/i, BY_CODE.over_request_rate_limit],
  [/already (registered|exists)/i, BY_CODE.user_already_exists],
  [/invalid login credentials/i, BY_CODE.invalid_credentials],
  [/email not confirmed/i, BY_CODE.email_not_confirmed],
  [/password should|weak password/i, BY_CODE.weak_password],
  [/different from the old password/i, BY_CODE.same_password],
  [/signups? not allowed|signup.*disabled/i, BY_CODE.signup_disabled],
  [/invalid.*email|email.*invalid/i, BY_CODE.email_address_invalid],
  [/expired/i, BY_CODE.otp_expired],
  [/failed to fetch|network/i, "Connexion impossible. Vérifiez votre accès à Internet et réessayez."],
];

export function translateAuthError(error: AuthErrorLike | null | undefined): string {
  if (!error) return GENERIC;
  if (error.code && BY_CODE[error.code]) return BY_CODE[error.code];
  const message = error.message ?? "";
  for (const [pattern, fr] of BY_MESSAGE) {
    if (pattern.test(message)) return fr;
  }
  if (error.status === 429) return BY_CODE.over_request_rate_limit;
  return GENERIC;
}
