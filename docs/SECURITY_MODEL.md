# Vaxur Ecommerce Core - Security Model

This document defines the complete security model for Vaxur Ecommerce Core.

## 1. Threat Model

Identify the threats this system must protect against:
- Privilege escalation (user → admin)
- Price manipulation at checkout
- Unauthorized data access (reading other users' data)
- Unauthorized data modification (modifying other users' orders/cart)
- Forged webhook events
- Duplicate order processing
- Stock manipulation
- XSS via product descriptions
- Exposed secrets/credentials
- CSRF attacks

## 2. Environment Variables & Secrets

### Public (Safe for client bundle, NEXT_PUBLIC_ prefix)
```env
NEXT_PUBLIC_FIREBASE_API_KEY
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN
NEXT_PUBLIC_FIREBASE_PROJECT_ID
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID
NEXT_PUBLIC_FIREBASE_APP_ID
```

### Server-Only (NEVER NEXT_PUBLIC_, NEVER in client code)
```env
FIREBASE_SERVICE_ACCOUNT_KEYS    # Firebase Admin SDK credential
STRIPE_SECRET_KEY                 # Stripe API secret
STRIPE_WEBHOOK_SECRET             # Stripe webhook signing secret
```

### .env.example format
```env
# ==========================================
# PUBLIC VARIABLES (Safe for client)
# ==========================================
# Firebase Client Configuration
NEXT_PUBLIC_FIREBASE_API_KEY="AIzaSy... (your api key)"
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN="your-project.firebaseapp.com"
NEXT_PUBLIC_FIREBASE_PROJECT_ID="your-project-id"
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET="your-project.appspot.com"
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID="1234567890"
NEXT_PUBLIC_FIREBASE_APP_ID="1:1234567890:web:abcdef..."

# ==========================================
# SERVER-ONLY SECRETS (NEVER expose to client)
# ==========================================
# Firebase Admin SDK Credentials (JSON string)
FIREBASE_SERVICE_ACCOUNT_KEYS="{\"type\":\"service_account\",\"project_id\":\"...\"}"

# Stripe API Keys
STRIPE_SECRET_KEY="sk_test_..."
STRIPE_WEBHOOK_SECRET="whsec_..."
```

## 3. Critical Fix: Admin SDK Key Exposure

The existing codebase uses `NEXT_PUBLIC_FIREBASE_SERVICE_ACCOUNT_KEYS`.
- This MUST be renamed to `FIREBASE_SERVICE_ACCOUNT_KEYS` (no NEXT_PUBLIC_ prefix)
- The file `lib/firebase_admin.js` must ONLY be imported in server-side code (API routes, server actions, server components)
- If real credentials were ever committed or deployed with the NEXT_PUBLIC_ prefix, they MUST be rotated before production

## 4. Authentication Architecture

### Firebase Authentication
- Provider: email/password + Google OAuth (extensible)
- Session: Firebase ID tokens (JWT)
- Tokens verified server-side via `admin.auth().verifyIdToken(token)`

### Authorization: Custom Claims
```
Admin Role Flow:
1. Existing admin calls POST /api/admin/set-admin with target UID
2. API route verifies caller's ID token
3. API route checks caller has admin: true claim
4. API route calls admin.auth().setCustomUserClaims(targetUid, { admin: true })
5. Target user's next token refresh includes admin: true

Initial Admin Setup:
- CLI script: scripts/set-initial-admin.js
- Requires FIREBASE_SERVICE_ACCOUNT_KEYS
- Sets admin: true on specified UID
- Should only be run once during initial setup
```

### Token Verification Pattern (for all API routes)
```javascript
// Pseudocode for every protected API route
async function verifyAuth(request) {
  const token = request.headers.get('Authorization')?.split('Bearer ')[1];
  if (!token) return { error: 'No token', status: 401 };
  
  try {
    const decoded = await admin.auth().verifyIdToken(token);
    return { uid: decoded.uid, admin: decoded.admin === true };
  } catch {
    return { error: 'Invalid token', status: 401 };
  }
}

// Admin-only routes additionally check:
if (!decoded.admin) return { error: 'Forbidden', status: 403 };
```

## 5. Firestore Security Rules

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    
    // Helper functions
    function isAuthenticated() {
      return request.auth != null;
    }
    function isAdmin() {
      return request.auth != null && request.auth.token.admin == true;
    }
    function isOwner(uid) {
      return request.auth != null && request.auth.uid == uid;
    }
    
    // Products: public read, admin write
    match /products/{productId} {
      allow read: if resource.data.active == true || isAdmin();
      allow write: if isAdmin();
      
      match /variants/{variantId} {
        allow read: if true;  // Public can read variants of active products
        allow write: if isAdmin();
      }
      
      match /reviews/{reviewId} {
        allow read: if true;
        allow create: if isAuthenticated() && request.resource.data.uid == request.auth.uid;
        allow delete: if isAuthenticated() && (resource.data.uid == request.auth.uid || isAdmin());
        allow update: if false;  // Reviews cannot be edited
      }
    }
    
    // Categories: public read active, admin write
    match /categories/{categoryId} {
      allow read: if resource.data.active == true || isAdmin();
      allow write: if isAdmin();
    }
    
    // Users: owner read/write own doc, admin read all
    match /users/{uid} {
      allow read: if isOwner(uid) || isAdmin();
      allow create: if isOwner(uid);
      allow update: if isOwner(uid);
      allow delete: if false;
      
      // User's addresses
      match /addresses/{addressId} {
        allow read, write: if isOwner(uid);
      }
      
      // User's cart
      match /cart/items/{itemId} {
        allow read, write: if isOwner(uid);
      }
      
      // User's wishlist
      match /wishlist/{productId} {
        allow read, write: if isOwner(uid);
      }
    }
    
    // Orders: owner reads own, admin reads all, server writes
    match /orders/{orderId} {
      allow read: if isAuthenticated() && (resource.data.uid == request.auth.uid || isAdmin());
      allow create: if false;  // Only server creates orders
      allow update: if isAdmin();  // Admin can update status
      allow delete: if false;
    }
    
    // Promotions: public read active, admin write
    match /promotions/{promotionId} {
      allow read: if resource.data.active == true || isAdmin();
      allow write: if isAdmin();
    }
    
    // Homepage sections: public read active, admin write
    match /homepageSections/{sectionId} {
      allow read: if resource.data.active == true || isAdmin();
      allow write: if isAdmin();
    }
    
    // Store config: public read, admin write
    match /config/{docId} {
      allow read: if true;
      allow write: if isAdmin();
    }
    
    // Deny everything else by default
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```

## 6. Firebase Storage Security Rules

```javascript
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    // Product images: public read, admin write
    match /products/{allPaths=**} {
      allow read: if true;
      allow write: if request.auth != null && request.auth.token.admin == true;
    }
    
    // Category images
    match /categories/{allPaths=**} {
      allow read: if true;
      allow write: if request.auth != null && request.auth.token.admin == true;
    }
    
    // CMS/promotion images
    match /cms/{allPaths=**} {
      allow read: if true;
      allow write: if request.auth != null && request.auth.token.admin == true;
    }
    
    // User avatars: user can write own, public read
    match /users/{uid}/{allPaths=**} {
      allow read: if true;
      allow write: if request.auth != null && request.auth.uid == uid;
    }
    
    // Deny everything else
    match /{allPaths=**} {
      allow read, write: if false;
    }
  }
}
```

## 7. Stripe Security

### Checkout Security
- Prices are NEVER sent from the client
- Server reads stripePriceId from Firestore variant
- Server creates Checkout Session with real Stripe Price IDs
- Client only receives the session URL

### Webhook Security
- Verify Stripe signature: `stripe.webhooks.constructEvent(body, sig, webhookSecret)`
- Reject unsigned or invalid webhooks
- Check idempotency: store processed event IDs, skip duplicates
- Use raw body (not parsed JSON) for signature verification

### Payment Verification
- NEVER trust a redirect to /checkout-success as proof of payment
- Order marked as paid ONLY via webhook confirmation
- Success page reads order status (already updated by webhook)

## 8. XSS Prevention

- Product descriptions use rich text (HTML from React Quill)
- Sanitize HTML before rendering (use DOMPurify or similar)
- Never use dangerouslySetInnerHTML without sanitization
- Admin-created content is lower risk but should still be sanitized

## 9. Data Access Matrix

| Data | Anonymous | User (own) | User (other) | Admin | Server |
|---|---|---|---|---|---|
| Product catalog (active) | Read | Read | Read | Read/Write | Read/Write |
| Product catalog (inactive) | ❌ | ❌ | ❌ | Read/Write | Read/Write |
| Variants | Read | Read | Read | Read/Write | Read/Write |
| Categories (active) | Read | Read | Read | Read/Write | Read/Write |
| User profile | ❌ | Read/Write | ❌ | Read | Read/Write |
| User addresses | ❌ | Read/Write | ❌ | ❌ | Read |
| User cart | ❌ | Read/Write | ❌ | ❌ | Read/Write |
| User wishlist | ❌ | Read/Write | ❌ | ❌ | Read |
| Orders (own) | ❌ | Read | ❌ | Read/Write | Read/Write |
| Orders (all) | ❌ | ❌ | ❌ | Read/Write | Read/Write |
| Promotions (active) | Read | Read | Read | Read/Write | Read/Write |
| Homepage sections (active) | Read | Read | Read | Read/Write | Read/Write |
| Store config | Read | Read | Read | Read/Write | Read/Write |
| Stock levels | Read (derived) | Read (derived) | Read (derived) | Read/Write | Read/Write |
| Stripe PaymentMethods | ❌ | Own only (via Stripe) | ❌ | ❌ | Read |
| Admin claims | ❌ | ❌ | ❌ | Manage | Manage |

## 10. Credentials Rotation Checklist

If any of these were exposed:
- [ ] Firebase service account key → Generate new key in Firebase Console → update server env
- [ ] Stripe secret key → Roll key in Stripe Dashboard → update server env
- [ ] Stripe webhook secret → Create new webhook endpoint → update server env
- [ ] Demo admin password (admin@gmail.com / iloveyou) → Delete this account → create new admin via CLI script
