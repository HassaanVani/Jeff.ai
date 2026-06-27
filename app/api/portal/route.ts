import { NextRequest, NextResponse } from "next/server";
import { stripe, isStripeConfigured } from "@/lib/stripe";
import { verifyAuthToken } from "@/lib/auth-verify";
import { db } from "@/lib/firebase";
import { doc, getDoc } from "firebase/firestore";

export async function POST(request: NextRequest) {
    try {
        const uid = await verifyAuthToken(request);
        if (!uid) {
            return NextResponse.json(
                { error: "Unauthorized: Invalid or missing authorization token" },
                { status: 401 }
            );
        }

        // Fallback Mock Portal flow if Stripe is not configured
        if (!isStripeConfigured || !stripe) {
            console.log(`[Stripe Mock] Simulating customer portal redirection for user ${uid}`);
            return NextResponse.json({
                url: `${request.nextUrl.origin}/?mock_portal=success`,
            });
        }

        const userRef = doc(db!, "users", uid);
        const userSnap = await getDoc(userRef);
        let stripeCustomerId = "";

        if (userSnap.exists()) {
            stripeCustomerId = userSnap.data().stripeCustomerId || "";
        }

        if (!stripeCustomerId) {
            return NextResponse.json(
                { error: "Billing Customer Profile not found. Please subscribe first." },
                { status: 400 }
            );
        }

        const session = await stripe.billingPortal.sessions.create({
            customer: stripeCustomerId,
            return_url: `${request.nextUrl.origin}/`,
        });

        return NextResponse.json({ url: session.url });
    } catch (error) {
        console.error("Portal API error:", error);
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Billing portal access failed" },
            { status: 500 }
        );
    }
}
