"use client";

import { useState } from "react";
import useI18n from "@/hooks/useI18n";
import GoogleAddressAutocomplete from "./GoogleAddressAutocomplete";

export default function AddressForm({ address, onSubmit, onCancel }) {
  const { locale } = useI18n();
  const [formData, setFormData] = useState({
    name: address?.name || "",
    phone: address?.phone || "",
    street: address?.street || "",
    floor: address?.floor || "",
    door: address?.door || "",
    stair: address?.stair || "",
    intercom: address?.intercom || "",
    extraDetails: address?.extraDetails || "",
    city: address?.city || "",
    postalCode: address?.postalCode || "",
    province: address?.province || "",
    country: address?.country || "España",
    isDefault: address?.isDefault || false,
  });

  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await onSubmit(formData);
    } finally {
      setIsSaving(false);
    }
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    if (name === "postalCode") return; // Código postal bloqueado para evitar incongruencias
    setFormData(prev => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value
    }));
  };

  const handleAddressSelect = ({ street, city, postalCode, province, country }) => {
    setFormData(prev => ({
      ...prev,
      street: street || prev.street,
      city: city || prev.city,
      postalCode: postalCode || prev.postalCode,
      province: province || prev.province,
      country: country || prev.country || "España",
    }));
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 bg-white p-4 sm:p-6 md:p-8 rounded-2xl sm:rounded-3xl border border-neutral-200/90 shadow-sm w-full max-w-2xl">
      <div className="border-b border-neutral-100 pb-4">
        <h2 className="text-xl md:text-2xl font-bold text-neutral-900 tracking-tight">
          {address 
            ? (locale === "es-ES" ? "Editar Dirección de Envío" : locale === "fr-FR" ? "Modifier l'Adresse" : "Edit Address") 
            : (locale === "es-ES" ? "Nueva Dirección de Envío" : locale === "fr-FR" ? "Nouvelle Adresse" : "New Shipping Address")}
        </h2>
        <p className="text-xs md:text-sm text-neutral-500 mt-1">
          {locale === "es-ES"
            ? "Usa el buscador para localizar tu calle y añade los detalles de tu vivienda a continuación."
            : "Use the search engine to locate your street and add your apartment details below."}
        </p>
      </div>

      {/* APARTADO 1: BÚSQUEDA Y DIRECCIÓN PRINCIPAL */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <span className="w-6 h-6 rounded-lg bg-neutral-100 flex items-center justify-center text-xs text-neutral-700 font-bold">
            1
          </span>
          <h3 className="text-sm font-bold uppercase tracking-wider text-neutral-800">
            {locale === "es-ES" ? "Búsqueda y Dirección Principal" : "Street Address & Location"}
          </h3>
        </div>

        <div>
          <label className="block text-xs font-semibold text-neutral-700 uppercase tracking-wider mb-1.5">
            {locale === "es-ES" ? "Buscador de Calle y Número" : "Street and Number Search"}
          </label>
          <GoogleAddressAutocomplete
            value={formData.street}
            onChange={(val) => setFormData(prev => ({ ...prev, street: val }))}
            onSelectAddress={handleAddressSelect}
          />
        </div>

        {/* Campos Estructurados Autocompletados */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div>
            <label className="block text-xs font-semibold text-neutral-600 mb-1">
              {locale === "es-ES" ? "Ciudad / Municipio" : "City"} *
            </label>
            <input 
              required 
              type="text" 
              name="city" 
              value={formData.city} 
              onChange={handleChange} 
              placeholder="Madrid"
              className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 bg-neutral-50/60 text-sm focus:bg-white focus:border-neutral-900 outline-none transition-all shadow-2xs" 
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold text-neutral-600">
                {locale === "es-ES" ? "Código Postal" : "Postal Code"} *
              </label>
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-neutral-500 bg-neutral-100 px-1.5 py-0.5 rounded border border-neutral-200">
                <svg className="w-2.5 h-2.5 text-neutral-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
                {locale === "es-ES" ? "Bloqueado por buscador" : "Locked by search"}
              </span>
            </div>
            <input 
              required 
              type="text" 
              name="postalCode" 
              value={formData.postalCode} 
              readOnly
              tabIndex={-1}
              placeholder={formData.postalCode ? formData.postalCode : (locale === "es-ES" ? "Se asigna al elegir calle..." : "Set by address search...")}
              className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-200 bg-neutral-100/80 text-neutral-700 font-medium text-sm outline-none cursor-not-allowed select-none shadow-2xs" 
            />
            <p className="text-[11px] text-neutral-400 mt-1">
              {locale === "es-ES" 
                ? "🔒 Vinculado automáticamente a la dirección del buscador para evitar fallos logísticos." 
                : "🔒 Automatically locked to the address search to prevent delivery mismatches."}
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-600 mb-1">
              {locale === "es-ES" ? "Provincia / Región" : "Province / Region"} *
            </label>
            <input 
              required 
              type="text" 
              name="province" 
              value={formData.province} 
              onChange={handleChange} 
              placeholder="Madrid"
              className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 bg-neutral-50/60 text-sm focus:bg-white focus:border-neutral-900 outline-none transition-all shadow-2xs" 
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-600 mb-1">
              {locale === "es-ES" ? "País" : "Country"} *
            </label>
            <input 
              required 
              type="text" 
              name="country" 
              value={formData.country} 
              onChange={handleChange} 
              placeholder="España"
              className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 bg-neutral-50/60 text-sm focus:bg-white focus:border-neutral-900 outline-none transition-all shadow-2xs" 
            />
          </div>
        </div>
      </div>

      {/* APARTADO 2: DETALLES DE LA VIVIENDA (PISO, PUERTA, ESCALERA) */}
      <div className="pt-4 border-t border-neutral-100 space-y-4">
        <div className="flex items-center gap-2">
          <span className="w-6 h-6 rounded-lg bg-neutral-100 flex items-center justify-center text-xs text-neutral-700 font-bold">
            2
          </span>
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-neutral-800">
              {locale === "es-ES" ? "Detalles de la Vivienda y Acceso" : "Apartment & Building Details"}
            </h3>
            <p className="text-xs text-neutral-500">
              {locale === "es-ES" 
                ? "Especifica los datos del inmueble para que el mensajero llegue directo a tu puerta." 
                : "Specify your apartment, door and building details for accurate doorstep delivery."}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              {locale === "es-ES" ? "Piso / Planta" : "Floor"}
            </label>
            <input 
              type="text" 
              name="floor" 
              value={formData.floor} 
              onChange={handleChange} 
              placeholder={locale === "es-ES" ? "Ej: 3º / Bajo / Ático" : "3rd / Ground"}
              className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 bg-white text-sm focus:border-neutral-900 outline-none transition-all shadow-2xs" 
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              {locale === "es-ES" ? "Puerta / Bloque" : "Door / Unit"}
            </label>
            <input 
              type="text" 
              name="door" 
              value={formData.door} 
              onChange={handleChange} 
              placeholder={locale === "es-ES" ? "Ej: B / Puerta 2" : "Apt B"}
              className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 bg-white text-sm focus:border-neutral-900 outline-none transition-all shadow-2xs" 
            />
          </div>

          <div className="col-span-2 sm:col-span-1">
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              {locale === "es-ES" ? "Escalera / Portal" : "Stair / Gate"}
            </label>
            <input 
              type="text" 
              name="stair" 
              value={formData.stair} 
              onChange={handleChange} 
              placeholder={locale === "es-ES" ? "Ej: Esc. Izq / Portal 4" : "Gate 2"}
              className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 bg-white text-sm focus:border-neutral-900 outline-none transition-all shadow-2xs" 
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-neutral-700 mb-1">
            {locale === "es-ES" ? "Indicaciones adicionales para el repartidor" : "Delivery Instructions"}
          </label>
          <textarea 
            rows={2}
            name="extraDetails" 
            value={formData.extraDetails} 
            onChange={handleChange} 
            placeholder={locale === "es-ES" ? "Ej: Dejar con el conserje si no estoy en casa, llamar al telefonillo 302..." : "Leave with doorman if unavailable..."}
            className="w-full px-3.5 py-2 rounded-xl border border-neutral-300 bg-white text-sm focus:border-neutral-900 outline-none transition-all shadow-2xs resize-none" 
          />
        </div>
      </div>

      {/* APARTADO 3: CONTACTO Y DESTINATARIO */}
      <div className="pt-4 border-t border-neutral-100 space-y-4">
        <div className="flex items-center gap-2">
          <span className="w-6 h-6 rounded-lg bg-neutral-100 flex items-center justify-center text-xs text-neutral-700 font-bold">
            3
          </span>
          <h3 className="text-sm font-bold uppercase tracking-wider text-neutral-800">
            {locale === "es-ES" ? "Datos del Destinatario" : "Recipient Information"}
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              {locale === "es-ES" ? "Nombre y Apellidos" : "Full Name"} *
            </label>
            <input 
              required 
              type="text" 
              name="name" 
              value={formData.name} 
              onChange={handleChange} 
              placeholder="Carlos Gómez"
              className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 bg-white text-sm focus:border-neutral-900 outline-none transition-all shadow-2xs" 
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-neutral-700 mb-1">
              {locale === "es-ES" ? "Teléfono de Contacto" : "Phone Number"} *
            </label>
            <input 
              required 
              type="tel" 
              name="phone" 
              value={formData.phone} 
              onChange={handleChange} 
              placeholder="+34 600 000 000"
              className="w-full px-3.5 py-2.5 rounded-xl border border-neutral-300 bg-white text-sm focus:border-neutral-900 outline-none transition-all shadow-2xs" 
            />
          </div>
        </div>

        <div className="flex items-center gap-2.5 pt-2">
          <input 
            type="checkbox" 
            name="isDefault" 
            id="isDefault" 
            checked={formData.isDefault} 
            onChange={handleChange} 
            className="h-4 w-4 rounded-md border-neutral-300 text-neutral-900 focus:ring-neutral-900 cursor-pointer" 
          />
          <label htmlFor="isDefault" className="text-sm font-medium text-neutral-700 cursor-pointer select-none">
            {locale === "es-ES" ? "Establecer como dirección de entrega predeterminada" : "Set as default shipping address"}
          </label>
        </div>
      </div>

      {/* BOTONES DE ACCIÓN */}
      <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3 pt-6 border-t border-neutral-100">
        <button 
          type="button" 
          onClick={onCancel} 
          disabled={isSaving}
          className="w-full sm:w-auto px-5 py-2.5 text-sm font-semibold text-neutral-700 hover:bg-neutral-100 rounded-xl transition-colors disabled:opacity-50 text-center cursor-pointer"
        >
          {locale === "es-ES" ? "Cancelar" : "Cancel"}
        </button>
        <button 
          type="submit" 
          disabled={isSaving}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-2.5 text-sm font-semibold text-white bg-neutral-900 hover:bg-black rounded-xl shadow-md transition-all active:scale-98 disabled:opacity-50 cursor-pointer"
        >
          {isSaving ? (
            <>
              <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              {locale === "es-ES" ? "Guardando..." : "Saving..."}
            </>
          ) : (
            locale === "es-ES" ? "Guardar Dirección" : "Save Address"
          )}
        </button>
      </div>
    </form>
  );
}
