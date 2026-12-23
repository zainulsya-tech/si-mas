import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Panel } from "@/components/sim/kit";
import { pageHead } from "@/lib/sim";

export const Route = createFileRoute("/_authenticated/admin/hak-akses")({
  head: () => pageHead("Matriks Hak Akses", "Matriks Hak Akses — SIM Asrama Haji Jakarta."),
  component: () => (
    <>
      <PageHeader title="Matriks Hak Akses" />
      <Panel>
        <p className="py-10 text-center text-sm text-muted-foreground">Halaman ini belum selesai dibangun.</p>
      </Panel>
    </>
  ),
});
