// components/storefront/PickupPointSelector.jsx
"use client";

import React, { useState, useEffect, useMemo } from "react";
import { getPickupPoints } from "@/services/shipping";
import { useCurrency } from "@/contexts/CurrencyContext";
import useI18n from "@/hooks/useI18n";

function safeFormatOpeningHours(val) {
  if (!val) return null;
  if (typeof val === 'string') return val;
  if (typeof val === 'object') {
    if (Array.isArray(val)) {
      return val.filter(Boolean).map(String).join(', ') || null;
    }
    const dayNames = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
    const entries = Object.entries(val);
    if (entries.length === 0) return null;
    const allStr = entries.map(([_, v]) => (Array.isArray(v) ? v.join(' ') : String(v || ''))).join(' ');
    if (allStr.toLowerCase().includes('24h') || allStr.includes('00:00-24:00') || allStr.toLowerCase().includes('24/7')) {
      return 'Abierto 24 horas (L-D)';
    }
    const jsDay = new Date().getDay();
    const todayIdx = jsDay === 0 ? 6 : jsDay - 1;
    const todayRaw = val[todayIdx] || val[String(todayIdx)] || val[jsDay] || val[String(jsDay)];
    if (todayRaw) {
      const todayText = Array.isArray(todayRaw) ? todayRaw.join(', ') : String(todayRaw);
      return `Hoy: ${todayText}`;
    }
    return entries.slice(0, 3).map(([k, v]) => `${dayNames[k] || k}: ${Array.isArray(v) ? v.join(', ') : v}`).join(' | ');
  }
  return String(val);
}

export default function PickupPointSelector({
  selectedPoint = null,
  onSelectPoint = () => {},
  initialPostalCode = "",
}) {
  const { formatCurrency } = useCurrency();
  const { t, locale } = useI18n();

  const [searchQuery, setSearchQuery] = useState(initialPostalCode || "");
  const [points, setPoints] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [isChanging, setIsChanging] = useState(!selectedPoint);
  const [filterType, setFilterType] = useState("all"); // 'all' | 'locker' | 'pudo'

  // Update input and trigger search when initialPostalCode changes (e.g. from address selector)
  useEffect(() => {
    if (initialPostalCode) {
      setSearchQuery(initialPostalCode);
      searchPoints(initialPostalCode);
    }
  }, [initialPostalCode]);

  const searchPoints = async (query) => {
    const clean = String(query || "").trim();
    if (!clean || clean.length < 3) {
      setError(
        locale === "es-ES"
          ? "Introduce un código postal (ej. 28013) o una ciudad."
          : locale === "fr-FR"
          ? "Entrez un code postal (ex. 75001) ou une ville."
          : "Enter a postal code (e.g. 28013) or a city."
      );
      return;
    }

    setIsLoading(true);
    setError(null);

    // If query is digits, search by postal code, else search by city
    const isZip = /^\d{4,5}$/.test(clean);
    const postalCode = isZip ? clean : "";
    const city = !isZip ? clean : "";

    try {
      const results = await getPickupPoints(postalCode, "ES", city);
      setPoints(results || []);

      if (!results || results.length === 0) {
        setError(
          locale === "es-ES"
            ? "No se encontraron taquillas o puntos InPost en esta zona. Prueba con otro código postal o municipio cercano."
            : locale === "fr-FR"
            ? "Aucun locker ou point relais InPost trouvé dans cette zone."
            : "No InPost lockers or pickup points found in this area."
        );
      }
    } catch (err) {
      console.error("Error buscando puntos de entrega InPost:", err);
      setError(
        locale === "es-ES"
          ? "No se pudieron conectar los puntos de InPost. Inténtalo de nuevo."
          : locale === "fr-FR"
          ? "Impossible de charger les points InPost."
          : "Could not load InPost pickup points."
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelect = (point) => {
    onSelectPoint(point);
    setIsChanging(false);
  };

  // Filtered points by type
  const filteredPoints = useMemo(() => {
    if (filterType === "locker") {
      return points.filter((p) => p.type === "locker");
    }
    if (filterType === "pudo") {
      return points.filter((p) => p.type === "pudo");
    }
    return points;
  }, [points, filterType]);

  const lockersCount = points.filter((p) => p.type === "locker").length;
  const pudoCount = points.filter((p) => p.type === "pudo").length;

  return (
    <div className="bg-neutral-50/80 border border-neutral-200 rounded-xl p-4 sm:p-5 space-y-4">
      {/* Header */}
      <div className="flex items-start sm:items-center justify-between pb-3 border-b border-neutral-200/80 gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-xs sm:text-sm font-bold text-neutral-900 flex items-center gap-1.5">
              <span>📍</span>{" "}
              {locale === "es-ES"
                ? "Punto de Recogida / Locker InPost 24/7"
                : locale === "fr-FR"
                ? "Point Relais / Locker InPost 24/7"
                : "Pickup Point / InPost Locker 24/7"}
            </h3>
            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-900 border border-amber-300">
              Red Oficial InPost
            </span>
          </div>
          <p className="text-[11px] sm:text-xs text-neutral-500 mt-0.5">
            {locale === "es-ES"
              ? "Recoge tu pedido sin esperas en taquillas automáticas 24h o comercios de barrio colaboradores."
              : locale === "fr-FR"
              ? "Retirez votre commande sans attente en casiers automatiques 24/7 ou commerces de proximité."
              : "Collect your order without waiting in 24/7 smart lockers or local partner shops."}
          </p>
        </div>
        <span className="text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 px-2 py-0.5 rounded shrink-0">
          {locale === "es-ES" ? "Tarifa" : locale === "fr-FR" ? "Tarif" : "Rate"} {formatCurrency(389)}
        </span>
      </div>

      {/* Vista de Punto Seleccionado */}
      {selectedPoint && !isChanging ? (
        <div className="p-4 bg-white border border-neutral-300 rounded-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xs">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
              <span className="text-xs font-bold text-neutral-900">
                {locale === "es-ES"
                  ? "Punto Seleccionado:"
                  : locale === "fr-FR"
                  ? "Point Sélectionné :"
                  : "Selected Point:"}
              </span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded border font-semibold ${
                  selectedPoint.type === "locker"
                    ? "bg-amber-50 text-amber-900 border-amber-300"
                    : "bg-blue-50 text-blue-900 border-blue-300"
                }`}
              >
                {selectedPoint.badge || (selectedPoint.type === "locker" ? "Taquilla 24/7" : "Punto Pack")}
              </span>
              {selectedPoint.pointId && (
                <span className="text-[10px] text-neutral-400 font-mono">
                  ID: {selectedPoint.pointId}
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm font-bold text-neutral-900 truncate">
              {selectedPoint.pointName}
            </p>
            <p className="text-xs text-neutral-600">
              {selectedPoint.pointAddress}, {selectedPoint.pointPostalCode} {selectedPoint.pointCity}
            </p>
            {safeFormatOpeningHours(selectedPoint.openingHours) && (
              <p className="text-[11px] text-neutral-500 italic">
                {locale === "es-ES" ? "Horario:" : locale === "fr-FR" ? "Horaires :" : "Hours:"}{" "}
                {safeFormatOpeningHours(selectedPoint.openingHours)}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsChanging(true)}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-neutral-800 bg-neutral-100 hover:bg-neutral-200 border border-neutral-300 transition-colors shrink-0 shadow-2xs"
          >
            {locale === "es-ES"
              ? "Cambiar Taquilla"
              : locale === "fr-FR"
              ? "Changer de Locker"
              : "Change Locker"}
          </button>
        </div>
      ) : (
        /* Buscador y listado de taquillas con datos reales */
        <div className="space-y-3">
          {/* Barra de búsqueda */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), searchPoints(searchQuery))}
                placeholder={
                  locale === "es-ES"
                    ? "Código postal o ciudad (ej. 28013, Madrid, 08001)..."
                    : locale === "fr-FR"
                    ? "Code postal ou ville (ex. 75001, Paris)..."
                    : "Postal code or city (e.g. 28013, Madrid)..."
                }
                className="w-full rounded-lg border-neutral-300 shadow-2xs focus:border-neutral-900 focus:ring-1 focus:ring-neutral-900 text-xs p-2.5 border bg-white text-neutral-900 placeholder:text-neutral-400"
              />
            </div>
            <button
              type="button"
              onClick={() => searchPoints(searchQuery)}
              disabled={isLoading}
              className="px-4 py-2.5 bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold rounded-lg transition-colors disabled:opacity-50 shrink-0 flex items-center gap-1.5"
            >
              {isLoading ? (
                <>
                  <svg className="animate-spin h-3.5 w-3.5 text-white" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  <span>{locale === "es-ES" ? "Buscando..." : locale === "fr-FR" ? "Recherche..." : "Searching..."}</span>
                </>
              ) : (
                <span>{locale === "es-ES" ? "Buscar" : locale === "fr-FR" ? "Rechercher" : "Search"}</span>
              )}
            </button>
          </div>

          {/* Filtros rápidos: Todas | Taquillas | Puntos Pack */}
          {points.length > 0 && (
            <div className="flex items-center justify-between flex-wrap gap-2 pt-1 border-t border-neutral-200">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setFilterType("all")}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all ${
                    filterType === "all"
                      ? "bg-neutral-900 text-white shadow-2xs"
                      : "bg-white text-neutral-600 hover:bg-neutral-100 border border-neutral-200"
                  }`}
                >
                  {locale === "es-ES" ? "Todos" : "All"} ({points.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterType("locker")}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all flex items-center gap-1 ${
                    filterType === "locker"
                      ? "bg-amber-600 text-white shadow-2xs"
                      : "bg-white text-neutral-600 hover:bg-neutral-100 border border-neutral-200"
                  }`}
                >
                  <span>📦</span> Taquillas 24/7 ({lockersCount})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterType("pudo")}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all flex items-center gap-1 ${
                    filterType === "pudo"
                      ? "bg-blue-600 text-white shadow-2xs"
                      : "bg-white text-neutral-600 hover:bg-neutral-100 border border-neutral-200"
                  }`}
                >
                  <span>🏪</span> Puntos Pack ({pudoCount})
                </button>
              </div>

              <span className="text-[10px] text-neutral-500 font-medium">
                {locale === "es-ES" ? "Puntos oficiales encontrados" : "Official points found"}
              </span>
            </div>
          )}

          {error && (
            <p className="text-xs text-rose-700 bg-rose-50 p-2.5 rounded-lg border border-rose-200">
              {error}
            </p>
          )}

          {/* Listado de resultados */}
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {filteredPoints.map((point) => {
              const isCurrent = selectedPoint?.pointId === point.pointId;
              const isLocker = point.type === "locker";

              return (
                <div
                  key={point.pointId}
                  onClick={() => handleSelect(point)}
                  className={`p-3 rounded-lg border text-xs cursor-pointer transition-all flex items-start justify-between gap-3 ${
                    isCurrent
                      ? "bg-white border-neutral-900 ring-2 ring-neutral-900 shadow-2xs"
                      : "bg-white border-neutral-200 hover:border-neutral-400 hover:bg-neutral-50/60"
                  }`}
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-sm">{isLocker ? "📦" : "🏪"}</span>
                      <p className="font-bold text-neutral-900 leading-snug">{point.pointName}</p>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-semibold border ${
                          isLocker
                            ? "bg-amber-50 text-amber-900 border-amber-300"
                            : "bg-blue-50 text-blue-900 border-blue-300"
                        }`}
                      >
                        {point.badge || (isLocker ? "Taquilla 24/7" : "Punto Pack")}
                      </span>
                    </div>

                    <p className="text-neutral-700 font-medium truncate">
                      {point.pointAddress}
                    </p>
                    <p className="text-neutral-500 text-[11px]">
                      {point.pointPostalCode} {point.pointCity}
                    </p>

                    {safeFormatOpeningHours(point.openingHours) && (
                      <p className="text-[11px] text-neutral-500 italic pt-0.5 border-t border-neutral-100">
                        🕒 {safeFormatOpeningHours(point.openingHours)}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSelect(point);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 ${
                      isCurrent
                        ? "bg-neutral-900 text-white shadow-xs"
                        : "bg-neutral-100 hover:bg-neutral-900 hover:text-white text-neutral-800 border border-neutral-200"
                    }`}
                  >
                    {isCurrent
                      ? locale === "es-ES"
                        ? "✓ Elegido"
                        : locale === "fr-FR"
                        ? "✓ Choisi"
                        : "✓ Selected"
                      : locale === "es-ES"
                      ? "Elegir"
                      : locale === "fr-FR"
                      ? "Choisir"
                      : "Select"}
                  </button>
                </div>
              );
            })}
          </div>

          {selectedPoint && isChanging && (
            <div className="text-right pt-1">
              <button
                type="button"
                onClick={() => setIsChanging(false)}
                className="text-xs text-neutral-500 hover:text-neutral-900 underline"
              >
                {locale === "es-ES"
                  ? "Cancelar y mantener punto elegido"
                  : locale === "fr-FR"
                  ? "Annuler et conserver le point choisi"
                  : "Cancel and keep selected point"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
