import { NextRequest, NextResponse } from "next/server";
import { stripe } from "@/lib/stripe";
import { db } from "@/lib/firebase";
import { doc, updateDoc, collection, query, where, getDocs, limit } from "firebase/firestore";
import Stripe from "stripe";

export async function POST(request: NextRequest) {
    if (!stripe) {
        return NextResponse.json({ error: "Stripe not configured on server" }, { status: 500 });
    }

    const payload = await request.text();
    const sig = request.headers.get("stripe-signature");
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

    if (!sig || !webhookSecret) {
        return NextResponse.json({ error: "Missing webhook secret or signature" }, { status: 400 });
    }

    let event: Stripe.Event;

    try {
        event = stripe.webhooks.constructEvent(payload, sig, webhookSecret);
    } catch (err) {
        console.error("Webhook signature verification failed:", err);
        return NextResponse.json(
            { error: `Webhook Error: ${err instanceof Error ? err.message : String(err)}` },
            { status: 400 }
        );
    }

    try {
        console.log(`[Stripe Webhook] Processing event type: ${event.type}`);

        switch (event.type) {
            case "checkout.session.completed": {
                const session = event.data.object as Stripe.Checkout.Session;
                const uid = session.metadata?.uid;
                const customerId = session.customer as string;
                const subscriptionId = session.subscription as string;

                if (uid) {
                    const userRef = doc(db!, "users", uid);
                    await updateDoc(userRef, {
                        role: "pro",
                        stripeCustomerId: customerId,
                        stripeSubscriptionId: subscriptionId,
                    });
                    console.log(`[Stripe Webhook] Upgraded user ${uid} to PRO via checkout`);
                }
                break;
            }

            case "customer.subscription.updated": {
                const subscription = event.data.object as Stripe.Subscription;
                const customerId = subscription.customer as string;
                const status = subscription.status;

                // Find user by customerId
                const usersRef = collection(db!, "users");
                const q = query(usersRef, where("stripeCustomerId", "==", customerId), limit(1));
                const snap = await getDocs(q);

                if (!snap.empty) {
                    const userDoc = snap.docs[0];
                    const role = status === "active" ? "pro" : "free";
                    await updateDoc(userDoc.ref, {
                        role,
                        stripeSubscriptionId: subscription.id,
                    });
                    console.log(`[Stripe Webhook] Updated subscription for customer ${customerId}: role=${role}`);
                }
                break;
            }

            case "customer.subscription.deleted": {
                const subscription = event.data.object as Stripe.Subscription;
                const customerId = subscription.customer as string;

                // Find user by customerId
                const usersRef = collection(db!, "users");
                const q = query(usersRef, where("stripeCustomerId", "==", customerId), limit(1));
                const snap = await getDocs(q);

                if (!snap.empty) {
                    const userDoc = snap.docs[0];
                    await updateDoc(userDoc.ref, {
                        role: "free",
                        stripeSubscriptionId: null,
                    });
                    console.log(`[Stripe Webhook] Cancelled subscription for customer ${customerId}: role=free`);
                }
                break;
            }

            default:
                console.log(`[Stripe Webhook] Unhandled event type: ${event.type}`);
        }

        return NextResponse.json({ received: true });
    } catch (error) {
        console.error("Webhook processing error:", error);
        return NextResponse.json(
            { error: error instanceof Error ? error.message : "Webhook event handler failed" },
            { status: 500 }
        );
    }
}
export const dynamic = "force-dynamic";
