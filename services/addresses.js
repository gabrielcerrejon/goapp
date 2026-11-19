import { auth } from '@/lib/firebase/client';
import * as devAdapter from '@/lib/dev/adapter';
import { isDevMode } from '@/lib/dev/isDevMode';

function getDevAddrCol(uid) {
  return `addresses_${uid}`;
}

async function getAuthToken() {
  if (typeof window !== 'undefined' && auth?.currentUser) {
    try {
      return await auth.currentUser.getIdToken();
    } catch (e) {
      console.warn('[Addresses Service] Error getting ID token:', e.message);
    }
  }
  return null;
}

function notifyAddressesUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('user_addresses_updated'));
  }
}

/**
 * Obtiene en tiempo real las direcciones del usuario a través del endpoint autenticado `/api/user/addresses`,
 * el cual descifra en memoria los campos PII protegidos con AES-256-GCM.
 */
export function getAddressesRealtime(uid, callback, onError) {
  if (isDevMode()) {
    const col = getDevAddrCol(uid);
    const fetchAndCall = () => {
      const items = devAdapter.getCollectionArray(col);
      callback(items);
    };
    fetchAndCall();
    return devAdapter.subscribe(col, fetchAndCall);
  }

  if (!uid) {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }

  let isSubscribed = true;

  const fetchDecryptedAddresses = async () => {
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch('/api/user/addresses', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (res.ok) {
        const data = await res.json();
        if (isSubscribed && Array.isArray(data.addresses)) {
          callback(data.addresses);
        }
      }
    } catch (err) {
      if (isSubscribed && typeof onError === 'function') {
        onError(err);
      }
    }
  };

  fetchDecryptedAddresses();

  const handler = () => fetchDecryptedAddresses();
  if (typeof window !== 'undefined') {
    window.addEventListener('user_addresses_updated', handler);
  }

  return () => {
    isSubscribed = false;
    if (typeof window !== 'undefined') {
      window.removeEventListener('user_addresses_updated', handler);
    }
  };
}

export async function addAddress(uid, data) {
  if (isDevMode()) {
    const col = getDevAddrCol(uid);
    return devAdapter.addDoc(col, data);
  }

  const fullName = (data?.name || `${data?.firstName || ''} ${data?.lastName || ''}`).trim();
  const firstName = data?.firstName || (fullName ? fullName.split(' ')[0] : '');
  const lastName = data?.lastName || (fullName ? fullName.split(' ').slice(1).join(' ') : '');
  const streetName = data?.street || data?.address || '';

  const cleanData = {
    name: fullName,
    recipientName: fullName,
    firstName,
    lastName,
    phone: data?.phone || '',
    street: streetName,
    address: streetName,
    floor: data?.floor || '',
    door: data?.door || '',
    stair: data?.stair || '',
    intercom: data?.intercom || '',
    extraDetails: data?.extraDetails || '',
    city: data?.city || '',
    postalCode: data?.postalCode || '',
    province: data?.province || '',
    country: data?.country || 'España',
    isDefault: Boolean(data?.isDefault),
  };

  const token = await getAuthToken();
  if (!token) {
    throw new Error('Debes iniciar sesión para añadir una dirección de envío');
  }

  const res = await fetch('/api/user/addresses', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ address: cleanData }),
  });

  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(errJson.error || 'Error al añadir la dirección de envío');
  }

  const json = await res.json();
  notifyAddressesUpdated();
  return json.address || { id: json.id, ...cleanData };
}

export async function updateAddress(uid, addressId, data) {
  if (isDevMode()) {
    const col = getDevAddrCol(uid);
    const existing = devAdapter.getDoc(col, addressId);
    if (existing) {
      return devAdapter.setDoc(col, addressId, { ...existing, ...data });
    }
    return;
  }

  const fullName = (data?.name || `${data?.firstName || ''} ${data?.lastName || ''}`).trim();
  const firstName = data?.firstName || (fullName ? fullName.split(' ')[0] : '');
  const lastName = data?.lastName || (fullName ? fullName.split(' ').slice(1).join(' ') : '');
  const streetName = data?.street || data?.address || '';

  const cleanData = {
    name: fullName,
    recipientName: fullName,
    firstName,
    lastName,
    phone: data?.phone || '',
    street: streetName,
    address: streetName,
    floor: data?.floor || '',
    door: data?.door || '',
    stair: data?.stair || '',
    intercom: data?.intercom || '',
    extraDetails: data?.extraDetails || '',
    city: data?.city || '',
    postalCode: data?.postalCode || '',
    province: data?.province || '',
    country: data?.country || 'España',
    isDefault: Boolean(data?.isDefault),
  };

  const token = await getAuthToken();
  if (!token) {
    throw new Error('Debes iniciar sesión para actualizar la dirección');
  }

  const res = await fetch('/api/user/addresses', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ id: addressId, address: cleanData }),
  });

  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(errJson.error || 'Error al actualizar la dirección');
  }

  notifyAddressesUpdated();
  return { id: addressId, ...cleanData };
}

export async function deleteAddress(uid, addressId) {
  if (isDevMode()) {
    const col = getDevAddrCol(uid);
    return devAdapter.deleteDoc(col, addressId);
  }

  const token = await getAuthToken();
  if (!token) {
    throw new Error('Debes iniciar sesión para eliminar la dirección');
  }

  const res = await fetch(`/api/user/addresses?id=${encodeURIComponent(addressId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(errJson.error || 'Error al eliminar la dirección');
  }

  notifyAddressesUpdated();
  return true;
}

export async function setDefaultAddress(uid, addressId) {
  if (isDevMode()) {
    const col = getDevAddrCol(uid);
    const items = devAdapter.getCollectionArray(col);
    items.forEach((item) => {
      devAdapter.setDoc(col, item.id, { ...item, isDefault: item.id === addressId });
    });
    return;
  }

  const token = await getAuthToken();
  if (!token) {
    throw new Error('Debes iniciar sesión para establecer la dirección predeterminada');
  }

  const res = await fetch('/api/user/addresses', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ id: addressId, isDefaultOnly: true }),
  });

  if (!res.ok) {
    const errJson = await res.json().catch(() => ({}));
    throw new Error(errJson.error || 'Error al establecer dirección predeterminada');
  }

  notifyAddressesUpdated();
  return true;
}
