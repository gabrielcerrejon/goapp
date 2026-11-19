// components/checkout/AddressSelector.jsx
"use client";

import { useState, useEffect, useRef } from 'react';
import { getAddressesRealtime, addAddress, setDefaultAddress } from '@/services/addresses';
import { useAuth } from '@/contexts/AuthContext';
import useUser from '@/hooks/useUser';
import useI18n from '@/hooks/useI18n';
import GoogleAddressAutocomplete from '@/components/account/GoogleAddressAutocomplete';
import { updateUserProfile } from '@/services/users';
import toast from 'react-hot-toast';

export default function AddressSelector({ selectedAddressId, onSelect, onNewAddress }) {
  const { user } = useAuth();
  const { userData } = useUser(user?.uid);
  const { locale } = useI18n();

  const [addresses, setAddresses] = useState([]);
  const [isLoadingAddresses, setIsLoadingAddresses] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [settingDefaultId, setSettingDefaultId] = useState(null);

  // Mantener referencia estable para evitar re-renderizados circulares
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  const selectedIdRef = useRef(selectedAddressId);
  useEffect(() => {
    selectedIdRef.current = selectedAddressId;
  }, [selectedAddressId]);

  // Extraer nombre y apellidos del perfil de Firestore o del usuario de Auth
  const profileFirstName = userData?.firstName || user?.displayName?.split(' ')[0] || '';
  const profileLastName = userData?.lastName || user?.displayName?.split(' ').slice(1).join(' ') || '';
  const profilePhone = userData?.phone || '';

  const [formData, setFormData] = useState({
    firstName: profileFirstName,
    lastName: profileLastName,
    phone: profilePhone,
    street: '',
    address: '',
    city: '',
    postalCode: '',
    province: '',
    country: 'España',
    floor: '',
    door: '',
    stair: '',
    extraDetails: '',
    isDefault: false,
  });

  // Autorrellenar automáticamente con los datos de Firestore en cuanto estén disponibles
  useEffect(() => {
    if (user || userData) {
      const fName = userData?.firstName || user?.displayName?.split(' ')[0] || '';
      const lName = userData?.lastName || user?.displayName?.split(' ').slice(1).join(' ') || '';
      const phone = userData?.phone || '';

      setFormData(prev => ({
        ...prev,
        firstName: prev.firstName || fName,
        lastName: prev.lastName || lName,
        phone: prev.phone || phone,
      }));
    }
  }, [userData, user]);

  // Suscribirse a las direcciones de Firestore en tiempo real (solo depende de user.uid)
  useEffect(() => {
    if (!user?.uid) {
      setAddresses([]);
      setIsLoadingAddresses(false);
      return;
    }

    const uid = user.uid;
    setIsLoadingAddresses(true);

    const unsub = getAddressesRealtime(uid, (data) => {
      const list = data || [];
      setAddresses(list);
      setIsLoadingAddresses(false);

      if (list.length === 0) {
        setIsAdding(true);
        setFormData(prev => ({ ...prev, isDefault: true }));
        if (typeof onSelectRef.current === 'function') {
          onSelectRef.current(null, null);
        }
      } else {
        // Si hay direcciones en la cuenta, comprobar si la seleccionada es válida
        const currentMatch = list.find(a => a.id === selectedIdRef.current);
        if (currentMatch) {
          if (typeof onSelectRef.current === 'function') {
            onSelectRef.current(currentMatch.id, currentMatch);
          }
        } else {
          // Seleccionar la predeterminada o la primera
          const def = list.find(a => a.isDefault) || list[0];
          if (typeof onSelectRef.current === 'function') {
            onSelectRef.current(def.id, def);
          }
        }
      }
    });

    return () => unsub();
  }, [user?.uid]);

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    if (name === 'postalCode') return; // Código postal bloqueado para evitar incongruencias
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  const handleSaveNew = async (e) => {
    if (e?.preventDefault) e.preventDefault();
    if (!user) return;

    if (!formData.firstName.trim() || !formData.lastName.trim()) {
      toast.error(locale === 'es-ES' ? 'Por favor introduce nombre y apellidos del destinatario' : 'Please enter first and last name');
      return;
    }

    if (!formData.street && !formData.address) {
      toast.error(locale === 'es-ES' ? 'Por favor introduce o busca la calle y número' : 'Please enter street and number');
      return;
    }

    if (!formData.city || !formData.postalCode) {
      toast.error(locale === 'es-ES' ? 'Falta ciudad o código postal' : 'City or postal code missing');
      return;
    }

    setIsSaving(true);
    try {
      const addressPayload = {
        firstName: formData.firstName.trim(),
        lastName: formData.lastName.trim(),
        name: `${formData.firstName.trim()} ${formData.lastName.trim()}`,
        phone: formData.phone.trim(),
        street: formData.street || formData.address,
        address: formData.street || formData.address,
        city: formData.city.trim(),
        postalCode: formData.postalCode.trim(),
        province: formData.province.trim(),
        country: formData.country || 'España',
        floor: formData.floor.trim(),
        door: formData.door.trim(),
        stair: formData.stair.trim(),
        extraDetails: formData.extraDetails.trim(),
        isDefault: Boolean(formData.isDefault || addresses.length === 0),
      };

      // 1. Guardar en Firestore directamente en users/{uid}/addresses
      const newAddr = await addAddress(user.uid, addressPayload);
      const newId = newAddr?.id || `addr_${Date.now()}`;
      const savedAddress = { id: newId, ...addressPayload };

      // 2. Si el perfil del usuario no tenía nombre/apellidos en Firestore, actualizarlos
      if ((!userData?.firstName || !userData?.lastName) && (formData.firstName || formData.lastName)) {
        updateUserProfile(user.uid, {
          firstName: formData.firstName.trim(),
          lastName: formData.lastName.trim(),
          ...(formData.phone && !userData?.phone ? { phone: formData.phone.trim() } : {}),
        }, user).catch(() => {});
      }

      // 3. Seleccionar inmediatamente la nueva dirección para el pedido
      if (typeof onSelectRef.current === 'function') {
        onSelectRef.current(newId, savedAddress);
      }
      if (typeof onNewAddress === 'function') {
        onNewAddress(savedAddress);
      }

      setIsAdding(false);
      toast.success(
        addressPayload.isDefault
          ? (locale === 'es-ES' ? 'Dirección guardada como predeterminada' : 'Address saved as default')
          : (locale === 'es-ES' ? 'Dirección añadida a tu cuenta' : 'Address added to your account')
      );

      // Limpiar campos para la próxima vez
      setFormData(prev => ({
        ...prev,
        street: '',
        address: '',
        floor: '',
        door: '',
        stair: '',
        extraDetails: '',
        isDefault: false,
      }));

    } catch (err) {
      console.error('[AddressSelector] Error saving address:', err);
      toast.error(locale === 'es-ES' ? 'Error al guardar la dirección en tu cuenta' : 'Failed to save address');
    } finally {
      setIsSaving(false);
    }
  };

  const handleMakeDefault = async (addrId, e) => {
    if (e?.stopPropagation) e.stopPropagation();
    if (!user?.uid || settingDefaultId) return;

    setSettingDefaultId(addrId);
    try {
      await setDefaultAddress(user.uid, addrId);
      toast.success(locale === 'es-ES' ? 'Dirección predeterminada actualizada' : 'Default address updated');
    } catch (err) {
      console.error('[AddressSelector] Error setting default:', err);
      toast.error(locale === 'es-ES' ? 'Error al actualizar dirección predeterminada' : 'Failed to update default address');
    } finally {
      setSettingDefaultId(null);
    }
  };

  if (!user) return null;

  if (isLoadingAddresses) {
    return (
      <div className="py-6 text-center space-y-2">
        <div className="w-6 h-6 border-2 border-neutral-900 border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-xs text-neutral-500">
          {locale === 'es-ES' ? 'Cargando tus direcciones...' : 'Loading your addresses...'}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* ─── PESTAÑAS DE NAVEGACIÓN ENTRE DIRECCIONES GUARDADAS Y NUEVA DIRECCIÓN ─── */}
      {addresses.length > 0 && (
        <div className="flex items-center gap-1.5 p-1 bg-neutral-100 rounded-xl">
          <button
            type="button"
            onClick={() => setIsAdding(false)}
            className={`flex-1 py-2 px-3 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              !isAdding
                ? 'bg-white text-neutral-900 shadow-xs'
                : 'text-neutral-500 hover:text-neutral-900'
            }`}
          >
            <span>📍</span>
            <span>
              {locale === 'es-ES'
                ? `Mis Direcciones Guardadas (${addresses.length})`
                : `Saved Addresses (${addresses.length})`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsAdding(true);
              setFormData(prev => ({
                ...prev,
                firstName: prev.firstName || profileFirstName,
                lastName: prev.lastName || profileLastName,
                phone: prev.phone || profilePhone,
                isDefault: false,
              }));
            }}
            className={`flex-1 py-2 px-3 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
              isAdding
                ? 'bg-white text-neutral-900 shadow-xs'
                : 'text-neutral-500 hover:text-neutral-900'
            }`}
          >
            <span>＋</span>
            <span>{locale === 'es-ES' ? 'Añadir Nueva Dirección' : 'Add New Address'}</span>
          </button>
        </div>
      )}

      {/* ─── VISTA 1: LISTADO DE DIRECCIONES GUARDADAS EN FIRESTORE ─── */}
      {addresses.length > 0 && !isAdding && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {addresses.map(addr => {
              const isSelected = selectedAddressId === addr.id;
              const displayName = addr.name || `${addr.firstName || ''} ${addr.lastName || ''}`.trim() || 'Dirección de Entrega';
              const displayStreet = addr.street || addr.address;
              const hasApartmentDetails = addr.floor || addr.door || addr.stair;

              return (
                <div 
                  key={addr.id} 
                  onClick={() => onSelect(addr.id, addr)}
                  className={`relative p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                    isSelected 
                      ? 'border-neutral-900 bg-neutral-50/90 ring-2 ring-neutral-900 shadow-xs' 
                      : 'border-neutral-200 bg-white hover:border-neutral-300 hover:shadow-2xs'
                  }`}
                >
                  <div>
                    {/* Encabezado con radio y badge predeterminada */}
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="selectedAddressRadio"
                          checked={isSelected}
                          onChange={() => onSelect(addr.id, addr)}
                          className="h-4 w-4 text-neutral-900 focus:ring-neutral-900 cursor-pointer"
                        />
                        <p className="font-bold text-neutral-900 text-xs sm:text-sm">{displayName}</p>
                      </div>

                      {addr.isDefault && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-neutral-900 text-white px-2 py-0.5 rounded-full shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                          {locale === 'es-ES' ? 'Predeterminada' : 'Default'}
                        </span>
                      )}
                    </div>

                    {/* Dirección calle y detalles de portal/piso */}
                    <p className="text-xs text-neutral-700 font-medium pl-6">{displayStreet}</p>

                    {hasApartmentDetails && (
                      <div className="text-[11px] text-neutral-500 mt-1 pl-6 flex flex-wrap gap-1.5">
                        {[
                          addr.floor ? (addr.floor.toLowerCase().startsWith('planta') || addr.floor.toLowerCase().startsWith('piso') ? addr.floor : `Planta ${addr.floor}`) : '',
                          addr.door ? (addr.door.toLowerCase().startsWith('puerta') ? addr.door : `Puerta ${addr.door}`) : '',
                          addr.stair ? `Esc. ${addr.stair}` : ''
                        ].filter(Boolean).join(' • ')}
                      </div>
                    )}

                    <p className="text-xs text-neutral-500 mt-0.5 pl-6">
                      {addr.postalCode} {addr.city}{addr.province ? `, ${addr.province}` : ''}
                    </p>

                    {addr.phone && (
                      <p className="text-[11px] text-neutral-500 mt-1 pl-6 flex items-center gap-1">
                        <span>📞</span> {addr.phone}
                      </p>
                    )}
                  </div>

                  {/* Pie de la tarjeta con estado y botón para hacer predeterminada */}
                  <div className="mt-3 pt-2.5 border-t border-neutral-100 flex items-center justify-between text-xs">
                    <span className={`text-[11px] font-bold flex items-center gap-1 ${isSelected ? 'text-neutral-900' : 'text-neutral-400'}`}>
                      {isSelected ? '✓ Seleccionada para el pedido' : 'Haz clic para seleccionar'}
                    </span>

                    {!addr.isDefault && (
                      <button
                        type="button"
                        onClick={(e) => handleMakeDefault(addr.id, e)}
                        disabled={settingDefaultId === addr.id}
                        className="text-[11px] font-semibold text-neutral-500 hover:text-neutral-900 underline hover:no-underline cursor-pointer disabled:opacity-50"
                      >
                        {settingDefaultId === addr.id 
                          ? 'Guardando...' 
                          : (locale === 'es-ES' ? 'Hacer predeterminada' : 'Set as default')}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Tarjeta rápida para añadir otra dirección */}
            <div 
              onClick={() => {
                setIsAdding(true);
                setFormData(prev => ({
                  ...prev,
                  firstName: prev.firstName || profileFirstName,
                  lastName: prev.lastName || profileLastName,
                  phone: prev.phone || profilePhone,
                  isDefault: false
                }));
              }}
              className="p-5 border-2 border-dashed border-neutral-300 rounded-xl cursor-pointer hover:border-neutral-900 bg-neutral-50/40 hover:bg-neutral-50 flex flex-col items-center justify-center text-center text-neutral-600 hover:text-neutral-900 transition-all min-h-[140px]"
            >
              <div className="w-8 h-8 rounded-full bg-neutral-200/80 flex items-center justify-center text-base font-bold mb-1.5 text-neutral-800">
                ＋
              </div>
              <p className="font-semibold text-xs text-neutral-900">
                {locale === 'es-ES' ? 'Añadir nueva dirección' : 'Add new address'}
              </p>
              <p className="text-[11px] text-neutral-400 mt-0.5">
                {locale === 'es-ES' ? 'Se guardará en tu cuenta' : 'Saved to your account'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ─── VISTA 2: FORMULARIO DE NUEVA DIRECCIÓN (SIN TAG <FORM> ANIDADO) ─── */}
      {(addresses.length === 0 || isAdding) && (
        <div className="bg-white p-5 sm:p-6 border border-neutral-200 rounded-2xl space-y-4 shadow-2xs animate-in fade-in duration-200">
          <div className="flex justify-between items-center pb-3 border-b border-neutral-100">
            <div>
              <h3 className="font-bold text-sm sm:text-base text-neutral-900">
                {locale === 'es-ES' ? 'Nueva Dirección de Envío' : 'New Shipping Address'}
              </h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                {locale === 'es-ES' 
                  ? 'Completa los datos de entrega. Se guardará directamente en tu cuenta de Firestore.' 
                  : 'Enter delivery details. It will be saved directly to your Firestore account.'}
              </p>
            </div>
            {addresses.length > 0 && (
              <button 
                type="button" 
                onClick={() => setIsAdding(false)} 
                className="text-xs font-bold text-neutral-500 hover:text-neutral-900 underline cursor-pointer"
              >
                {locale === 'es-ES' ? '← Volver a mis direcciones' : '← Back to saved'}
              </button>
            )}
          </div>

          {/* Banner si el usuario ya tiene direcciones guardadas */}
          {addresses.length > 0 && (
            <div 
              onClick={() => setIsAdding(false)}
              className="p-3 bg-neutral-50 border border-neutral-200 rounded-xl flex items-center justify-between cursor-pointer hover:bg-neutral-100/70 transition-colors"
            >
              <div className="flex items-center gap-2">
                <span className="text-sm">📍</span>
                <span className="text-xs font-semibold text-neutral-800">
                  {locale === 'es-ES' 
                    ? `Tienes ${addresses.length} ${addresses.length === 1 ? 'dirección guardada' : 'direcciones guardadas'} en tu cuenta.` 
                    : `You have ${addresses.length} saved addresses in your account.`}
                </span>
              </div>
              <span className="text-xs font-bold text-neutral-900 underline">
                {locale === 'es-ES' ? 'Seleccionar una existente →' : 'Choose existing →'}
              </span>
            </div>
          )}

          {/* Notificación de Autorrellenado */}
          {(profileFirstName || profileLastName) && (
            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200/80 text-[11px] text-emerald-800 flex items-center gap-2">
              <span>✨</span>
              <span>
                <strong>{locale === 'es-ES' ? 'Datos autorrellenados:' : 'Autofilled:'}</strong> {locale === 'es-ES' ? 'Hemos cargado tu nombre y apellidos desde tu perfil personal.' : 'Loaded your first and last name from your profile.'}
              </span>
            </div>
          )}

          {/* Datos del Destinatario (Nombre, Apellidos y Teléfono) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                {locale === 'es-ES' ? 'Nombre' : 'First Name'} *
              </label>
              <input 
                type="text" 
                name="firstName" 
                value={formData.firstName} 
                onChange={handleInputChange} 
                placeholder="Nombre"
                className="w-full rounded-lg border border-neutral-300 bg-white text-xs sm:text-sm p-2.5 outline-none focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900 transition-all shadow-2xs" 
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                {locale === 'es-ES' ? 'Apellidos' : 'Last Name'} *
              </label>
              <input 
                type="text" 
                name="lastName" 
                value={formData.lastName} 
                onChange={handleInputChange} 
                placeholder="Apellidos"
                className="w-full rounded-lg border border-neutral-300 bg-white text-xs sm:text-sm p-2.5 outline-none focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900 transition-all shadow-2xs" 
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                {locale === 'es-ES' ? 'Teléfono de Contacto (para el repartidor)' : 'Contact Phone'} *
              </label>
              <input 
                type="tel" 
                name="phone" 
                value={formData.phone} 
                onChange={handleInputChange} 
                placeholder="+34 600 000 000"
                className="w-full rounded-lg border border-neutral-300 bg-white text-xs sm:text-sm p-2.5 outline-none focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900 transition-all shadow-2xs" 
              />
            </div>
          </div>

          {/* Buscador de Dirección Google */}
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              {locale === 'es-ES' ? 'Buscador de Calle y Dirección' : 'Address Search'} *
            </label>
            <GoogleAddressAutocomplete
              value={formData.street || formData.address}
              onChange={(val) => setFormData(prev => ({ ...prev, street: val, address: val }))}
              onSelectAddress={({ street, city, postalCode, province, country }) => {
                setFormData(prev => ({
                  ...prev,
                  street: street || prev.street,
                  address: street || prev.address,
                  city: city || prev.city,
                  postalCode: postalCode || prev.postalCode,
                  province: province || prev.province,
                  country: country || prev.country || 'España',
                }));
              }}
            />
          </div>

          {/* Detalles de la Vivienda (Piso, Puerta, Escalera) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                {locale === 'es-ES' ? 'Piso / Planta' : 'Floor'}
              </label>
              <input 
                type="text" 
                name="floor" 
                value={formData.floor} 
                onChange={handleInputChange} 
                placeholder="Ej: 3º / Bajo"
                className="w-full rounded-lg border border-neutral-300 bg-white text-xs sm:text-sm p-2 outline-none focus:border-neutral-900 transition-all" 
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                {locale === 'es-ES' ? 'Puerta / Bloque' : 'Door / Unit'}
              </label>
              <input 
                type="text" 
                name="door" 
                value={formData.door} 
                onChange={handleInputChange} 
                placeholder="Ej: B / Puerta 2"
                className="w-full rounded-lg border border-neutral-300 bg-white text-xs sm:text-sm p-2 outline-none focus:border-neutral-900 transition-all" 
              />
            </div>

            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                {locale === 'es-ES' ? 'Escalera / Portal' : 'Stair / Gate'}
              </label>
              <input 
                type="text" 
                name="stair" 
                value={formData.stair} 
                onChange={handleInputChange} 
                placeholder="Ej: Esc. Izq"
                className="w-full rounded-lg border border-neutral-300 bg-white text-xs sm:text-sm p-2 outline-none focus:border-neutral-900 transition-all" 
              />
            </div>
          </div>

          {/* Ciudad y Código Postal (editable) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-neutral-700 mb-1">
                {locale === 'es-ES' ? 'Ciudad / Municipio' : 'City'} *
              </label>
              <input 
                type="text" 
                name="city" 
                value={formData.city} 
                onChange={handleInputChange} 
                placeholder="Madrid"
                className="w-full rounded-lg border border-neutral-300 bg-white text-xs sm:text-sm p-2.5 outline-none focus:border-neutral-900 transition-all" 
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-neutral-700">
                  {locale === 'es-ES' ? 'Código Postal' : 'Postal Code'} *
                </label>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-neutral-500 bg-neutral-100 px-1.5 py-0.5 rounded border border-neutral-200">
                  <svg className="w-2.5 h-2.5 text-neutral-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                  </svg>
                  {locale === 'es-ES' ? 'Bloqueado por buscador' : 'Locked by search'}
                </span>
              </div>
              <input 
                type="text" 
                name="postalCode" 
                value={formData.postalCode} 
                readOnly
                tabIndex={-1}
                placeholder={formData.postalCode ? formData.postalCode : (locale === 'es-ES' ? 'Se asigna al elegir calle...' : 'Set by address search...')}
                className="w-full rounded-lg border border-neutral-200 bg-neutral-100/80 text-neutral-700 font-medium text-xs sm:text-sm p-2.5 outline-none cursor-not-allowed select-none shadow-2xs font-mono" 
              />
              <p className="text-[11px] text-neutral-400 mt-1">
                {locale === 'es-ES'
                  ? '🔒 Vinculado automáticamente a la dirección del buscador para evitar fallos logísticos.'
                  : '🔒 Automatically locked to the address search to prevent delivery mismatches.'}
              </p>
            </div>
          </div>

          {/* Indicaciones para el repartidor */}
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              {locale === 'es-ES' ? 'Indicaciones adicionales para el repartidor' : 'Delivery Instructions'}
            </label>
            <input 
              type="text" 
              name="extraDetails" 
              value={formData.extraDetails} 
              onChange={handleInputChange} 
              placeholder={locale === 'es-ES' ? 'Ej: Dejar con el conserje, llamar al telefonillo...' : 'Optional notes...'}
              className="w-full rounded-lg border border-neutral-300 bg-white text-xs sm:text-sm p-2 outline-none focus:border-neutral-900 transition-all" 
            />
          </div>

          {/* Checkbox: Guardar como predeterminada */}
          <div className="pt-2 border-t border-neutral-100">
            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-neutral-50 border border-neutral-200/80 cursor-pointer hover:bg-neutral-100/60 transition-colors select-none">
              <input 
                type="checkbox" 
                name="isDefault" 
                checked={formData.isDefault || addresses.length === 0} 
                onChange={handleInputChange} 
                className="mt-0.5 h-4 w-4 rounded border-neutral-300 text-neutral-900 focus:ring-neutral-900 cursor-pointer" 
              />
              <div>
                <span className="text-xs font-bold text-neutral-900 block">
                  {locale === 'es-ES' ? 'Configurar como dirección predeterminada' : 'Set as default address'}
                </span>
                <span className="text-[11px] text-neutral-500 block mt-0.5 leading-tight">
                  {locale === 'es-ES' 
                    ? 'Esta dirección se guardará en "Mis Direcciones" y se seleccionará automáticamente en tus próximas compras.' 
                    : 'This address will be saved in "My Addresses" and selected automatically for future purchases.'}
                </span>
              </div>
            </label>
          </div>

          {/* Botones de acción */}
          <div className="pt-2 flex items-center justify-end gap-3">
            {addresses.length > 0 && (
              <button 
                type="button" 
                onClick={() => setIsAdding(false)} 
                disabled={isSaving}
                className="px-4 py-2.5 rounded-lg text-xs font-semibold text-neutral-700 hover:bg-neutral-100 transition-colors cursor-pointer"
              >
                {locale === 'es-ES' ? 'Volver a mis direcciones' : 'Back to my addresses'}
              </button>
            )}

            <button 
              type="button" 
              onClick={handleSaveNew}
              disabled={isSaving}
              className="px-6 py-2.5 bg-neutral-900 hover:bg-black text-white text-xs sm:text-sm font-bold rounded-lg shadow-sm transition-all disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
            >
              {isSaving ? (
                <>
                  <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span>{locale === 'es-ES' ? 'Guardando en Firestore...' : 'Saving to Firestore...'}</span>
                </>
              ) : (
                <span>{locale === 'es-ES' ? 'Guardar y usar esta dirección' : 'Save and use this address'}</span>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
