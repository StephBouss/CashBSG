// Toutes les tables du schéma public, sauvegardées par backup-data.mjs et
// rechargées par restore-data.mjs. À tenir à jour à chaque nouvelle table :
// la restauration s'arrête si le schéma cible contient une table absente
// de cette liste.
export const TABLES = [
  "profiles",
  "categories",
  "incomes",
  "expenses",
  "goals",
  "goal_contributions",
  "savings_accounts",
  "savings_movements",
  "recurring_transactions",
  "ai_messages",
  "ai_quota_usage",
  "ai_usage",
  "ai_monthly_reviews",
  "notifications",
  "upgrade_requests",
  "free_month_credits",
  "referral_codes",
  "referrals",
  "spending_challenges",
  "client_errors",
  "admin_audit_log",
  "account_deletions",
  "app_settings",
  "plan_catalog",
];
