import { env } from "cloudflare:workers";
import type { Route } from "./+types/photos";

// Serves apartment photos from R2.
export async function loader({ params }: Route.LoaderArgs) {
  const key = params["*"];
  if (!key || !key.startsWith("apartments/")) throw new Response("Not found", { status: 404 });

  const object = await env.PHOTOS.get(key);
  if (!object) throw new Response("Not found", { status: 404 });

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("etag", object.httpEtag);
  // Keys contain a random id and are never reused, so they can be cached forever.
  headers.set("Cache-Control", "public, max-age=31536000, immutable");
  headers.set("X-Content-Type-Options", "nosniff");
  return new Response(object.body, { headers });
}
