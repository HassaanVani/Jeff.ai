import { NextRequest, NextResponse } from "next/server";
import { stripe, isStripeConfigured } from "@/lib/stripe";
import { verifyAuthToken } from "@/lib/auth-verify";
import { getAdminDb } from "@/lib/firebase-admin";
import { getAppBaseUrl } from "@/lib/app-url";

export async function POST(request: NextRequest) {
  try {
    const authUser = await verifyAuthToken(request);
    if (!authUser || authUser.isLocalDevelopment) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!isStripeConfigured || !stripe) {
      return NextResponse.json({ error: "Billing is not configured" }, { status: 503 });
    }

    const userRef = getAdminDb().collection("users").doc(authUser.uid);
    const userSnapshot = await userRef.get();
    const userData = userSnapshot.data();
    let stripeCustomerId = typeof userData?.stripeCustomerId === "string"
      ? userData.stripeCustomerId
      : "";

    if (!stripeCustomerId) {
      const customer = await stripe.customers.create({
        email: authUser.email,
        metadata: { uid: authUser.uid },
      });
      stripeCustomerId = customer.id;
      await userRef.set({
        uid: authUser.uid,
        email: authUser.email || userData?.email || "",
        role: userData?.role || "free",
        generationsCount: userData?.generationsCount || 0,
        stripeCustomerId,
      }, { merge: true });
    }

    const baseUrl = getAppBaseUrl(request);
    const session = await stripe.checkout.sessions.create({
      customer: stripeCustomerId,
      line_items: [{ price: process.env.STRIPE_PRICE_ID!, quantity: 1 }],
      mode: "subscription",
      success_url: `${baseUrl}/?checkout_status=success`,
      cancel_url: `${baseUrl}/`,
      client_reference_id: authUser.uid,
      metadata: { uid: authUser.uid },
      subscription_data: { metadata: { uid: authUser.uid } },
    });

    return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error("Checkout API error:", error);
    return NextResponse.json({ error: "Checkout could not be started" }, { status: 500 });
  }
}
