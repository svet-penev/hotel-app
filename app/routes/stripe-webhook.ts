import { env } from "cloudflare:workers";
import Stripe from "stripe";
import { handleStripeEvent, stripe } from "~/lib/bookings.server";
import type { Route } from "./+types/stripe-webhook";

export async function action({ request }: Route.ActionArgs) {
  const signature = request.headers.get("stripe-signature");
  if (!signature || !env.STRIPE_WEBHOOK_SECRET) {
    return new Response("Missing signature", { status: 400 });
  }

  let event: Stripe.Event;
  try {
    // The signature covers the exact bytes Stripe sent
    event = await stripe().webhooks.constructEventAsync(
      await request.text(),
      signature,
      env.STRIPE_WEBHOOK_SECRET,
      undefined,
      Stripe.createSubtleCryptoProvider(),
    );
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  // An error here returns 500, and Stripe redelivers the event later.
  // Handling is idempotent, so redelivery is safe.
  await handleStripeEvent(event);
  return new Response("ok");
}
