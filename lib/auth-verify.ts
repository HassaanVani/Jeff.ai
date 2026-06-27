import { NextRequest } from "next/server";

/**
 * Verifies a Firebase Auth ID Token sent in the Authorization header.
 * Uses the stateless Google Identity Toolkit REST API to validate the token.
 * Falls back to 'local-dev-user' if Firebase is not configured.
 *
 * @returns The user's UID if valid, or null.
 */
export async function verifyAuthToken(request: NextRequest): Promise<string | null> {
    const isFirebaseConfigured = !!(
        process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
        process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
    );
    
    if (!isFirebaseConfigured) {
        return "local-dev-user";
    }

    const authHeader = request.headers.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return null;
    }

    const token = authHeader.split("Bearer ")[1];
    if (!token) {
        return null;
    }

    try {
        const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
        const res = await fetch(
            `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${apiKey}`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ idToken: token }),
            }
        );

        if (!res.ok) {
            console.error("Token lookup failed with status:", res.status);
            return null;
        }

        const data = await res.json();
        const user = data?.users?.[0];
        if (user && user.localId) {
            return user.localId; // Returns Firebase Auth UID
        }
        return null;
    } catch (err) {
        console.error("Error verifying token:", err);
        return null;
    }
}
