import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { getAdminDb } from "@/lib/firebase-admin";
import Stripe from "stripe";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const signature = request.headers.get("stripe-signature");
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !signature || !webhookSecret) {
    return NextResponse.json({ error: "Webhook is not configured" }, { status: 503 });
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(await request.text(), signature, webhookSecret);
  } catch (error) {
    console.error("Stripe webhook signature verification failed:", error);
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 400 });
  }

  try {
    const db = getAdminDb();
    if (event.type === "checkout.session.completed") {
      const session = event.data.object;
      const uid = session.metadata?.uid || session.client_reference_id;
      const subscriptionIsFunded = session.payment_status === "paid" ||
        session.payment_status === "no_payment_required";
      if (uid && subscriptionIsFunded && typeof session.customer === "string") {
        await db.collection("users").doc(uid).set({
          role: "pro",
          stripeCustomerId: session.customer,
          stripeSubscriptionId: typeof session.subscription === "string" ? session.subscription : null,
        }, { merge: true });
      }
    }

    if (event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted") {
      const subscription = event.data.object;
      const customerId = typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id;
      const snapshot = await db.collection("users")
        .where("stripeCustomerId", "==", customerId)
        .limit(1)
        .get();
      const userDocument = snapshot.docs[0];
      if (userDocument) {
        const isActive = event.type !== "customer.subscription.deleted" &&
          ["active", "trialing"].includes(subscription.status);
        await userDocument.ref.set({
          role: isActive ? "pro" : "free",
          stripeSubscriptionId: isActive ? subscription.id : null,
        }, { merge: true });
      }
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Stripe webhook processing failed:", error);
    // Stripe will retry non-2xx webhook deliveries.
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
