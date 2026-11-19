"use client";

import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { getUserRealtime } from '@/services/users';

export default function useUser(optionalUid) {
  const { user, isAdmin } = useAuth();
  const targetUid = optionalUid || user?.uid;
  const [userData, setUserData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let unsubscribe;
    let safetyTimer;

    if (targetUid) {
      // Intentar leer de inmediato la caché de sesión si userData aún no está establecido
      if (!userData) {
        let cachedData = null;
        if (typeof window !== 'undefined') {
          try {
            const raw = sessionStorage.getItem(`user_profile_cache_${targetUid}`);
            if (raw) cachedData = JSON.parse(raw);
          } catch (e) {}
        }
        if (cachedData) {
          setUserData(cachedData);
          setIsLoading(false);
        } else {
          setIsLoading(true);
        }
      }

      // Desbloqueo de seguridad: nunca dejar la interfaz colgada en 'Cargando...'
      safetyTimer = setTimeout(() => {
        setIsLoading(false);
        setUserData((prev) => {
          if (prev) return prev;
          if (user) {
            return {
              id: targetUid,
              uid: targetUid,
              email: user.email || '',
              displayName: user.displayName || (user.email ? user.email.split('@')[0] : 'Usuario'),
              firstName: user.displayName?.split(' ')[0] || '',
              lastName: user.displayName?.split(' ').slice(1).join(' ') || '',
              phone: '',
              country: 'España',
              currency: 'EUR',
              language: 'es-ES',
              role: isAdmin ? 'admin' : 'user',
              isAdmin: Boolean(isAdmin),
            };
          }
          return null;
        });
      }, 2000);

      unsubscribe = getUserRealtime(
        targetUid,
        (data) => {
          clearTimeout(safetyTimer);
          setUserData(data);
          setIsLoading(false);
          setError(null);
          if (typeof window !== 'undefined' && data) {
            try {
              sessionStorage.setItem(`user_profile_cache_${targetUid}`, JSON.stringify(data));
            } catch (e) {}
          }
        },
        (err) => {
          clearTimeout(safetyTimer);
          setError(err);
          setIsLoading(false);
        },
        user
      );
    } else {
      setUserData(null);
      setIsLoading(false);
    }

    return () => {
      if (safetyTimer) clearTimeout(safetyTimer);
      if (unsubscribe) unsubscribe();
    };
  }, [targetUid, user?.uid, isAdmin]);

  return { userData, isLoading, error };
}
