import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/_authenticated/operasional/")({ beforeLoad: () => { throw redirect({ to: "/operasional/pemeliharaan" }); } });
