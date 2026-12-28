import { createFileRoute } from "@tanstack/react-router";
import { ReportsPage } from "@/components/sim/reports";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/laporan/keuangan")({ head: () => pageHead("Laporan Keuangan", "Penerimaan pembayaran Asrama Haji Jakarta."), component: () => <ReportsPage defaultReport="Laporan Keuangan" /> });
