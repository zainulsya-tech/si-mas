import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Panel } from "@/components/sim/kit";
import { pageHead } from "@/lib/sim";

export const Route = createFileRoute("/_authenticated/reservasi/daftar")({
  head: () => pageHead("Daftar Reservasi", "Daftar Reservasi — SIM Asrama Haji Jakarta."),
  component: () => (
    <>
      <PageHeader title="Daftar Reservasi" />
      <Panel>
        <p className="py-10 text-center text-sm text-muted-foreground">Halaman ini belum selesai dibangun.</p>
      </Panel>
    </>
  ),
});
