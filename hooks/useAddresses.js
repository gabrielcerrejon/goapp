"use client";

import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import {
  getAddressesRealtime,
  addAddress as addAddressService,
  updateAddress as updateAddressService,
  deleteAddress as deleteAddressService,
  setDefaultAddress as setDefaultAddressService
} from '@/services/addresses';

export default function useAddresses() {
  const { user } = useAuth();
  const [addresses, setAddresses] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let unsubscribe;

    if (user?.uid) {
      if (typeof window !== 'undefined') {
        try {
          const cached = sessionStorage.getItem(`user_addresses_cache_${user.uid}`);
          if (cached) {
            const parsed = JSON.parse(cached);
            if (Array.isArray(parsed)) {
              setAddresses(parsed);
              setIsLoading(false);
            }
          }
        } catch (e) {}
      }

      unsubscribe = getAddressesRealtime(
        user.uid,
        (data) => {
          setAddresses(data);
          setIsLoading(false);
          if (typeof window !== 'undefined' && data) {
            try {
              sessionStorage.setItem(`user_addresses_cache_${user.uid}`, JSON.stringify(data));
            } catch (e) {}
          }
        },
        (err) => {
          console.error("Error fetching addresses:", err);
          setIsLoading(false);
        }
      );
    } else {
      setAddresses([]);
      setIsLoading(false);
    }

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [user]);

  const defaultAddress = addresses.find(addr => addr.isDefault) || addresses[0] || null;

  const addAddress = async (addressData) => {
    if (!user?.uid) return;
    return addAddressService(user.uid, addressData);
  };

  const updateAddress = async (addressId, addressData) => {
    if (!user?.uid) return;
    return updateAddressService(user.uid, addressId, addressData);
  };

  const deleteAddress = async (addressId) => {
    if (!user?.uid) return;
    return deleteAddressService(user.uid, addressId);
  };

  const setDefault = async (addressId) => {
    if (!user?.uid) return;
    return setDefaultAddressService(user.uid, addressId);
  };

  return { addresses, defaultAddress, addAddress, updateAddress, deleteAddress, setDefault, isLoading };
}
