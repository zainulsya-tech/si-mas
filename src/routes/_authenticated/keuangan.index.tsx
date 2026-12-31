import { createFileRoute } from "@tanstack/react-router";
import { FinancePage } from "@/components/sim/finance";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/keuangan/")({ head: () => pageHead("Keuangan", "Tagihan belum lunas, pembayaran, dan daftar kwitansi."), component: FinancePage });
