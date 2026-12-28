import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/_authenticated/pemeliharaan/daftar")({ beforeLoad: () => { throw redirect({ to: "/operasional/pemeliharaan" }); } });
