import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripeClient } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/server";
import { FREE_MESSAGE_LIMIT, PRO_MESSAGE_LIMIT } from "@/lib/constants";
import { isSupabaseAdminConfigured } from "@/lib/supabase/env";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const stripe = getStripeClient();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();

  if (!stripe || !webhookSecret) {
    return NextResponse.json(
      { error: "Stripe webhook secret is not configured." },
      { status: 503 }
    );
  }

  if (!isSupabaseAdminConfigured()) {
    return NextResponse.json(
      { error: "SUPABASE_SECRET_KEY is required to process Stripe webhooks." },
      { status: 503 }
    );
  }

  const signature = req.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json(
      { error: "Missing stripe-signature header." },
      { status: 400 }
    );
  }

  const rawBody = await req.text();
  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid signature";
    return NextResponse.json({ error: `Webhook error: ${message}` }, { status: 400 });
  }

  const admin = createAdminClient();

  // Idempotency guard: ignore events already recorded
  const { error: idempError } = await admin
    .from("stripe_webhook_events")
    .insert({ id: event.id, type: event.type });

  if (idempError) {
    if (idempError.code === "23505") {
      return NextResponse.json({ received: true, duplicate: true });
    }
    return NextResponse.json({ error: idempError.message }, { status: 500 });
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        const userId =
          session.client_reference_id || session.metadata?.user_id || null;

        if (userId) {
          const customerId =
            typeof session.customer === "string"
              ? session.customer
              : session.customer?.id ?? null;
          const subscriptionId =
            typeof session.subscription === "string"
              ? session.subscription
              : session.subscription?.id ?? null;

          const { error } = await admin
            .from("profiles")
            .update({
              plan: "pro",
              message_limit: PRO_MESSAGE_LIMIT,
              stripe_customer_id: customerId,
              stripe_subscription_id: subscriptionId,
              updated_at: new Date().toISOString(),
            })
            .eq("id", userId);

          if (error) throw error;
        }
        break;
      }

      case "customer.subscription.deleted": {
        const subscription = event.data.object as Stripe.Subscription;
        const { error } = await admin
          .from("profiles")
          .update({
            plan: "free",
            message_limit: FREE_MESSAGE_LIMIT,
            stripe_subscription_id: null,
            widget_brand_label: true,
            updated_at: new Date().toISOString(),
          })
          .eq("stripe_subscription_id", subscription.id);

        if (error) throw error;
        break;
      }

      default:
        break;
    }
  } catch (err) {
    // Allow Stripe to retry by removing the idempotency row on failure
    await admin.from("stripe_webhook_events").delete().eq("id", event.id);
    const message =
      err instanceof Error ? err.message : "Failed to handle Stripe webhook event.";
    return NextResponse.json({ error: message }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
