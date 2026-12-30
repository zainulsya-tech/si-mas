import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { signInByNip } from "./login.server";

/** Sign-in with NIP and password. Answers only "signed in" or "not signed in". */
export const signInWithNip = createServerFn({ method: "POST" })
  .validator((d) => z.object({ identifier: z.string().trim().min(1).max(60), password: z.string().min(1).max(200) }).parse(d))
  .handler(async ({ data }) => signInByNip(data.identifier, data.password));
