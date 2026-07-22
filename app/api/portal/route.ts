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

    const userSnapshot = await getAdminDb().collection("users").doc(authUser.uid).get();
    const stripeCustomerId = userSnapshot.data()?.stripeCustomerId;
    if (typeof stripeCustomerId !== "string" || !stripeCustomerId) {
      return NextResponse.json({ error: "Billing profile not found" }, { status: 400 });
    }

    const session = await stripe.billingPortal.sessions.create({
      customer: stripeCustomerId,
      return_url: `${getAppBaseUrl(request)}/`,
    });
    return NextResponse.json({ url: session.url });
  } catch (error) {
    console.error("Portal API error:", error);
    return NextResponse.json({ error: "Billing portal could not be opened" }, { status: 500 });
  }
}
