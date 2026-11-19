// lib/firebase/admin.js
import * as admin from "firebase-admin";

// Global cache to prevent multiple initializations in hot reloading environments
if (!admin.apps.length) {
  try {
    const serviceAccountKey = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
    if (serviceAccountKey) {
      const parsedKey = typeof serviceAccountKey === "string" 
        ? JSON.parse(serviceAccountKey) 
        : serviceAccountKey;

      admin.initializeApp({
        credential: admin.credential.cert(parsedKey),
        projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || parsedKey.project_id
      });
    } else {
      // In development or when credentials are not supplied, fallback to default application credentials
      admin.initializeApp({
        projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "antigravity-studio"
      });
    }
  } catch (error) {
    console.warn("[Firebase Admin] Initialization warning (running in mock/fallback mode):", error.message);
  }
}

const adminDb = admin.apps.length ? admin.firestore() : null;
const adminAuth = admin.apps.length ? admin.auth() : null;

export { admin, adminDb, adminAuth };
