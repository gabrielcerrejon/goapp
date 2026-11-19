// lib/admin/adminCartBlock.js

export function triggerAdminCartBlockedModal() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('open-admin-cart-blocked'));
  }
}
