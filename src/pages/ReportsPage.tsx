import { ReportsDashboard } from "@/components/reports/ReportsDashboard";
import { PageHeader } from "@/components/ui/PageHeader";

export default function ReportsPage() {
  return (
    <div className="flex flex-col min-w-0">
      <PageHeader
        title={
          <>
            Comprendre où va votre <PageHeader.Highlight>argent</PageHeader.Highlight>
          </>
        }
        subtitle="Tendances, catégories et évolution mois après mois."
      />
      <ReportsDashboard />
    </div>
  );
}
