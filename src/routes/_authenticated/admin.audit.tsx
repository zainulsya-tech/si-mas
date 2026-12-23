import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Panel } from "@/components/sim/kit";
import { pageHead } from "@/lib/sim";

export const Route = createFileRoute("/_authenticated/admin/audit")({
  head: () => pageHead("Audit Trail", "Audit Trail — SIM Asrama Haji Jakarta."),
  component: () => (
    <>
      <PageHeader title="Audit Trail" />
      <Panel>
        <p className="py-10 text-center text-sm text-muted-foreground">Halaman ini belum selesai dibangun.</p>
      </Panel>
    </>
  ),
});
