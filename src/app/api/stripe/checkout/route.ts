import { NextResponse } from "next/server";
import { getStripeClient } from "@/lib/stripe";
import { getVerifiedUser } from "@/lib/supabase/server";
import { getAppUrl } from "@/lib/supabase/env";

export async function POST(req: Request) {
  const auth = await getVerifiedUser();
  if (!auth) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const stripe = getStripeClient();
  if (!stripe) {
    return NextResponse.json(
      {
        error:
          "Stripe billing is not configured yet. Add STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET to .env.local to enable Test Mode upgrades.",
        code: "STRIPE_NOT_CONFIGURED",
      },
      { status: 503 }
    );
  }

  const { data: profile } = await auth.supabase
    .from("profiles")
    .select("email, plan, stripe_customer_id")
    .eq("id", auth.id)
    .single();

  if (profile?.plan === "pro") {
    return NextResponse.json(
      { error: "You are already on the Pro plan." },
      { status: 400 }
    );
  }

  const origin = new URL(req.url).origin;
  const appUrl = getAppUrl(origin);
  const priceId = process.env.STRIPE_PRO_PRICE_ID?.trim();

  try {
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      client_reference_id: auth.id,
      customer: profile?.stripe_customer_id || undefined,
      customer_email: profile?.stripe_customer_id
        ? undefined
        : profile?.email || auth.email || undefined,
      line_items: priceId
        ? [{ price: priceId, quantity: 1 }]
        : [
            {
              price_data: {
                currency: "usd",
                unit_amount: 1900,
                recurring: { interval: "month" },
                product_data: {
                  name: "ContextVault Pro",
                  description:
                    "2,000 AI messages/month, unlimited documents & URLs, white-label embed widget.",
                },
              },
              quantity: 1,
            },
          ],
      metadata: {
        user_id: auth.id,
        plan: "pro",
      },
      subscription_data: {
        metadata: {
          user_id: auth.id,
          plan: "pro",
        },
      },
      success_url: `${appUrl}/dashboard?upgraded=true`,
      cancel_url: `${appUrl}/dashboard?upgrade=canceled`,
    });

    if (!session.url) {
      return NextResponse.json(
        { error: "Stripe did not return a checkout URL." },
        { status: 500 }
      );
    }

    return NextResponse.json({ url: session.url, sessionId: session.id });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to create Stripe checkout session.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
