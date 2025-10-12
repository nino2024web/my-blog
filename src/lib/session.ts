const MAX_AGE_MS = 1000 * 60 * 60 * 24 * 30; // 30日
export const OWNER_SESSION_COOKIE = "owner_session";

async function hmac(ts: string, keyStr: string) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(keyStr),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, enc.encode(ts));
  return Array.from(new Uint8Array(mac))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function verifyOwnerSession(token?: string | null) {
  if (!token) return false;
  const [ts, sig] = token.split(".");
  if (!ts || !sig) return false;
  const timestamp = Number(ts);
  if (!Number.isFinite(timestamp)) return false;
  if (!process.env.SESSION_SECRET) return false;
  if (Date.now() - timestamp > MAX_AGE_MS) return false;
  const expect = await hmac(ts, process.env.SESSION_SECRET);
  return sig === expect;
}

export async function isOwnerLoggedIn() {
  const [{ cookies }, { unstable_noStore }] = await Promise.all([
    import("next/headers"),
    import("next/cache"),
  ]);
  const token = cookies().get(OWNER_SESSION_COOKIE)?.value;
  const ok = await verifyOwnerSession(token);
  if (ok) {
    unstable_noStore();
  }
  return ok;
}

export { MAX_AGE_MS };
