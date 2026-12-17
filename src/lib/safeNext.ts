/**
 * Destination après connexion passée en ?next=. Seuls les chemins internes de
 * l'application (/app...) sont acceptés, pour éviter toute redirection externe.
 */
export function safeNext(search: string, fallback = "/app"): string {
  const next = new URLSearchParams(search).get("next");
  if (!next || !/^\/app(\/[\w\-/]*)?$/.test(next)) return fallback;
  return next;
}
