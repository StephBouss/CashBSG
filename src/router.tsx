import { lazy } from "react";
import { createBrowserRouter, Navigate } from "react-router-dom";
import App from "@/App";
import { LazyPage } from "@/components/layout/LazyPage";
import { AppLayout } from "@/components/layout/AppLayout";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { RouteError } from "@/components/RouteError";

const LandingPage = lazy(() => import("@/pages/LandingPage"));
const LoginPage = lazy(() => import("@/pages/LoginPage"));
const DashboardPage = lazy(() => import("@/pages/DashboardPage"));
const IncomesPage = lazy(() => import("@/pages/IncomesPage"));
const ExpensesPage = lazy(() => import("@/pages/ExpensesPage"));
const TrackerPage = lazy(() => import("@/pages/TrackerPage"));
const FinancesPage = lazy(() => import("@/pages/FinancesPage"));
const GoalsPage = lazy(() => import("@/pages/GoalsPage"));
const ReportsPage = lazy(() => import("@/pages/ReportsPage"));
const AiAdvisorPage = lazy(() => import("@/pages/AiAdvisorPage"));
const UpgradePage = lazy(() => import("@/pages/UpgradePage"));
const PaymentReturnPage = lazy(() => import("@/pages/PaymentReturnPage"));
const TestPaymentPage = lazy(() => import("@/pages/TestPaymentPage"));
const SettingsPage = lazy(() => import("@/pages/SettingsPage"));
const ChoosePlanPage = lazy(() => import("@/pages/ChoosePlanPage"));
const AdminPage = lazy(() => import("@/pages/AdminPage"));
const ResetPasswordPage = lazy(() => import("@/pages/ResetPasswordPage"));
const MentionsLegalesPage = lazy(() => import("@/pages/legal/MentionsLegalesPage"));
const CGUPage = lazy(() => import("@/pages/legal/CGUPage"));
const PolitiqueConfidentialitePage = lazy(() => import("@/pages/legal/PolitiqueConfidentialitePage"));
const BetaFeedbackPage = lazy(() => import("@/pages/BetaFeedbackPage"));
const AppBetaFeedbackPage = lazy(() => import("@/pages/AppBetaFeedbackPage"));
const NotFoundPage = lazy(() => import("@/pages/NotFoundPage"));

export const router = createBrowserRouter([
  {
    path: "/",
    element: <App />,
    // Une page qui plante affiche un écran clair (et l'erreur est enregistrée).
    errorElement: <RouteError />,
    children: [
      { index: true, element: <LazyPage><LandingPage /></LazyPage> },
      { path: "login", element: <LazyPage><LoginPage /></LazyPage> },
      { path: "signup", element: <LazyPage><LoginPage /></LazyPage> },
      { path: "reinitialiser-mot-de-passe", element: <LazyPage><ResetPasswordPage /></LazyPage> },
      { path: "bienvenue", element: <LazyPage><ChoosePlanPage /></LazyPage> },
      { path: "mentions-legales", element: <LazyPage><MentionsLegalesPage /></LazyPage> },
      { path: "cgu", element: <LazyPage><CGUPage /></LazyPage> },
      { path: "confidentialite", element: <LazyPage><PolitiqueConfidentialitePage /></LazyPage> },
      { path: "avis", element: <LazyPage><BetaFeedbackPage /></LazyPage> },
      {
        path: "app",
        element: <AppLayout />,
        children: [
          { index: true, element: <LazyPage><DashboardPage /></LazyPage> },
          { path: "revenus", element: <LazyPage><IncomesPage /></LazyPage> },
          { path: "depenses", element: <LazyPage><ExpensesPage /></LazyPage> },
          { path: "tracker", element: <LazyPage><TrackerPage /></LazyPage> },
          { path: "finances", element: <LazyPage><FinancesPage /></LazyPage> },
          { path: "objectifs", element: <LazyPage><GoalsPage /></LazyPage> },
          { path: "rapports", element: <LazyPage><ReportsPage /></LazyPage> },
          { path: "conseiller-ia", element: <LazyPage><AiAdvisorPage /></LazyPage> },
          { path: "mise-a-niveau", element: <LazyPage><UpgradePage /></LazyPage> },
          { path: "paiement/retour", element: <LazyPage><PaymentReturnPage /></LazyPage> },
          { path: "test-paiement", element: <LazyPage><TestPaymentPage /></LazyPage> },
          { path: "parametres", element: <LazyPage><SettingsPage /></LazyPage> },
          { path: "avis", element: <LazyPage><AppBetaFeedbackPage /></LazyPage> },
          // Ancienne adresse de l'espace admin, conservée pour les favoris.
          { path: "admin", element: <Navigate to="/admin" replace /> },
        ],
      },
      {
        path: "admin",
        element: <AdminLayout />,
        children: [{ index: true, element: <LazyPage><AdminPage /></LazyPage> }],
      },
      // Adresse inconnue (y compris sous /app) : page 404 plutôt qu'une page vide.
      { path: "*", element: <LazyPage><NotFoundPage /></LazyPage> },
    ],
  },
]);
