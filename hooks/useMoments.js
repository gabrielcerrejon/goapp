"use client";

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import {
  getMomentsRealtime,
  createMoment as apiCreateMoment,
  deleteMoment as apiDeleteMoment,
  deleteAllMoments as apiDeleteAllMoments,
  migrateLegacyMoments,
  getMonthKey,
  MAX_MOMENTS_PER_MONTH,
} from '@/services/moments';

export default function useMoments() {
  const { user } = useAuth();
  const uid = user?.uid || null;

  const [moments, setMoments] = useState([]);
  const [isLoading, setIsLoading] = useState(Boolean(uid));
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!uid) {
      setMoments([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    let cancelled = false;
    let unsub = null;

    (async () => {
      // Migración única de la galería heredada (fotos base64 → Storage privado).
      try {
        await migrateLegacyMoments(uid);
      } catch (migrationErr) {
        console.warn('[useMoments] Migración de momentos pendiente:', migrationErr?.message);
      }
      if (cancelled) return;

      unsub = getMomentsRealtime(
        uid,
        (items) => {
          setMoments(items || []);
          setIsLoading(false);
          setError(null);
        },
        (err) => {
          console.error('[useMoments] Error listening to moments:', err);
          setError(err);
          setIsLoading(false);
        }
      );
    })();

    return () => {
      cancelled = true;
      if (typeof unsub === 'function') unsub();
    };
  }, [uid]);

  const addMoment = useCallback(async (momentData) => {
    if (!uid) throw new Error('Usuario no autenticado.');
    return apiCreateMoment(uid, momentData);
  }, [uid]);

  const removeMoment = useCallback(async (momentId) => {
    if (!uid) throw new Error('Usuario no autenticado.');
    return apiDeleteMoment(uid, momentId);
  }, [uid]);

  const removeAllMoments = useCallback(async () => {
    if (!uid) throw new Error('Usuario no autenticado.');
    return apiDeleteAllMoments(uid);
  }, [uid]);

  const currentMonthKey = useMemo(() => getMonthKey(new Date()), []);

  const currentMonthMoments = useMemo(
    () => moments.filter((m) => (m.monthKey || getMonthKey(m.date)) === currentMonthKey),
    [moments, currentMonthKey]
  );

  const getMonthMoments = useCallback(
    (monthKey) => moments.filter((m) => (m.monthKey || getMonthKey(m.date)) === monthKey),
    [moments]
  );

  return {
    uid,
    moments,
    isLoading,
    error,
    addMoment,
    removeMoment,
    removeAllMoments,
    currentMonthKey,
    currentMonthMoments,
    getMonthMoments,
    MAX_MOMENTS_PER_MONTH,
  };
}
