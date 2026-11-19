"use client";

import React, { useState, useEffect } from "react";
import { getPickupPoints } from "@/services/shipping";

function formatOpeningHours(val) {
  if (!val) return null;
  if (typeof val === "string") return val;
  if (typeof val === "object") {
    if (Array.isArray(val)) {
      return val.filter(Boolean).map(String).join(", ") || null;
    }
    const dayNames = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
    const entries = Object.entries(val);
    if (entries.length === 0) return null;
    const allStr = entries.map(([_, v]) => (Array.isArray(v) ? v.join(" ") : String(v || ""))).join(" ");
    if (allStr.toLowerCase().includes("24h") || allStr.includes("00:00-24:00") || allStr.toLowerCase().includes("24/7")) {
      return "Abierto 24 horas (Lunes a Domingo)";
    }
    const jsDay = new Date().getDay();
    const todayRaw = val[jsDay] || val[String(jsDay)];
    if (todayRaw) {
      const todayText = Array.isArray(todayRaw) ? todayRaw.join(", ") : String(todayRaw);
      return `Hoy: ${todayText}`;
    }
    return entries.slice(0, 3).map(([k, v]) => `${dayNames[k] || k}: ${Array.isArray(v) ? v.join(", ") : v}`).join(" | ");
  }
  return String(val);
}

export default function DropOffPointFinder({
  initialPostalCode = "",
  carrier = "Sendcloud",
}) {
  const [postalCode, setPostalCode] = useState(initialPostalCode || "");
  const [points, setPoints] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchError, setSearchError] = useState("");

  const handleSearch = async (e, customZip = null) => {
    if (e && e.preventDefault) e.preventDefault();
    const zipToSearch = customZip !== null ? customZip : postalCode;
    const cleanZip = String(zipToSearch || "").trim().replace(/[^0-9a-zA-Z]/g, "").slice(0, 8);
    if (!cleanZip || cleanZip.length < 4) {
      setSearchError("Introduce un código postal válido (ej. 28013).");
      return;
    }

    setIsLoading(true);
    setSearchError("");
    setHasSearched(true);

    try {
      const results = await getPickupPoints(cleanZip, "ES");
      setPoints(Array.isArray(results) ? results.slice(0, 8) : []);
    } catch (err) {
      console.warn("[DropOffPointFinder] Error consultando puntos:", err);
      setSearchError("No se pudieron cargar los puntos en este momento. Puedes depositar el paquete en cualquier oficina o punto de la red.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const rawZip = String(initialPostalCode || "").trim();
    if (rawZip && rawZip.length >= 4) {
      setPostalCode(rawZip);
      handleSearch(null, rawZip);
    }
  }, [initialPostalCode]);

  return (
    <div className="space-y-6 pt-2">
      {/* Grid: Tutorial a la izquierda y Buscador a la derecha */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* BLOQUE 1: TUTORIAL DE CÓMO Y DÓNDE ENVIARLO */}
        <div className="p-5 sm:p-6 rounded-2xl bg-neutral-50 border border-neutral-200 space-y-4">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-neutral-900" />
            <h4 className="text-xs font-bold text-neutral-900 uppercase tracking-wider">
              Instrucciones Oficiales de Envío
            </h4>
          </div>

          <div className="space-y-3.5 text-xs text-neutral-700">
            <div className="flex items-start gap-3">
              <span className="flex items-center justify-center w-5 h-5 rounded-full bg-neutral-900 text-white font-mono font-bold text-[10px] shrink-0 mt-0.5">
                1
              </span>
              <div>
                <p className="font-bold text-neutral-900">Prepara y protege las prendas</p>
                <p className="text-neutral-500 mt-0.5 leading-relaxed">
                  Coloca las prendas dobladas dentro de su embalaje protector original con sus precintos y etiquetas intactas, y ciérralo con cinta adhesiva.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <span className="flex items-center justify-center w-5 h-5 rounded-full bg-neutral-900 text-white font-mono font-bold text-[10px] shrink-0 mt-0.5">
                2
              </span>
              <div>
                <p className="font-bold text-neutral-900">Imprime y pega la etiqueta oficial</p>
                <p className="text-neutral-500 mt-0.5 leading-relaxed">
                  Descarga el PDF de la etiqueta generada, imprímela en folio DIN A4 y pégala de forma lisa en el exterior del paquete sin cubrir los códigos de barras.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <span className="flex items-center justify-center w-5 h-5 rounded-full bg-neutral-900 text-white font-mono font-bold text-[10px] shrink-0 mt-0.5">
                3
              </span>
              <div>
                <p className="font-bold text-neutral-900">Deposita en el punto antes de 5 días hábiles</p>
                <p className="text-neutral-500 mt-0.5 leading-relaxed">
                  Lleva el paquete al punto de entrega oficial más cercano ({carrier}) antes de que expire el plazo. Solicita siempre el resguardo o comprobante de depósito.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* BLOQUE 2: BUSCADOR DE PUNTOS DE ENTREGA POR CÓDIGO POSTAL */}
        <div className="p-5 sm:p-6 rounded-2xl bg-neutral-50 border border-neutral-200 space-y-4 flex flex-col">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-blue-600" />
              <h4 className="text-xs font-bold text-neutral-900 uppercase tracking-wider">
                Buscador de Puntos de Entrega Cercanos
              </h4>
            </div>
            <span className="text-[11px] text-neutral-400 font-mono">Red {carrier}</span>
          </div>

          <form onSubmit={handleSearch} className="flex gap-2">
            <input
              type="text"
              value={postalCode}
              onChange={(e) => setPostalCode(e.target.value)}
              placeholder="Código postal (ej. 28013)"
              className="flex-1 px-3.5 py-2 text-xs rounded-xl border border-neutral-300 bg-white text-neutral-900 focus:outline-none focus:ring-2 focus:ring-neutral-900"
            />
            <button
              type="submit"
              disabled={isLoading}
              className="px-4 py-2 text-xs font-bold rounded-xl bg-neutral-900 hover:bg-black text-white transition-all shadow-xs cursor-pointer disabled:opacity-50"
            >
              {isLoading ? "Buscando..." : "Buscar"}
            </button>
          </form>

          {searchError && (
            <p className="text-[11px] text-rose-600 font-medium">{searchError}</p>
          )}

          {/* Listado de Puntos Encontrados */}
          <div className="flex-1 overflow-y-auto max-h-56 space-y-2 pr-1">
            {isLoading ? (
              <p className="text-xs text-neutral-500 py-4 text-center">Consultando puntos de entrega oficiales en la red...</p>
            ) : points.length > 0 ? (
              points.map((pt, idx) => {
                const name = pt.pointName || pt.name || pt.company_name || `Punto de Entrega #${idx + 1}`;
                const address = pt.pointAddress || [pt.street, pt.house_number].filter(Boolean).join(" ") || pt.address || "";
                const zipCity = [pt.pointPostalCode || pt.postal_code, pt.pointCity || pt.city].filter(Boolean).join(" ");
                const distanceStr = pt.distanceKm || (pt.distanceMeters ? `${(pt.distanceMeters / 1000).toFixed(1)} km` : (pt.distance != null ? `${(pt.distance / 1000).toFixed(1)} km` : null));
                const badge = pt.badge || (pt.type === 'locker' ? 'Taquilla 24h' : 'Punto de entrega');
                const hours = pt.openingHours || formatOpeningHours(pt.formatted_opening_times || pt.opening_hours);

                return (
                  <div
                    key={pt.pointId || pt.id || pt.code || idx}
                    className="p-3.5 rounded-xl bg-white border border-neutral-200 text-xs space-y-1.5 hover:border-neutral-300 transition-colors shadow-2xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="font-bold text-neutral-900 truncate">{name}</span>
                        {badge && (
                          <span className="text-[9px] font-semibold uppercase tracking-wider bg-neutral-100 text-neutral-700 px-1.5 py-0.5 rounded border border-neutral-200 shrink-0">
                            {badge}
                          </span>
                        )}
                      </div>
                      {distanceStr && (
                        <span className="text-[10px] font-mono text-neutral-500 shrink-0 font-medium">
                          {distanceStr}
                        </span>
                      )}
                    </div>
                    {address && (
                      <p className="text-neutral-600 text-[11px] leading-relaxed">
                        {address}{zipCity ? ` · ${zipCity}` : ""}
                      </p>
                    )}
                    {hours && (
                      <p className="text-[10px] text-neutral-400">
                        🕒 {hours}
                      </p>
                    )}
                  </div>
                );
              })
            ) : hasSearched && !searchError ? (
              <div className="p-3.5 rounded-xl bg-white border border-neutral-200 text-xs text-neutral-600 space-y-1">
                <p className="font-bold text-neutral-900">No se localizaron taquillas automáticas en este código postal.</p>
                <p className="text-[11px] text-neutral-500">
                  Puedes depositar el paquete en cualquier oficina principal de Correos o punto de paquetería concertado con tu etiqueta impresa.
                </p>
              </div>
            ) : (
              <p className="text-xs text-neutral-400 py-4 text-center">
                Introduce tu código postal para localizar las oficinas y taquillas más próximas a tu domicilio.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
