# Stitch Integration Guide

This document defines how Google Stitch designs will integrate with Vaxur Ecommerce Core.

## 1. Principle: Stitch = Presentation, Core = Logic

Stitch provides:
- Layouts
- Visual components
- Typography
- Colors
- Spacing
- Grids
- Responsive behavior
- Page composition
- Navigation patterns
- Component styling

Stitch does NOT provide and must NOT override:
- Firebase Authentication
- Firestore data models
- Security Rules
- Stripe integration
- Checkout flow
- Webhook handling
- Order processing
- Stock management
- Cart logic
- Role/permission system
- Business rules
- API routes

## 2. Architecture Diagram

```mermaid
flowchart TD
    STITCH["Google Stitch"] -->|"exports designs"| EXPORT["Visual Components / Layouts / Screens"]
    EXPORT -->|"imported into"| COMPONENTS["components/ directory"]
    COMPONENTS -->|"consume data via"| HOOKS["hooks/ (useProducts, useCart, useOrders...)"]
    HOOKS -->|"read/write"| SERVICES["services/ layer"]
    SERVICES -->|"interact with"| FIREBASE["Firebase (Auth, Firestore, Storage)"]
    SERVICES -->|"interact with"| STRIPE["Stripe (Checkout, Webhooks)"]
    API["app/api/ routes"] -->|"server operations"| FIREBASE
    API -->|"server operations"| STRIPE
    
    style STITCH fill:#e1f5fe
    style COMPONENTS fill:#e1f5fe
    style HOOKS fill:#fff3e0
    style SERVICES fill:#fff3e0
    style FIREBASE fill:#e8f5e9
    style STRIPE fill:#fce4ec
    style API fill:#f3e5f5
```

## 3. Screen-to-Route Mapping

When a Stitch design is imported, each screen maps to an existing route:

| Stitch Screen Name | Route | Data Dependencies |
|---|---|---|
| Home | `/` | homepageSections, products (featured), categories |
| Product Listing | `/categories/[slug]` | products, categories |
| Product Detail | `/products/[slug]` | product, variants, reviews |
| Search Results | `/search` | products (search query) |
| Login | `/login` | auth |
| Register | `/register` | auth |
| Forgot Password | `/forgot-password` | auth |
| Shopping Cart | `/account/cart` | cart items, products, variants |
| Checkout | `/checkout` | cart, addresses, Stripe |
| Checkout Success | `/checkout-success` | order |
| Checkout Failed | `/checkout-failed` | — |
| Account Overview | `/account` | user profile |
| Profile | `/account/profile` | user profile |
| My Orders | `/account/orders` | orders |
| Order Detail | `/account/orders/[id]` | order |
| Addresses | `/account/addresses` | addresses |
| Payment Methods | `/account/payment-methods` | Stripe PaymentMethods |
| Wishlist | `/account/wishlist` | wishlist, products |
| Settings | `/account/settings` | user preferences |
| Security | `/account/security` | auth |
| Admin Dashboard | `/admin` | orders, products, users (counts/charts) |
| Admin Products | `/admin/products` | products |
| Admin Product Form | `/admin/products/new`, `/admin/products/[id]` | product, variants, categories |
| Admin Categories | `/admin/categories` | categories |
| Admin Inventory | `/admin/inventory` | variants (stock) |
| Admin Orders | `/admin/orders` | orders |
| Admin Order Detail | `/admin/orders/[id]` | order |
| Admin Users | `/admin/users` | users |
| Admin Promotions | `/admin/promotions` | promotions |
| Admin Homepage | `/admin/homepage` | homepageSections |
| Admin Settings | `/admin/settings` | storeConfig |

## 4. Component Mapping

List every component that Stitch can replace:

### Storefront Components
| Component | File | Props/Interface | Can Stitch Replace? |
|---|---|---|---|
| Header | `components/storefront/Header.jsx` | user, cartCount, categories | ✅ Visual only |
| Footer | `components/storefront/Footer.jsx` | storeConfig | ✅ Visual only |
| Navigation | `components/storefront/Navigation.jsx` | categories, user | ✅ Visual only |
| ProductCard | `components/storefront/ProductCard.jsx` | product, variant (default) | ✅ Visual only |
| ProductGrid | `components/storefront/ProductGrid.jsx` | products | ✅ Visual only |
| ProductDetail | `components/storefront/ProductDetail.jsx` | product, variants, reviews | ✅ Visual only |
| VariantSelector | `components/storefront/VariantSelector.jsx` | variants, selectedVariant, onChange | ✅ Visual only |
| QuantitySelector | `components/storefront/QuantitySelector.jsx` | quantity, max, onChange | ✅ Visual only |
| CartItem | `components/storefront/CartItem.jsx` | item, product, variant, onUpdate, onRemove | ✅ Visual only |
| CheckoutButton | `components/storefront/CheckoutButton.jsx` | disabled, onClick, loading | ✅ Visual only |
| HeroSection | `components/storefront/HeroSection.jsx` | sectionData | ✅ Visual only |
| CategoryGrid | `components/storefront/CategoryGrid.jsx` | categories | ✅ Visual only |
| PromotionBlock | `components/storefront/PromotionBlock.jsx` | promotion | ✅ Visual only |
| SearchBox | `components/storefront/SearchBox.jsx` | onSearch | ✅ Visual only |

### Account Components
| Component | File | Props/Interface | Can Stitch Replace? |
|---|---|---|---|
| AccountSidebar | `components/account/AccountSidebar.jsx` | user, activeRoute | ✅ Visual only |
| OrderList | `components/account/OrderList.jsx` | orders | ✅ Visual only |
| OrderDetail | `components/account/OrderDetail.jsx` | order | ✅ Visual only |
| AddressManager | `components/account/AddressManager.jsx` | addresses, onAdd, onEdit, onDelete, onSetDefault | ✅ Visual only |
| AddressForm | `components/account/AddressForm.jsx` | address, onSubmit | ✅ Visual only |
| PaymentMethods | `components/account/PaymentMethods.jsx` | methods (from Stripe) | ✅ Visual only |
| ProfileForm | `components/account/ProfileForm.jsx` | user, onSubmit | ✅ Visual only |
| WishlistGrid | `components/account/WishlistGrid.jsx` | products | ✅ Visual only |

### Admin Components
| Component | File | Props/Interface | Can Stitch Replace? |
|---|---|---|---|
| AdminSidebar | `components/admin/AdminSidebar.jsx` | activeRoute | ✅ Visual only |
| AdminHeader | `components/admin/AdminHeader.jsx` | user | ✅ Visual only |
| ProductTable | `components/admin/ProductTable.jsx` | products, onEdit, onDelete | ✅ Visual only |
| ProductForm | `components/admin/ProductForm.jsx` | product, categories, onSubmit | ✅ Visual only |
| VariantForm | `components/admin/VariantForm.jsx` | variant, onSubmit | ✅ Visual only |
| OrderTable | `components/admin/OrderTable.jsx` | orders | ✅ Visual only |
| UserTable | `components/admin/UserTable.jsx` | users | ✅ Visual only |
| DashboardStats | `components/admin/DashboardStats.jsx` | stats | ✅ Visual only |
| DashboardCharts | `components/admin/DashboardCharts.jsx` | chartData | ✅ Visual only |

### Shared Components
| Component | File | Props/Interface | Can Stitch Replace? |
|---|---|---|---|
| EmptyState | `components/shared/EmptyState.jsx` | title, description, action | ✅ Visual only |
| LoadingState | `components/shared/LoadingState.jsx` | — | ✅ Visual only |
| ErrorState | `components/shared/ErrorState.jsx` | message, onRetry | ✅ Visual only |

## 5. Stitch Integration Workflow

Describe the step-by-step process:

```
Step 1: Design in Stitch
   - Create screens matching the route map above
   - Use design tokens from DESIGN.md
   - Design for all states: empty, loading, error, populated

Step 2: Export from Stitch
   - Export component code
   - Export styling (Tailwind classes, CSS)
   - Export responsive breakpoints

Step 3: Import into Antigravity / Vaxur Core
   - Replace existing component files in components/ directory
   - Preserve the component interface (props)
   - Remove any mock/demo data from Stitch export

Step 4: Connect to data
   - Components receive data via props (passed from page components)
   - Page components use hooks (useProducts, useCart, etc.)
   - Hooks use services (services/products.js, etc.)
   - Services use Firebase/Stripe

Step 5: Verify
   - Test with empty Firestore (should show empty states)
   - Test with real data
   - Test all user flows (browse, cart, checkout, account)
   - Test admin flows
   - Test responsive breakpoints
```

## 6. Critical Rules for Stitch Imports

### Rule 1: No Mock Data as Source
If Stitch exports contain:
- "Product A", "Product B" → REMOVE, replace with data from Firebase
- "User A" → REMOVE
- "$99.99" prices → REMOVE
- Placeholder images → REMOVE or replace with EmptyState

### Rule 2: Preserve Component Interfaces
When replacing a component with a Stitch version, the new component MUST accept the same props interface. The props are the contract between the visual layer and the data layer.

### Rule 3: No Business Logic in Stitch Components
Stitch components must NOT contain:
- Firebase queries
- Stripe calls
- Auth checks (beyond reading user prop)
- Price calculations
- Stock validation
- Order mutations

### Rule 4: Stitch Cannot Change Routes
The route structure is fixed by the Core. Stitch designs must map to existing routes.

### Rule 5: Stitch Cannot Change Data Models
Firestore collections, document structures, and field names are defined by the Core and must not be altered by visual imports.

## 7. Design Tokens for Stitch

Reference DESIGN.md for the token system. Stitch designs should use these tokens:

- Colors: neutral palette, primary, secondary, success, warning, error
- Typography: font family, scale (xs through 4xl), weights
- Spacing: 4px base unit scale
- Border radius: sm, md, lg, full
- Shadows: sm, md, lg
- Breakpoints: sm (640px), md (768px), lg (1024px), xl (1280px)

## 8. Files Stitch CANNOT Modify

```
services/*           # Business logic layer
hooks/*              # Data hooks
lib/*                # Firebase/Stripe initialization
app/api/*            # Server routes
contexts/*           # Auth context
config/*             # Store configuration
firestore.rules      # Security rules
storage.rules        # Storage rules
scripts/*            # Admin scripts
```

## 9. Files Stitch CAN Modify

```
components/storefront/*    # All storefront visual components
components/account/*       # All account visual components  
components/admin/*         # All admin visual components
components/shared/*        # Shared visual components
components/ui/*            # Design system primitives
app/globals.css            # Global styles
tailwind.config.js         # Tailwind theme tokens
DESIGN.md                  # Design documentation
public/*                   # Static assets
```
