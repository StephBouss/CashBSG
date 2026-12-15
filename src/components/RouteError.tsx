import { useEffect } from "react";
import { isRouteErrorResponse, useRouteError } from "react-router-dom";
import { ErrorFallback } from "@/components/ErrorBoundary";
import { logClientError } from "@/lib/errorLogging";

/**
 * Erreur pendant l'affichage d'une page. React Router intercepte ces erreurs
 * avant l'ErrorBoundary de main.tsx : sans ce composant, l'utilisateur verrait
 * l'écran technique « Unexpected Application Error ».
 */
export function RouteError() {
  const error = useRouteError();

  useEffect(() => {
    if (isRouteErrorResponse(error)) return;
    logClientError(error, "react-router");
  }, [error]);

  return <ErrorFallback onRetry={() => window.location.reload()} />;
}
