"use client";

import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { 
  getFacetsRealtime, 
  createFacet as apiCreateFacet, 
  updateFacet as apiUpdateFacet, 
  deleteFacet as apiDeleteFacet, 
  addElementToFacet as apiAddElement, 
  updateElementInFacet as apiUpdateElement, 
  removeElementFromFacet as apiRemoveElement,
  recordSubfacetLockInSession as apiRecordSubfacetLockInSession,
  tareSubfacetLockInTime as apiTareSubfacetLockInTime,
  updateSubfacetLockInGoal as apiUpdateSubfacetLockInGoal,
  addManualTicketToSubfacet as apiAddManualTicketToSubfacet,
  isDevMode
} from '@/services/facets';
import { DEV_USERS } from '@/lib/dev/adapter';

export default function useFacets() {
  const { user } = useAuth();
  
  const uid = user?.uid || null;

  const [facets, setFacets] = useState([]);
  const [isLoading, setIsLoading] = useState(Boolean(uid));
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!uid) {
      setFacets([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);

    const unsubscribe = getFacetsRealtime(
      uid,
      (data) => {
        const cleanFacets = (data || []).filter(
          (f) => f.id !== '__moments_gallery__' && f.kind !== 'moments' && f.name !== '__moments_gallery__'
        );
        setFacets(cleanFacets);
        setIsLoading(false);
        setError(null);
      },
      (err) => {
        console.error('[useFacets] Error listening to facets:', err);
        setError(err);
        setIsLoading(false);
      },
      50
    );

    return () => {
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    };
  }, [uid]);

  const createFacet = useCallback(async ({ name, description = '', order = 0, elements = [] }) => {
    if (!uid) throw new Error('Debes iniciar sesión para crear una faceta.');
    return apiCreateFacet(uid, { name, description, order, elements });
  }, [uid]);

  const updateFacet = useCallback(async (facetId, updateData) => {
    if (!uid) throw new Error('Debes iniciar sesión para actualizar una faceta.');
    return apiUpdateFacet(uid, facetId, updateData);
  }, [uid]);

  const deleteFacet = useCallback(async (facetId) => {
    if (!uid) throw new Error('Debes iniciar sesión para eliminar una faceta.');
    return apiDeleteFacet(uid, facetId);
  }, [uid]);

  const addElement = useCallback(async (facetId, elementData) => {
    if (!uid) throw new Error('Debes iniciar sesión para añadir un elemento.');
    return apiAddElement(uid, facetId, elementData);
  }, [uid]);

  const updateElement = useCallback(async (facetId, elementId, updatedFields) => {
    if (!uid) throw new Error('Debes iniciar sesión para modificar un elemento.');
    return apiUpdateElement(uid, facetId, elementId, updatedFields);
  }, [uid]);

  const removeElement = useCallback(async (facetId, elementId) => {
    if (!uid) throw new Error('Debes iniciar sesión para eliminar un elemento.');
    return apiRemoveElement(uid, facetId, elementId);
  }, [uid]);

  const recordLockInSession = useCallback(async (payload) => {
    if (!uid) throw new Error('Debes iniciar sesión para guardar el tiempo de Lock in.');
    const targetFacet = facets.find((f) => f.id === payload?.facetId);
    const elementSnapshot = Array.isArray(targetFacet?.elements)
      ? targetFacet.elements.find((e) => e.id === payload?.elementId) || null
      : null;
    return apiRecordSubfacetLockInSession(uid, {
      ...payload,
      elementSnapshot: payload?.elementSnapshot || elementSnapshot,
    });
  }, [uid, facets]);

  const tareLockInTime = useCallback(async (facetId, elementId, options = {}) => {
    if (!uid) throw new Error('Debes iniciar sesión para tarar el tiempo de Lock in.');
    const targetFacet = facets.find((f) => f.id === facetId);
    const elementSnapshot = Array.isArray(targetFacet?.elements)
      ? targetFacet.elements.find((e) => e.id === elementId) || null
      : null;
    return apiTareSubfacetLockInTime(uid, {
      facetId,
      elementId,
      targetHours: options?.targetHours ?? null,
      elementSnapshot,
    });
  }, [uid, facets]);

  const updateLockInGoal = useCallback(async (facetId, elementId, options = {}) => {
    if (!uid) throw new Error('Debes iniciar sesión para actualizar el objetivo de Lock in.');
    const targetFacet = facets.find((f) => f.id === facetId);
    const elementSnapshot = Array.isArray(targetFacet?.elements)
      ? targetFacet.elements.find((e) => e.id === elementId) || null
      : null;
    return apiUpdateSubfacetLockInGoal(uid, {
      facetId,
      elementId,
      targetHours: options?.targetHours ?? null,
      elementSnapshot,
    });
  }, [uid, facets]);

  const addManualTicket = useCallback(async (facetId, elementId, payload = {}) => {
    if (!uid) throw new Error('Debes iniciar sesión para registrar un ticket.');
    return apiAddManualTicketToSubfacet(uid, facetId, elementId, payload);
  }, [uid]);

  return {
    uid,
    facets,
    isLoading,
    error,
    createFacet,
    updateFacet,
    deleteFacet,
    addElement,
    updateElement,
    removeElement,
    recordLockInSession,
    tareLockInTime,
    updateLockInGoal,
    addManualTicket,
  };
}
