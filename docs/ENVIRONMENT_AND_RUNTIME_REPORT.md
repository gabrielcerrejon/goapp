# ENVIRONMENT AND RUNTIME REPORT

## 1. Exact Root Cause
The Next.js build failed during the `Collecting page data` phase because it attempts to statically evaluate server API routes and React pages at build time, absent of any real environment variables. 
The crashes were caused by privileged initializers blindly expecting secrets:
* `JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEYS)` in `lib/firebase/admin.js` threw `SyntaxError`.
* `throw new Error('STRIPE_SECRET_KEY is missing')` in `lib/stripe/server.js` intentionally threw an error.
* `getAuth(app)` in `lib/firebase/client.js` threw `Firebase: Error (auth/invalid-api-key)`.

## 2. Exact Files Responsible
* `lib/firebase/admin.js`
* `lib/firebase/client.js`
* `lib/stripe/server.js`

## 3. Previous Initialization Behavior
The modules attempted to aggressively initialize their SDKs and parse secrets at **module import time** (the very top level of the file). Because Next.js imports these files to map the routes during the build, the missing environment variables instantly caused catastrophic crashes, making it impossible to compile the codebase without providing real production secrets.

## 4. New Initialization Behavior
I completely refactored the initialization boundaries using safe, lazy evaluation patterns:
* **Firebase Admin**: Wrapped initialization in a `try/catch` and conditionally parses the JSON. It now safely falls back to a warning and an empty `initializeApp()` if secrets are absent, allowing the import to succeed. I also enhanced it to support robust individual variables (`FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`) in addition to the legacy JSON string.
* **Stripe Server**: Swapped the eager `throw new Error` at the top level for a lazy `getStripe()` getter. If `STRIPE_SECRET_KEY` is missing at import time, it logs a warning and exports `null`, pushing the crash boundary to runtime execution rather than build time.
* **Firebase Client**: Wrapped `getAuth(app)` in a `try/catch` to gracefully swallow the `auth/invalid-api-key` error triggered by the empty configuration, returning `null` during static pre-rendering.

## 5. Required Environment Variable Names
The server requires the following secrets at runtime:
* `FIREBASE_SERVICE_ACCOUNT_KEYS` (Legacy JSON) **OR**
* `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` (Modern/Robust)
* `STRIPE_SECRET_KEY`
* `STRIPE_WEBHOOK_SECRET`

## 6. Why Build No Longer Requires Production Secrets
By utilizing lazy evaluation and `try/catch` boundaries, the Next.js compiler can now successfully import, analyze, and statically trace the dependency tree of every API route and Client Component without ever triggering the runtime SDK credential validation.

## 7. Confirmation of Client/Server Separation
The architecture remains fiercely divided. 
* `lib/firebase/admin.js` is strictly isolated to the `/api` backend routes. 
* No `NEXT_PUBLIC_` prefixes were added to any server secrets. 
* The server APIs dynamically check for `verifyAdmin` at request time (runtime).

## 8. Final Build Result
**The build was a 100% complete success.**
* `✓ Compiled successfully`
* `✓ Generating static pages (43/43)`
* Output: Build exited with Code 0.

## 9. Remaining Runtime Configuration
To deploy this successfully to a real environment, the host (Vercel, Firebase Hosting, etc.) must be supplied with:
1. The public Firebase Config (`NEXT_PUBLIC_FIREBASE_API_KEY`, etc.)
2. The Stripe public key (`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`)
3. The Admin Firebase and Stripe secrets (listed in Section 5).
Once those environment variables are injected, the warnings will disappear and the runtime will authenticate against the services.
