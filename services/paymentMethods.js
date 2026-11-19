import { db } from '@/lib/firebase/client';
import { collection, query, limit, onSnapshot } from 'firebase/firestore';
import { getAuth } from 'firebase/auth';

/**
 * Servicio PCI-DSS de Métodos de Pago.
 * Todas las mutaciones se ejecutan exclusivamente en el backend (Firebase Admin SDK + Stripe API)
 * validando el token de Firebase Auth (`verifyAuthToken`).
 */

async function getIdToken() {
  try {
    const auth = getAuth();
    const user = auth.currentUser;
    if (user) return await user.getIdToken();
  } catch {
    // Sin sesión activa
  }
  return null;
}

async function apiRequest(method, uid, body = {}) {
  const token = await getIdToken();
  const res = await fetch('/api/user/payment-methods', {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ uid, ...body }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || 'API request failed');
  }
  return res.json();
}

export function getPaymentMethodsRealtime(uid, callback, onError) {
  if (!db || !uid) {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }
  const q = query(collection(db, 'users', uid, 'paymentMethods'), limit(20));
  return onSnapshot(
    q,
    (snapshot) => {
      callback(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
    },
    () => {
      apiRequest('POST', uid, { action: 'list' })
        .then((data) => callback(data.methods || []))
        .catch((e2) => {
          if (typeof onError === 'function') onError(e2);
        });
    }
  );
}

export async function addPaymentMethod(uid, data) {
  if (!uid) return;
  const clean = JSON.parse(JSON.stringify(data));
  return apiRequest('POST', uid, { action: 'add', data: clean });
}

export async function updatePaymentMethod(uid, methodId, data) {
  if (!uid || !methodId) return;
  const clean = JSON.parse(JSON.stringify(data));
  return apiRequest('PUT', uid, { methodId, data: clean });
}

export async function deletePaymentMethod(uid, methodId) {
  if (!uid || !methodId) return;

  if (String(methodId).startsWith('pm_')) {
    const token = await getIdToken();
    const res = await fetch(`/api/stripe/payment-methods?id=${encodeURIComponent(methodId)}`, {
      method: 'DELETE',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Error eliminando método de pago en Stripe');
    }
    return;
  }

  return apiRequest('DELETE', uid, { methodId });
}

export async function setDefaultPaymentMethod(uid, methodId) {
  if (!uid || !methodId) return;

  if (String(methodId).startsWith('pm_')) {
    const token = await getIdToken();
    const res = await fetch('/api/stripe/payment-methods', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ paymentMethodId: methodId }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Error actualizando método de pago predeterminado en Stripe');
    }
    return;
  }

  return apiRequest('PUT', uid, { action: 'setDefault', methodId });
}
