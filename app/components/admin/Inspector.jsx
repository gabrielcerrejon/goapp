// components/admin/Inspector.jsx
"use client";

import React from "react";

export default function Inspector({
  selectedSection = null,
  onUpdateSection = () => {},
  onClose = () => {},
}) {
  if (!selectedSection) {
    return (
      <div className="flex flex-col items-center justify-center h-full p-6 text-center bg-neutral-900 border-l border-neutral-800 text-neutral-400 select-none">
        <div className="w-12 h-12 mb-3 rounded-full bg-neutral-800/80 border border-neutral-700/60 flex items-center justify-center text-neutral-500">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
          </svg>
        </div>
        <p className="text-xs font-medium text-neutral-300">Ningún bloque seleccionado</p>
        <p className="text-[11px] text-neutral-500 mt-1 max-w-[200px]">
          Haz clic en una sección del lienzo o en el árbol de capas para editar su contenido y diseño.
        </p>
      </div>
    );
  }

  const handleChange = (field, value) => {
    onUpdateSection({
      ...selectedSection,
      [field]: value,
    });
  };

  const handleItemChange = (index, field, value) => {
    if (!Array.isArray(selectedSection.items)) return;
    const newItems = [...selectedSection.items];
    newItems[index] = { ...newItems[index], [field]: value };
    handleChange("items", newItems);
  };

  const handleAddItem = () => {
    const currentItems = Array.isArray(selectedSection.items) ? selectedSection.items : [];
    const newItem = {
      title: "Nuevo Elemento",
      description: "Descripción breve del nuevo elemento.",
      value: "100%",
      label: "Métrica",
    };
    handleChange("items", [...currentItems, newItem]);
  };

  const handleDeleteItem = (index) => {
    if (!Array.isArray(selectedSection.items)) return;
    const newItems = selectedSection.items.filter((_, idx) => idx !== index);
    handleChange("items", newItems);
  };

  return (
    <div className="flex flex-col h-full bg-neutral-900 border-l border-neutral-800 text-neutral-200 text-xs overflow-hidden">
      {/* Inspector Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-neutral-800 bg-neutral-900/90 backdrop-blur-sm">
        <div className="flex items-center space-x-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          <span className="font-semibold text-neutral-200 capitalize">
            Inspector: {selectedSection.type || "Sección"}
          </span>
        </div>
        <button
          onClick={onClose}
          className="text-neutral-500 hover:text-white p-1 rounded hover:bg-neutral-800 transition-colors"
          title="Cerrar inspector"
        >
          ✕
        </button>
      </div>

      {/* Properties Scroll Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 scrollbar-thin scrollbar-thumb-neutral-800">
        
        {/* Identificador & Tipo */}
        <div className="space-y-1">
          <label className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
            ID de Sección
          </label>
          <input
            type="text"
            readOnly
            value={selectedSection.id || ""}
            className="w-full px-2.5 py-1.5 rounded bg-neutral-800/60 border border-neutral-700/60 text-neutral-400 font-mono text-[11px] cursor-not-allowed"
          />
        </div>

        {/* Título Principal */}
        {"title" in selectedSection && (
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-neutral-300">Título</label>
            <input
              type="text"
              value={selectedSection.title || ""}
              onChange={(e) => handleChange("title", e.target.value)}
              className="w-full px-2.5 py-1.5 rounded bg-neutral-800 border border-neutral-700 text-white focus:outline-none focus:border-emerald-500 transition-colors"
              placeholder="Título de la sección..."
            />
          </div>
        )}

        {/* Subtítulo / Descripción */}
        {"subtitle" in selectedSection && (
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-neutral-300">Subtítulo / Bajada</label>
            <textarea
              rows={3}
              value={selectedSection.subtitle || ""}
              onChange={(e) => handleChange("subtitle", e.target.value)}
              className="w-full px-2.5 py-1.5 rounded bg-neutral-800 border border-neutral-700 text-white focus:outline-none focus:border-emerald-500 transition-colors text-xs resize-none"
              placeholder="Descripción o texto de apoyo..."
            />
          </div>
        )}

        {/* Badge / Etiqueta */}
        {"badge" in selectedSection && (
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-neutral-300">Etiqueta (Badge)</label>
            <input
              type="text"
              value={selectedSection.badge || ""}
              onChange={(e) => handleChange("badge", e.target.value)}
              className="w-full px-2.5 py-1.5 rounded bg-neutral-800 border border-neutral-700 text-white focus:outline-none focus:border-emerald-500 transition-colors"
              placeholder="Ej: ✨ Novedad 2026"
            />
          </div>
        )}

        {/* Botón Principal */}
        {"buttonText" in selectedSection && (
          <div className="p-3 bg-neutral-800/40 border border-neutral-800 rounded-lg space-y-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
              Botón Primario
            </span>
            <div>
              <label className="text-[10px] text-neutral-400">Texto del Botón</label>
              <input
                type="text"
                value={selectedSection.buttonText || ""}
                onChange={(e) => handleChange("buttonText", e.target.value)}
                className="w-full px-2 py-1 rounded bg-neutral-800 border border-neutral-700 text-white text-xs mt-0.5"
              />
            </div>
            <div>
              <label className="text-[10px] text-neutral-400">Enlace / URL</label>
              <input
                type="text"
                value={selectedSection.buttonLink || ""}
                onChange={(e) => handleChange("buttonLink", e.target.value)}
                className="w-full px-2 py-1 rounded bg-neutral-800 border border-neutral-700 text-white text-xs mt-0.5"
                placeholder="/categories/all o https://..."
              />
            </div>
          </div>
        )}

        {/* Botón Secundario */}
        {"secondaryButtonText" in selectedSection && (
          <div className="p-3 bg-neutral-800/40 border border-neutral-800 rounded-lg space-y-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
              Botón Secundario
            </span>
            <div>
              <label className="text-[10px] text-neutral-400">Texto</label>
              <input
                type="text"
                value={selectedSection.secondaryButtonText || ""}
                onChange={(e) => handleChange("secondaryButtonText", e.target.value)}
                className="w-full px-2 py-1 rounded bg-neutral-800 border border-neutral-700 text-white text-xs mt-0.5"
              />
            </div>
            <div>
              <label className="text-[10px] text-neutral-400">Enlace</label>
              <input
                type="text"
                value={selectedSection.secondaryButtonLink || ""}
                onChange={(e) => handleChange("secondaryButtonLink", e.target.value)}
                className="w-full px-2 py-1 rounded bg-neutral-800 border border-neutral-700 text-white text-xs mt-0.5"
              />
            </div>
          </div>
        )}

        {/* Imagen de Fondo */}
        {"backgroundImage" in selectedSection && (
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-neutral-300">URL Imagen de Fondo</label>
            <input
              type="text"
              value={selectedSection.backgroundImage || ""}
              onChange={(e) => handleChange("backgroundImage", e.target.value)}
              className="w-full px-2.5 py-1.5 rounded bg-neutral-800 border border-neutral-700 text-white focus:outline-none focus:border-emerald-500 transition-colors text-xs"
              placeholder="https://..."
            />
          </div>
        )}

        {/* Alineación de Texto */}
        {"align" in selectedSection && (
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-neutral-300">Alineación</label>
            <div className="grid grid-cols-3 gap-1">
              {["left", "center", "right"].map((align) => (
                <button
                  key={align}
                  onClick={() => handleChange("align", align)}
                  className={`py-1 rounded text-xs capitalize border ${
                    selectedSection.align === align
                      ? "bg-emerald-950 border-emerald-500 text-emerald-300 font-semibold"
                      : "bg-neutral-800 border-neutral-700 text-neutral-400 hover:text-white"
                  }`}
                >
                  {align === "left" ? "Izquierda" : align === "center" ? "Centro" : "Derecha"}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Lista de Items (Para Features o Estadísticas) */}
        {Array.isArray(selectedSection.items) && (
          <div className="space-y-3 pt-2 border-t border-neutral-800">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-300">
                Elementos ({selectedSection.items.length})
              </span>
              <button
                onClick={handleAddItem}
                className="text-[10px] text-emerald-400 hover:text-emerald-300 font-medium bg-emerald-950/60 border border-emerald-500/30 px-2 py-0.5 rounded"
              >
                + Añadir Item
              </button>
            </div>

            {selectedSection.items.map((item, idx) => (
              <div key={idx} className="p-2.5 bg-neutral-800/50 border border-neutral-800 rounded-lg space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-neutral-400 font-medium">
                  <span>Item #{idx + 1}</span>
                  <button
                    onClick={() => handleDeleteItem(idx)}
                    className="text-neutral-500 hover:text-red-400"
                    title="Eliminar item"
                  >
                    ✕
                  </button>
                </div>
                {"title" in item && (
                  <input
                    type="text"
                    value={item.title || ""}
                    onChange={(e) => handleItemChange(idx, "title", e.target.value)}
                    placeholder="Título del item"
                    className="w-full px-2 py-1 rounded bg-neutral-800 border border-neutral-700 text-white text-xs"
                  />
                )}
                {"description" in item && (
                  <textarea
                    rows={2}
                    value={item.description || ""}
                    onChange={(e) => handleItemChange(idx, "description", e.target.value)}
                    placeholder="Descripción"
                    className="w-full px-2 py-1 rounded bg-neutral-800 border border-neutral-700 text-white text-xs resize-none"
                  />
                )}
                {"value" in item && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      value={item.value || ""}
                      onChange={(e) => handleItemChange(idx, "value", e.target.value)}
                      placeholder="Cifra / Valor"
                      className="px-2 py-1 rounded bg-neutral-800 border border-neutral-700 text-white text-xs font-mono"
                    />
                    <input
                      type="text"
                      value={item.label || ""}
                      onChange={(e) => handleItemChange(idx, "label", e.target.value)}
                      placeholder="Etiqueta"
                      className="px-2 py-1 rounded bg-neutral-800 border border-neutral-700 text-white text-xs"
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

      </div>
    </div>
  );
}
