import { createFileRoute } from "@tanstack/react-router";
import { ReportsPage } from "@/components/sim/reports";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/keuangan/buku-besar")({ head: () => pageHead("Buku Besar", "Buku besar penerimaan Asrama Haji Jakarta."), component: () => <ReportsPage defaultReport="Buku Besar" /> });
