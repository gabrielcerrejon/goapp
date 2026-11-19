"use client";

import { useState, useEffect, useRef } from "react";
import useI18n from "@/hooks/useI18n";

export default function GoogleAddressAutocomplete({ value, onChange, onSelectAddress }) {
  const { locale } = useI18n();
  const [query, setQuery] = useState(value || "");
  const [predictions, setPredictions] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [provider, setProvider] = useState("google");
  const containerRef = useRef(null);
  const debounceRef = useRef(null);

  useEffect(() => {
    setQuery(value || "");
  }, [value]);

  // Click outside listener para cerrar el desplegable
  useEffect(() => {
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleInputChange = (e) => {
    const text = e.target.value;
    setQuery(text);
    onChange(text);

    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (text.trim().length < 3) {
      setPredictions([]);
      setIsOpen(false);
      return;
    }

    debounceRef.current = setTimeout(async () => {
      setIsLoading(true);
      try {
        const res = await fetch(`/api/address/autocomplete?q=${encodeURIComponent(text.trim())}`);
        if (res.ok) {
          const data = await res.json();
          setPredictions(data.predictions || []);
          setProvider(data.provider || "google");
          setIsOpen((data.predictions || []).length > 0);
        }
      } catch (err) {
        console.warn("[AddressAutocomplete] Fetch error:", err);
      } finally {
        setIsLoading(false);
      }
    }, 280);
  };

  const handleSelectPrediction = async (item) => {
    setIsOpen(false);
    setIsLoading(true);

    let addressDetails = item.details;

    // Si viene de Google Places y tiene placeId pero no detalles completos
    if (item.source === "google" && item.placeId && (!addressDetails || !addressDetails.city)) {
      try {
        const res = await fetch(`/api/address/details?placeId=${encodeURIComponent(item.placeId)}`);
        if (res.ok) {
          const data = await res.json();
          if (data.details) {
            addressDetails = data.details;
          }
        }
      } catch (e) {
        console.warn("[AddressAutocomplete] Place details error:", e);
      }
    }

    const selectedStreet = addressDetails?.street || item.mainText || item.description;
    setQuery(selectedStreet);
    onChange(selectedStreet);

    if (onSelectAddress) {
      onSelectAddress({
        street: selectedStreet,
        city: addressDetails?.city || "",
        postalCode: addressDetails?.postalCode || "",
        province: addressDetails?.province || "",
        country: addressDetails?.country || "España",
      });
    }

    setIsLoading(false);
  };

  const handleClear = () => {
    setQuery("");
    onChange("");
    setPredictions([]);
    setIsOpen(false);
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative">
        {/* Icono de búsqueda / Google Pin */}
        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-neutral-400">
          <svg className="w-5 h-5 text-neutral-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.242-4.243a8 8 0 1111.314 0z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        </div>

        <input
          type="text"
          value={query}
          onChange={handleInputChange}
          onFocus={() => {
            if (predictions.length > 0) setIsOpen(true);
          }}
          placeholder={
            locale === "es-ES"
              ? "Empieza a escribir tu calle, número o avenida..."
              : locale === "fr-FR"
              ? "Commencez à taper votre rue, numéro ou avenue..."
              : "Start typing your street name, number or avenue..."
          }
          className="w-full pl-11 pr-20 py-2.5 rounded-xl border border-neutral-300 bg-white text-sm text-neutral-900 placeholder-neutral-400 focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900 outline-none transition-all shadow-2xs"
          required
        />

        {/* Indicadores derechos: Spinner, Clear & Provider Badge */}
        <div className="absolute inset-y-0 right-0 pr-3 flex items-center gap-1.5">
          {isLoading && (
            <svg className="animate-spin h-4 w-4 text-neutral-500" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          )}

          {query && !isLoading && (
            <button
              type="button"
              onClick={handleClear}
              className="text-neutral-400 hover:text-neutral-600 p-0.5 rounded-full hover:bg-neutral-100 transition-colors"
              title="Borrar"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          )}

          <span className="text-[10px] font-semibold tracking-wider text-neutral-400 bg-neutral-100 px-1.5 py-0.5 rounded-md uppercase">
            Auto
          </span>
        </div>
      </div>

      {/* Menú Desplegable con Sugerencias */}
      {isOpen && predictions.length > 0 && (
        <div className="absolute z-50 left-0 right-0 mt-1.5 bg-white border border-neutral-200 rounded-2xl shadow-xl overflow-hidden animate-in fade-in-50 zoom-in-95 duration-150">
          <div className="px-3.5 py-2 bg-neutral-50 border-b border-neutral-100 flex items-center justify-between text-xs text-neutral-500">
            <span className="font-semibold text-neutral-700">
              {locale === "es-ES" ? "Sugerencias de direcciones encontradas:" : "Suggested addresses found:"}
            </span>
            <span className="text-[10px] text-neutral-400 font-mono">
              {provider === "google" ? "Google Places API" : "Geolocalización Directa"}
            </span>
          </div>

          <ul className="max-h-60 overflow-y-auto divide-y divide-neutral-100 py-1">
            {predictions.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => handleSelectPrediction(item)}
                  className="w-full text-left px-4 py-2.5 hover:bg-neutral-50 flex items-start gap-3 transition-colors cursor-pointer group"
                >
                  <div className="w-5 h-5 mt-0.5 rounded-md bg-neutral-100 flex items-center justify-center text-neutral-500 flex-shrink-0 group-hover:bg-neutral-900 group-hover:text-white transition-colors">
                    📍
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-neutral-900 truncate">
                      {item.mainText}
                    </p>
                    {item.secondaryText && (
                      <p className="text-xs text-neutral-500 truncate mt-0.5">
                        {item.secondaryText}
                      </p>
                    )}
                  </div>
                </button>
              </li>
            ))}
          </ul>

          <div className="p-2.5 bg-neutral-50/80 border-t border-neutral-100 text-center">
            <p className="text-[11px] text-neutral-400">
              {locale === "es-ES"
                ? "Selecciona tu dirección para autocompletar ciudad, código postal y provincia."
                : "Select your address to autofill city, postal code and province."}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
