import { NextRequest, NextResponse } from "next/server";
import { stripe, isStripeConfigured } from "@/lib/stripe";
import { verifyAuthToken } from "@/lib/auth-verify";
import { db } from "@/lib/firebase";
import { doc, getDoc, setDoc, updateDoc } from "firebase/firestore";

export async function POST(request: NextRequest) {
    try {
        const uid = await verifyAuthToken(request);
        if (!uid) {
            return NextResponse.json(
                { error: "Unauthorized: Invalid or missing authorization token" },
                { status: 401 }
            );
        }

        const body = await request.json();
        const { email } = body as { email: string };

        // Fallback Mock Checkout flow if Stripe is not configured
        if (!isStripeConfigured || !stripe) {
            console.log(`[Stripe Mock] Simulating checkout creation for user ${uid}`);
            return NextResponse.json({
                url: `${request.nextUrl.origin}/?mock_checkout=success`,
            });
        }

        const userRef = doc(db!, "users", uid);
        const userSnap = await getDoc(userRef);
        let stripeCustomerId = "";

        if (userSnap.exists()) {
            const data = userSnap.data();
            stripeCustomerId = data.stripeCustomerId || "";
        }

        if (!stripeCustomerId) {
            const customer = await stripe.customers.create({
                email: email || undefined,
                metadata: { uid },
            });
            stripeCustomerId = customer.id;

            if (userSnap.exists()) {
                await updateDoc(userRef, { stripeCustomerId });
            } else {
                await setDoc(userRef, {
                    uid,
                    email: email || "",
                    role: "free",
                    generationsCount: 0,
                    stripeCustomerId,
                });
            }
        }

        const priceId = process.env.STRIPE_PRICE_ID;
        if (!priceId) {
            return NextResponse.json(
                { error: "Stripe Price ID not configured on server" },
                { status: 500 }
            );
        }

        const session = await stripe.checkout.sessions.create({
            customer: stripeCustomerId,
            line_items: [
                {
                    price: priceId,
                    quantity: 1,
                },
            ],
            mode: "subscription",
            success_url: `${request.nextUrl.origin}/?checkout_status=success`,
            cancel_url: `${request.nextUrl.origin}/`,
            metadata: { uid },
        });

        return NextResponse.json({ url: session.url });
    } catch (error) {
        console.error("Checkout API error:", error);
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Checkout initialization failed" },
            { status: 500 }
        );
    }
}
