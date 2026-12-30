import { createFileRoute } from "@tanstack/react-router";
import { AuditPage } from "@/components/sim/administration";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/admin/audit")({ head: () => pageHead("Jejak Audit", "Jejak Audit — SI - MAS (Sistem Informasi Manajemen Asrama Haji Jakarta)."), component: AuditPage });
