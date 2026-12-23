import { createFileRoute } from "@tanstack/react-router";
import { PermissionsPage } from "@/components/sim/administration";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/admin/hak-akses")({ head: () => pageHead("Matriks Hak Akses", "Matriks Hak Akses — SIM Asrama Haji Jakarta."), component: PermissionsPage });
