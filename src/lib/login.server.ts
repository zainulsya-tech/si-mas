import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { usernameToEmail } from "./sim";

export type NipSignIn = { ok: true; accessToken: string; refreshToken: string } | { ok: false };

/** Signs in with a NIP. The username behind the NIP never leaves the server unless the password is correct. */
export async function signInByNip(identifier: string, password: string): Promise<NipSignIn> {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) return { ok: false };
  const { data } = await supabaseAdmin
    .from("profiles")
    .select("username")
    .eq("nip", identifier)
    .eq("active", true)
    .limit(1)
    .maybeSingle();
  if (!data?.username) return { ok: false };
  const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: key, "content-type": "application/json" },
    body: JSON.stringify({ email: usernameToEmail(data.username), password }),
  });
  if (!res.ok) return { ok: false };
  const body = (await res.json()) as { access_token?: string; refresh_token?: string };
  if (!body.access_token || !body.refresh_token) return { ok: false };
  return { ok: true, accessToken: body.access_token, refreshToken: body.refresh_token };
}
