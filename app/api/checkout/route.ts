import { NextRequest, NextResponse } from "next/server";
import { CREDIT_PACKS, parseCreditPackId } from "@/lib/billing";
import { stripe, isStripeConfigured, getStripePriceId } from "@/lib/stripe";
import { verifyAuthToken } from "@/lib/auth-verify";
import { getAdminDb } from "@/lib/firebase-admin";
import { getAppBaseUrl } from "@/lib/app-url";
import { readJsonObject, RequestValidationError } from "@/lib/request-validation";

export async function POST(request: NextRequest) {
  try {
    const authUser = await verifyAuthToken(request);
    if (!authUser || authUser.isLocalDevelopment) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!isStripeConfigured || !stripe) {
      return NextResponse.json({ error: "Billing is not configured" }, { status: 503 });
    }
    const body = await readJsonObject(request);
    const packId = parseCreditPackId(body.pack);
    if (!packId) {
      return NextResponse.json({ error: "Choose a valid credit pack" }, { status: 400 });
    }
    const pack = CREDIT_PACKS[packId];
    const priceId = getStripePriceId(packId);
    if (!priceId) {
      return NextResponse.json({ error: "This credit pack is not configured" }, { status: 503 });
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
        freeGenerationsUsed: userData?.freeGenerationsUsed ?? Math.min(userData?.generationsCount || 0, 2),
        generationCredits: userData?.generationCredits || 0,
        stripeCustomerId,
      }, { merge: true });
    }

    const baseUrl = getAppBaseUrl(request);
    const session = await stripe.checkout.sessions.create({
      customer: stripeCustomerId,
      line_items: [{ price: priceId, quantity: 1 }],
      mode: "payment",
      success_url: `${baseUrl}/?checkout_status=success&pack=${packId}`,
      cancel_url: `${baseUrl}/`,
      client_reference_id: authUser.uid,
      metadata: { uid: authUser.uid, packId, credits: String(pack.credits) },
      payment_intent_data: { metadata: { uid: authUser.uid, packId, credits: String(pack.credits) } },
      allow_promotion_codes: true,
    });

    return NextResponse.json({ url: session.url });
  } catch (error) {
    if (error instanceof RequestValidationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Checkout API error:", error);
    return NextResponse.json({ error: "Checkout could not be started" }, { status: 500 });
  }
}
