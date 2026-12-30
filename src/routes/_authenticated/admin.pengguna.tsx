import { createFileRoute } from "@tanstack/react-router";
import { UsersPage } from "@/components/sim/administration";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/admin/pengguna")({ head: () => pageHead("Pengguna", "Pengguna — SI - MAS (Sistem Informasi Manajemen Asrama Haji Jakarta)."), component: UsersPage });
