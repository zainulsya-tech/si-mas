import { createFileRoute } from "@tanstack/react-router";
import { ReportsPage } from "@/components/sim/reports";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/laporan/berita-acara")({ head: () => pageHead("Berita Acara Harian", "Berita acara pemakaian unit per hari."), component: () => <ReportsPage defaultReport="Berita Acara Harian" /> });
