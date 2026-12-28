import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/_authenticated/pemeliharaan/kebersihan")({ beforeLoad: () => { throw redirect({ to: "/operasional/kebersihan" }); } });
