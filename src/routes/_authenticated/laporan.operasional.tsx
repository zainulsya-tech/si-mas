import { createFileRoute } from "@tanstack/react-router";
import { ReportsPage } from "@/components/sim/reports";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/laporan/operasional")({ head: () => pageHead("Laporan Operasional", "Pemakaian unit dan fasilitas Asrama Haji Jakarta."), component: () => <ReportsPage defaultReport="Laporan Operasional" /> });
