# Vaxur Ecommerce Core: Target Architecture

## 1. Overview
Vaxur Ecommerce Core is a production-ready ecommerce skeleton. It is not a store and is not branded. It works with 0 data out of the box and is designed to receive visual designs from Google Stitch without requiring rebuilding of the underlying business logic.

## 2. Responsibility Matrix

### 2.1 Firebase Authentication
- Identity provider (email/password, Google OAuth, extensible)
- UID = primary user identity
- Custom claims for admin role (`admin: true`)
- ID token verification on server
- Session management

### 2.2 Cloud Firestore
- Primary application database
- Collections: `products`, `categories`, `users`, `orders`, `promotions`, `homepageSections`, `storeConfig`
- Subcollections: `products/{id}/variants`, `users/{uid}/addresses`, `users/{uid}/cart/items`, `users/{uid}/wishlist`
- Security Rules enforce access control
- NOT the authority for prices at checkout (Stripe is)
- NOT the authority for payment status (Stripe webhooks are)

### 2.3 Firebase Storage
- Product images
- Category images
- CMS/banner/promotion assets
- Admin-only upload paths
- Public read for published assets
- Rules: only admins can write to admin paths, users can write to their own avatar path

### 2.4 Firebase Admin SDK / Backend
- Server-only (NEVER exposed to client)
- Custom claims management (set admin role)
- ID token verification
- Privileged Firestore operations (order confirmation, stock updates)
- Called via Next.js API routes / server actions
- Environment variable: `FIREBASE_SERVICE_ACCOUNT_KEYS` (NOT `NEXT_PUBLIC_`)

### 2.5 Stripe
- Financial authority
- Stripe Product ↔ Firestore product (via `stripeProductId`)
- Stripe Price ↔ Firestore variant (via `stripePriceId`)
- Stripe Customer ↔ Firebase user (via `stripeCustomerId`)
- Checkout Session created server-side using real `stripePriceId`
- PaymentIntent tracked on orders
- PaymentMethod: queried from Stripe API, never fully stored in Firestore
- Webhook: authoritative source for payment confirmation
- Secret key: `STRIPE_SECRET_KEY` (server-only)
- Webhook secret: `STRIPE_WEBHOOK_SECRET` (server-only)

### 2.6 UI Layer
- Presentation ONLY
- Reads data from services/hooks
- Never contains business logic directly
- Never queries Firebase directly in visual components
- Never calls Stripe directly
- Can be entirely replaced by Stitch designs
- Communicates via props, hooks, and service calls

## 3. Client / Server Separation

| Operation | Layer | Rationale |
|---|---|---|
| Read public catalog | Client (SSR/RSC) | Public data, cacheable |
| Read user profile | Client | User's own data |
| Update user profile | Client → Firestore | User's own document, Security Rules protect |
| Add to cart | Client → Firestore | User's own subcollection |
| Update cart quantity | Client → Firestore | User's own data |
| Remove from cart | Client → Firestore | User's own data |
| Add to wishlist | Client → Firestore | User's own subcollection |
| Manage addresses | Client → Firestore | User's own subcollection |
| Initiate checkout | Client → API Route → Stripe | Server validates cart, gets real prices, creates session |
| Process payment | Stripe → Webhook → API Route | Server verifies signature, updates Firestore |
| Create product | Client → API Route → Firestore + Stripe | Server verifies admin claim, syncs Stripe |
| Update product | Client → API Route → Firestore + Stripe | Server verifies admin claim |
| Delete/deactivate product | Client → API Route → Firestore | Server verifies admin claim |
| Manage variants | Client → API Route → Firestore + Stripe | Server verifies admin claim, syncs Price |
| Update stock | Client → API Route → Firestore | Server verifies admin claim |
| Manage categories | Client → API Route → Firestore | Server verifies admin claim |
| Manage promotions/CMS | Client → API Route → Firestore | Server verifies admin claim |
| Update order status | Client → API Route → Firestore | Server verifies admin claim |
| Set admin role | Client → API Route → Firebase Admin | Server verifies existing admin claim |
| Upload images | Client → API Route → Storage | Server verifies admin claim |

## 4. Roles Model

### Roles
- **ANONYMOUS**: Can browse public catalog, search
- **USER**: Authenticated. Can manage own profile, cart, wishlist, addresses, orders. Cannot admin.
- **ADMIN**: Custom claim `admin: true`. Can manage products, categories, orders, users, CMS, inventory, promotions.

### Implementation

```mermaid
flowchart TD
    A[Firebase Authentication] --> B[UID + ID Token]
    B --> C["Custom Claims: { admin: true }"]
    C --> D[Verified by:]
    D --> E[API Routes admin.auth.verifyIdToken]
    D --> F[Security Rules request.auth.token.admin == true]
    D --> G[Client reads claims for UI only, NOT security]
```

### Admin Setup
Initial admin is set via a secure CLI script or a one-time server action that checks if NO admins exist yet, then promotes the first user. Subsequent admins are promoted by existing admins via the admin panel → API route.

## 5. Products Model

```
products/{productId}
  ├── name: string
  ├── slug: string
  ├── description: string (rich text HTML)
  ├── brand: string
  ├── categoryId: string
  ├── images: string[] (Storage URLs)
  ├── active: boolean
  ├── featured: boolean
  ├── stripeProductId: string
  ├── metadata: map (extensible)
  ├── createdAt: timestamp
  └── updatedAt: timestamp
```
> [!NOTE] 
> NO fixed size fields (XS, S, M, L). NO category-specific fields. The product document holds shared information. Pricing and stock live on variants.

## 6. Variants Model

```
products/{productId}/variants/{variantId}
  ├── sku: string
  ├── options: map  // Generic key-value pairs
  │     e.g. { "talla": "M", "color": "negro" }
  │     e.g. { "formato": "100ml" }
  │     e.g. { "capacidad": "1L", "material": "acero" }
  ├── price: number  // Display price (NOT authoritative for checkout)
  ├── compareAtPrice: number  // Optional, for showing discounts
  ├── stock: number
  ├── active: boolean
  ├── stripePriceId: string  // AUTHORITATIVE price for Stripe checkout
  ├── createdAt: timestamp
  └── updatedAt: timestamp
```
> [!NOTE] 
> A product with NO variants = single "default" variant.
> A product can have 1 or many variants.
> The Core does NOT know what the options mean semantically.

## 7. Cart Model

```
users/{uid}/cart/items/{variantId}
  ├── productId: string
  ├── variantId: string
  └── quantity: number
```

- No prices stored in cart (derived from variant at display/checkout time)
- No availability booleans (derived from variant stock)
- No size-specific fields
- Subcollection allows atomic operations per item
- Cart is associated with authenticated user (syncs across devices)

## 8. Orders Model

```
orders/{orderId}
  ├── uid: string
  ├── status: string  // pending_payment, paid, processing, shipped, delivered, cancelled, refunded
  ├── items: array
  │     └── each item:
  │           ├── productId: string
  │           ├── variantId: string
  │           ├── productName: string  // Snapshot at purchase time
  │           ├── variantOptions: map  // Snapshot
  │           ├── sku: string  // Snapshot
  │           ├── unitPrice: number  // Snapshot
  │           ├── quantity: number
  │           ├── image: string  // Snapshot
  │           └── currency: string
  ├── subtotal: number
  ├── shipping: number
  ├── tax: number
  ├── total: number
  ├── currency: string
  ├── shippingAddressSnapshot: map
  │     ├── name, street, city, postalCode, province, country, phone
  ├── stripeCheckoutSessionId: string
  ├── stripePaymentIntentId: string
  ├── createdAt: timestamp
  ├── paidAt: timestamp
  └── updatedAt: timestamp
```
> [!IMPORTANT] 
> All product data is SNAPSHOTTED. If the product changes tomorrow, old orders remain intact.

## 9. Stock Model

- Stock is per VARIANT, not per product
- Stock is a number (not a boolean, not size-specific)
- Stock is decremented atomically (Firestore transactions) when payment is confirmed
- Stock is never trusted from the frontend
- Server validates stock before creating Checkout Session
- If stock reaches 0, variant is "out of stock" (derived state)
- Admin can view/modify stock via admin panel → API route
- Race conditions prevented by Firestore transactions with increment

## 10. Categories Model

```
categories/{categoryId}
  ├── name: string
  ├── slug: string
  ├── description: string
  ├── image: string (Storage URL)
  ├── active: boolean
  ├── order: number
  ├── createdAt: timestamp
  └── updatedAt: timestamp
```
> [!NOTE] 
> Products reference categories via `categoryId`. Categories are NOT hardcoded.

## 11. User Profile Model

```
users/{uid}
  ├── firstName: string
  ├── lastName: string
  ├── email: string
  ├── phone: string
  ├── country: string
  ├── preferences: map
  ├── stripeCustomerId: string
  ├── createdAt: timestamp
  └── updatedAt: timestamp
```

Subcollections:
```
users/{uid}/addresses/{addressId}
  ├── name: string
  ├── street: string
  ├── city: string
  ├── postalCode: string
  ├── province: string
  ├── country: string
  ├── phone: string
  └── isDefault: boolean

users/{uid}/cart/items/{variantId}
  (see Cart Model above)

users/{uid}/wishlist/{productId}
  └── createdAt: timestamp
```

## 12. CMS Model

```
homepageSections/{sectionId}
  ├── type: string  // hero, featuredProducts, categoryGrid, promotion, banner, video, text, newsletter
  ├── title: string
  ├── subtitle: string
  ├── active: boolean
  ├── order: number
  └── data: map  // type-specific payload

promotions/{promotionId}
  ├── title: string
  ├── subtitle: string
  ├── description: string
  ├── image: string
  ├── video: string
  ├── ctaText: string
  ├── ctaUrl: string
  ├── active: boolean
  ├── startAt: timestamp
  ├── endAt: timestamp
  └── order: number
```
> [!NOTE] 
> If collections are empty → show empty states. Never generate mock content.

## 13. Store Configuration

```
config/store (single document or local config file)
  ├── storeName: string
  ├── currency: string  // e.g. "eur", "usd"
  ├── locale: string  // e.g. "es-ES"
  ├── country: string
  ├── features: map
  │     ├── wishlist: boolean
  │     ├── reviews: boolean
  │     ├── addresses: boolean
  │     ├── promotions: boolean
  │     └── coupons: boolean
  └── catalogOptions: map
```
This is stored in `config/store.config.js` for build-time defaults and can be overridden in Firestore for runtime changes.

## 14. Stitch Integration Model

```mermaid
flowchart TD
    A[STITCH design tool] -->|exports| B[visual components / layouts / pages]
    B -->|imported into| C[components/ directory]
    C -->|connects to| D[services/ + hooks/]
    D -->|which use| E[Firebase + Stripe]
```

Stitch controls: layouts, typography, colors, spacing, grids, component styling, responsive behavior, page composition.
Stitch does NOT control: data models, auth, roles, Stripe, checkout, stock, orders, business logic.

### Component mapping table:

| Stitch Screen | Route | Service Layer |
|---|---|---|
| Home | `/` | `homepageSections`, `products`, `categories` |
| Product List | `/categories/[slug]` | `products`, `categories` |
| Product Detail | `/products/[slug]` | `products`, `variants`, `reviews` |
| Cart | `/account/cart` | `cart`, `products` |
| Checkout | `/checkout` | `checkout` (API), `addresses` |
| Login | `/login` | `auth` |
| Register | `/register` | `auth` |
| Account | `/account` | `users` |
| Orders | `/account/orders` | `orders` |
| Admin Dashboard | `/admin` | `orders`, `products`, `users` |

## 15. Target Folder Structure

```
vaxur-ecommerce-core/
├── app/
│   ├── (storefront)/
│   │   ├── layout.jsx
│   │   ├── page.jsx                    # Home
│   │   ├── categories/
│   │   │   └── [slug]/page.jsx
│   │   ├── products/
│   │   │   └── [slug]/page.jsx
│   │   └── search/page.jsx
│   ├── (auth)/
│   │   ├── layout.jsx
│   │   ├── login/page.jsx
│   │   ├── register/page.jsx
│   │   └── forgot-password/page.jsx
│   ├── (checkout)/
│   │   ├── layout.jsx
│   │   ├── checkout/page.jsx
│   │   ├── checkout-success/page.jsx
│   │   └── checkout-failed/page.jsx
│   ├── account/
│   │   ├── layout.jsx
│   │   ├── page.jsx
│   │   ├── profile/page.jsx
│   │   ├── orders/
│   │   │   ├── page.jsx
│   │   │   └── [orderId]/page.jsx
│   │   ├── addresses/page.jsx
│   │   ├── payment-methods/page.jsx
│   │   ├── cart/page.jsx
│   │   ├── wishlist/page.jsx
│   │   ├── settings/page.jsx
│   │   └── security/page.jsx
│   ├── admin/
│   │   ├── layout.jsx
│   │   ├── page.jsx
│   │   ├── products/
│   │   │   ├── page.jsx
│   │   │   ├── new/page.jsx
│   │   │   └── [productId]/page.jsx
│   │   ├── categories/page.jsx
│   │   ├── inventory/page.jsx
│   │   ├── orders/
│   │   │   ├── page.jsx
│   │   │   └── [orderId]/page.jsx
│   │   ├── users/page.jsx
│   │   ├── promotions/page.jsx
│   │   ├── homepage/page.jsx
│   │   └── settings/page.jsx
│   ├── api/
│   │   ├── admin/
│   │   │   ├── products/route.js
│   │   │   ├── categories/route.js
│   │   │   ├── variants/route.js
│   │   │   ├── inventory/route.js
│   │   │   ├── orders/route.js
│   │   │   ├── users/route.js
│   │   │   ├── promotions/route.js
│   │   │   ├── homepage/route.js
│   │   │   └── set-admin/route.js
│   │   ├── stripe/
│   │   │   ├── create-checkout/route.js
│   │   │   ├── webhooks/route.js
│   │   │   └── customer/route.js
│   │   └── auth/
│   │       └── verify/route.js
│   ├── layout.js
│   ├── globals.css
│   └── favicon.ico
├── components/
│   ├── ui/
│   │   ├── Button.jsx
│   │   ├── Input.jsx
│   │   ├── Card.jsx
│   │   ├── Badge.jsx
│   │   ├── Modal.jsx
│   │   ├── Table.jsx
│   │   ├── Select.jsx
│   │   ├── Textarea.jsx
│   │   └── Spinner.jsx
│   ├── storefront/
│   │   ├── Header.jsx
│   │   ├── Footer.jsx
│   │   ├── Navigation.jsx
│   │   ├── ProductCard.jsx
│   │   ├── ProductGrid.jsx
│   │   ├── ProductDetail.jsx
│   │   ├── VariantSelector.jsx
│   │   ├── QuantitySelector.jsx
│   │   ├── CartDrawer.jsx
│   │   ├── CartItem.jsx
│   │   ├── CheckoutButton.jsx
│   │   ├── HeroSection.jsx
│   │   ├── CategoryGrid.jsx
│   │   ├── PromotionBlock.jsx
│   │   └── SearchBox.jsx
│   ├── account/
│   │   ├── AccountSidebar.jsx
│   │   ├── OrderList.jsx
│   │   ├── OrderDetail.jsx
│   │   ├── AddressManager.jsx
│   │   ├── AddressForm.jsx
│   │   ├── PaymentMethods.jsx
│   │   ├── ProfileForm.jsx
│   │   ├── WishlistGrid.jsx
│   │   └── SecuritySettings.jsx
│   ├── admin/
│   │   ├── AdminSidebar.jsx
│   │   ├── AdminHeader.jsx
│   │   ├── ProductTable.jsx
│   │   ├── ProductForm.jsx
│   │   ├── VariantForm.jsx
│   │   ├── CategoryForm.jsx
│   │   ├── CategoryTable.jsx
│   │   ├── OrderTable.jsx
│   │   ├── OrderDetail.jsx
│   │   ├── UserTable.jsx
│   │   ├── InventoryTable.jsx
│   │   ├── PromotionForm.jsx
│   │   ├── HomepageEditor.jsx
│   │   ├── DashboardStats.jsx
│   │   └── DashboardCharts.jsx
│   └── shared/
│       ├── EmptyState.jsx
│       ├── LoadingState.jsx
│       ├── ErrorState.jsx
│       ├── Pagination.jsx
│       └── ConfirmDialog.jsx
├── contexts/
│   └── AuthContext.jsx
├── hooks/
│   ├── useAuth.js
│   ├── useUser.js
│   ├── useCart.js
│   ├── useWishlist.js
│   ├── useProducts.js
│   ├── useCategories.js
│   ├── useOrders.js
│   ├── useAdmin.js
│   ├── useAddresses.js
│   ├── useHomepage.js
│   └── useStoreConfig.js
├── services/
│   ├── products.js
│   ├── variants.js
│   ├── categories.js
│   ├── cart.js
│   ├── orders.js
│   ├── users.js
│   ├── addresses.js
│   ├── wishlist.js
│   ├── inventory.js
│   ├── promotions.js
│   ├── homepage.js
│   ├── reviews.js
│   └── storage.js
├── lib/
│   ├── firebase/
│   │   ├── client.js
│   │   └── admin.js
│   ├── stripe/
│   │   ├── client.js
│   │   └── server.js
│   └── utils/
│       ├── slugify.js
│       ├── formatCurrency.js
│       └── validators.js
├── config/
│   ├── store.config.js
│   └── features.js
├── scripts/
│   └── set-initial-admin.js
├── docs/
│   ├── TARGET_ARCHITECTURE.md
│   ├── SECURITY_MODEL.md
│   ├── STITCH_INTEGRATION.md
│   ├── FIREBASE.md
│   ├── STRIPE.md
│   ├── DEPLOYMENT.md
│   └── REUSING_THE_CORE.md
├── firestore.rules
├── storage.rules
├── .env.example
├── DESIGN.md
├── next.config.mjs
├── tailwind.config.js
├── postcss.config.mjs
├── jsconfig.json
├── package.json
└── .gitignore
```

## 16. Checkout Flow (Target)

```mermaid
sequenceDiagram
    participant User
    participant Client
    participant Server
    participant Firestore
    participant Stripe

    User->>Client: Browses catalog & adds variant to cart
    User->>Client: Navigates to /checkout
    Client->>Server: POST /api/stripe/create-checkout (cart data)
    Server->>Server: Verify user auth (ID token)
    Server->>Firestore: Read cart (users/{uid}/cart/items)
    Server->>Firestore: Read variant (validate active, stock > 0, stock >= qty)
    Server->>Stripe: Get or create stripeCustomerId
    Server->>Stripe: Create Checkout Session (real Price IDs)
    Server->>Firestore: Create pending order
    Server-->>Client: Return session URL
    Client->>Stripe: Redirect to Stripe Checkout
    User->>Stripe: Completes Payment
    Stripe->>Server: Webhook to POST /api/stripe/webhooks
    Server->>Server: Verify webhook signature & check idempotency
    Server->>Firestore: Update order status
    Server->>Firestore: Decrement stock atomically (transaction)
    Server->>Firestore: Clear user cart
    Server->>Firestore: Set paidAt timestamp
    Stripe-->>Client: Redirect to /checkout-success
    Client->>Firestore: Read order data for success page
```

## 17. Webhook Events

| Stripe Event | Action |
|---|---|
| `checkout.session.completed` | Update order status to 'paid', decrement stock, clear cart |
| `payment_intent.succeeded` | Confirm payment (backup for async payments) |
| `payment_intent.payment_failed` | Update order status to 'payment_failed' |
| `checkout.session.expired` | Update order status to 'expired', release reserved stock if applicable |
