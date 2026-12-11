import { config } from "./config.server";

// The admin area sits behind Cloudflare Access. Access adds a signed JWT to
// every request it lets through; verifying it here means the admin stays
// protected even if the Worker is reached by a route Access does not cover.

interface Jwk {
  kid: string;
  kty: string;
  n: string;
  e: string;
  alg?: string;
}

let cachedKeys: { fetchedAt: number; keys: Jwk[] } | undefined;

async function accessKeys(teamDomain: string): Promise<Jwk[]> {
  if (cachedKeys && Date.now() - cachedKeys.fetchedAt < 3_600_000) return cachedKeys.keys;
  const response = await fetch(`https://${teamDomain}/cdn-cgi/access/certs`, {
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) throw new Error(`Access certs: HTTP ${response.status}`);
  const { keys } = (await response.json()) as { keys: Jwk[] };
  cachedKeys = { fetchedAt: Date.now(), keys };
  return keys;
}

function base64UrlDecode(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "="));
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function verifyAccessJwt(token: string): Promise<string | null> {
  const teamDomain = config.accessTeamDomain.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const [headerPart, payloadPart, signaturePart] = token.split(".");
  if (!headerPart || !payloadPart || !signaturePart) return null;

  const decode = (part: string) => JSON.parse(new TextDecoder().decode(base64UrlDecode(part)));
  const header = decode(headerPart) as { kid?: string; alg?: string };
  const payload = decode(payloadPart) as {
    aud?: string | string[];
    exp?: number;
    iss?: string;
    email?: string;
  };
  if (header.alg !== "RS256") return null;

  const jwk = (await accessKeys(teamDomain)).find((key) => key.kid === header.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey(
    "jwk",
    jwk as JsonWebKey,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const valid = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    base64UrlDecode(signaturePart),
    new TextEncoder().encode(`${headerPart}.${payloadPart}`),
  );
  if (!valid) return null;

  const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!audiences.includes(config.accessAud)) return null;
  if (payload.iss !== `https://${teamDomain}`) return null;
  if (!payload.exp || payload.exp < Date.now() / 1000) return null;
  return payload.email ?? "admin";
}

/**
 * Allow the request into /admin or throw a 403.
 * Returns the signed-in admin's email.
 */
export async function requireAdmin(request: Request): Promise<string> {
  if (!config.accessTeamDomain || !config.accessAud) {
    // Not configured: only acceptable on a developer's machine.
    if (import.meta.env.DEV) return "dev@localhost";
    throw new Response("Admin access is not configured", { status: 403 });
  }

  const token = request.headers.get("Cf-Access-Jwt-Assertion");
  let email: string | null = null;
  try {
    email = token ? await verifyAccessJwt(token) : null;
  } catch (error) {
    console.error("[access] verification failed", error);
  }
  if (!email) throw new Response("Forbidden", { status: 403 });
  return email;
}
