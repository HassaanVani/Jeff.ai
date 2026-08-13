import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { getAdminDb } from "@/lib/firebase-admin";
import Stripe from "stripe";
import { CREDIT_PACKS, parseCreditPackId } from "@/lib/billing";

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
    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      const session = event.data.object;
      const uid = session.metadata?.uid || session.client_reference_id;
      const checkoutIsFunded = session.payment_status === "paid" ||
        session.payment_status === "no_payment_required";
      const packId = parseCreditPackId(session.metadata?.packId);
      if (uid && checkoutIsFunded && packId && typeof session.customer === "string") {
        // Both the immediate and asynchronous success events may describe the
        // same checkout. Key fulfillment by session so credits are granted once.
        const fulfillmentRef = db.collection("stripeFulfillments").doc(session.id);
        const userRef = db.collection("users").doc(uid);
        await db.runTransaction(async (transaction) => {
          const [fulfillmentSnapshot, userSnapshot] = await Promise.all([
            transaction.get(fulfillmentRef),
            transaction.get(userRef),
          ]);
          if (fulfillmentSnapshot.exists) return;
          const userData = userSnapshot.data();
          const currentCredits = userData?.generationCredits;
          const generationCredits = typeof currentCredits === "number" && Number.isFinite(currentCredits)
            ? Math.max(0, Math.floor(currentCredits))
            : 0;
          const currentPurchased = userData?.creditsPurchased;
          const creditsPurchased = typeof currentPurchased === "number" && Number.isFinite(currentPurchased)
            ? Math.max(0, Math.floor(currentPurchased))
            : 0;
          const pack = CREDIT_PACKS[packId];
          transaction.set(userRef, {
            role: userData?.role === "pro" ? "pro" : "member",
            stripeCustomerId: session.customer,
            generationCredits: generationCredits + pack.credits,
            creditsPurchased: creditsPurchased + pack.credits,
            lastCreditPurchaseAt: new Date().toISOString(),
          }, { merge: true });
          transaction.set(fulfillmentRef, {
            stripeEventId: event.id,
            type: event.type,
            uid,
            packId,
            credits: pack.credits,
            checkoutSessionId: session.id,
            processedAt: new Date().toISOString(),
          });
        });
      } else if (
        uid
        && checkoutIsFunded
        && !packId
        && session.mode === "subscription"
        && typeof session.customer === "string"
      ) {
        // Preserve subscription checkouts created before the credit-pack migration.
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
