import { createFileRoute } from "@tanstack/react-router";
import { QualityControlPage } from "@/components/sim/operations";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/pemeliharaan/qc")({ head: () => pageHead("Quality Control", "Pemeriksaan hasil kebersihan dan perbaikan."), component: QualityControlPage });
