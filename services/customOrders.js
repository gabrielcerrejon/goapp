import { db, auth } from '@/lib/firebase/client';
import { collection, query, where, limit, getDocs } from 'firebase/firestore';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';

export { isDevMode };

export function getCustomOrdersRealtime(userOrUid, callback, onError) {
  const uid = typeof userOrUid === 'object' && userOrUid !== null ? userOrUid.uid : userOrUid;

  if (isDevMode()) {
    const fetchAndCall = () => {
      const raw = devAdapter.getCollectionArray('custom_orders').filter((o) => o.uid === uid || o.userId === uid);
      callback(raw);
    };
    fetchAndCall();
    return devAdapter.subscribe('custom_orders', fetchAndCall);
  }

  if (!uid || uid === 'guest') {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }

  let isUnsubscribed = false;
  let unsubscribeSnapshot = null;

  // 1. Carga inicial vía endpoint de servidor autenticado
  const fetchServerCustomOrders = async () => {
    try {
      let token = null;
      if (typeof userOrUid === 'object' && userOrUid !== null && typeof userOrUid.getIdToken === 'function') {
        token = await userOrUid.getIdToken();
      } else {
        const currentUser = typeof window !== 'undefined' ? auth?.currentUser : null;
        if (currentUser && typeof currentUser.getIdToken === 'function') {
          token = await currentUser.getIdToken();
        }
      }

      if (token) {
        const res = await fetch('/api/user/custom-orders', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.customOrders) && !isUnsubscribed) {
            callback(data.customOrders);
          }
        }
      }
    } catch (apiErr) {
      console.warn('[getCustomOrdersRealtime] Warning fetching server custom orders:', apiErr?.message);
    }
  };

  fetchServerCustomOrders();

  const handleUpdate = () => {
    if (!isUnsubscribed) fetchServerCustomOrders();
  };

  if (typeof window !== 'undefined') {
    window.addEventListener('custom_orders_updated', handleUpdate);
  }

  return () => {
    isUnsubscribed = true;
    if (typeof window !== 'undefined') {
      window.removeEventListener('custom_orders_updated', handleUpdate);
    }
  };
}
