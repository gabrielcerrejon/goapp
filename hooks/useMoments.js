"use client";

import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import {
  getMomentsRealtime,
  createMoment as apiCreateMoment,
  deleteMoment as apiDeleteMoment,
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
    const unsub = getMomentsRealtime(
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

    return () => {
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
    currentMonthKey,
    currentMonthMoments,
    getMonthMoments,
    MAX_MOMENTS_PER_MONTH,
  };
}
