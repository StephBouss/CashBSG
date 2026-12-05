import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "react-router-dom";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/react";
import { router } from "@/router";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { installGlobalErrorLogging } from "@/lib/errorLogging";
import { captureReferralFromSearch } from "@/lib/referral";
import "@/index.css";

installGlobalErrorLogging();
// Lien de parrainage (?ref=CODE) : mémorisé dès l'arrivée, quelle que soit la page.
captureReferralFromSearch(window.location.search);

const queryClient = new QueryClient();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </ErrorBoundary>
    <Analytics />
    <SpeedInsights />
  </StrictMode>
);
