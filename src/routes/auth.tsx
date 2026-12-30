import { createFileRoute } from "@tanstack/react-router";
import { LoginPage } from "@/components/sim/login-page";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Masuk Petugas — SI - MAS (Sistem Informasi Manajemen Asrama Haji Jakarta)" },
      {
        name: "description",
        content: "Halaman masuk petugas Sistem Informasi Manajemen Asrama Haji Jakarta.",
      },
      { property: "og:title", content: "Masuk Petugas — SI - MAS (Sistem Informasi Manajemen Asrama Haji Jakarta)" },
      {
        property: "og:description",
        content: "Halaman masuk petugas Sistem Informasi Manajemen Asrama Haji Jakarta.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LoginPage,
});
