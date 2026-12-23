import { createFileRoute } from "@tanstack/react-router";
import { ProfilePage } from "@/components/sim/profile-help";
import { pageHead } from "@/lib/sim";
export const Route = createFileRoute("/_authenticated/profil")({ head: () => pageHead("Profil & Keamanan", "Data profil dan keamanan akun petugas."), component: ProfilePage });
