import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Panel } from "@/components/sim/kit";
import { pageHead } from "@/lib/sim";

export const Route = createFileRoute("/_authenticated/pemeliharaan/daftar")({
  head: () => pageHead("Daftar Pemeliharaan", "Daftar Pemeliharaan — SIM Asrama Haji Jakarta."),
  component: () => (
    <>
      <PageHeader title="Daftar Pemeliharaan" />
      <Panel>
        <p className="py-10 text-center text-sm text-muted-foreground">Halaman ini belum selesai dibangun.</p>
      </Panel>
    </>
  ),
});
