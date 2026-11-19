"use client";
import { useState } from "react";

const PRESET_OPTIONS = {
  "Tallas": {
    "Genérico (XS - XXXL)": ["XS", "S", "M", "L", "XL", "XXL", "XXXL"],
    "Zapatos (EU 34 - 48)": ["34", "35", "36", "37", "38", "39", "40", "41", "42", "43", "44", "45", "46", "47", "48"],
    "Pantalones (34 - 50)": ["34", "36", "38", "40", "42", "44", "46", "48", "50"]
  },
  "Capacidad (Volumen)": {
    "Litros (L)": ["0.5 L", "1 L", "1.5 L", "2 L", "5 L"],
    "Mililitros (ml)": ["50 ml", "100 ml", "250 ml", "500 ml"]
  },
  "Peso": {
    "Gramos (g)": ["100 g", "250 g", "500 g", "1000 g"],
    "Kilos (kg)": ["1 kg", "2 kg", "5 kg", "10 kg", "20 kg"]
  }
};

export default function OptionsGenerator({ options = [], onChange, hideStock = false }) {
  const [selectedMainKey, setSelectedMainKey] = useState("");
  const [selectedSubKey, setSelectedSubKey] = useState("");
  const [customAttributeName, setCustomAttributeName] = useState("");

  const handleOptionChange = (index, field, value) => {
    const newOptions = [...options];
    newOptions[index][field] = field === 'stock' ? Number(value) : value;
    onChange(newOptions);
  };

  const addOption = (attributeName) => {
    onChange([...options, { name: attributeName, value: '', stock: hideStock ? 9999 : 0, isManual: true }]);
  };

  const removeOption = (index) => {
    onChange(options.filter((_, i) => i !== index));
  };

  const addCustomAttribute = () => {
    if (!customAttributeName.trim()) return;
    onChange([...options, { name: customAttributeName.trim(), value: '', stock: hideStock ? 9999 : 0, isManual: true }]);
    setCustomAttributeName("");
  };

  const applyPreset = () => {
    if (!PRESET_OPTIONS[selectedMainKey] || !PRESET_OPTIONS[selectedMainKey][selectedSubKey]) return;
    
    const values = PRESET_OPTIONS[selectedMainKey][selectedSubKey];
    const newOptions = values.map(val => ({
      name: selectedMainKey,
      value: val,
      stock: hideStock ? 9999 : 0,
      isManual: false
    }));

    onChange([...options, ...newOptions]);
    setSelectedMainKey("");
    setSelectedSubKey("");
  };

  // Group options by their "name" attribute
  const groupedOptions = options.reduce((acc, opt, index) => {
    const key = opt.name || "Sin Clasificar";
    if (!acc[key]) acc[key] = [];
    acc[key].push({ ...opt, originalIndex: index });
    return acc;
  }, {});

  return (
    <div className="space-y-4">
      {/* Generador de Opciones (WIZARD) */}
      <div className="bg-blue-50 p-4 rounded-md border border-blue-100">
        <h4 className="text-sm font-semibold text-blue-900 mb-3">
          {hideStock ? "Gama de Tallas / Opciones Disponibles para Encargar" : "Generador Automático de Opciones"}
        </h4>
        <div className="flex flex-col md:flex-row gap-3 items-end">
          <div className="flex-1 w-full">
            <label className="block text-xs font-medium text-gray-700 mb-1">Tipo de Atributo</label>
            <select 
              value={selectedMainKey} 
              onChange={(e) => {
                setSelectedMainKey(e.target.value);
                setSelectedSubKey("");
              }} 
              className="block w-full rounded-md border-gray-300 border px-3 py-2 text-sm focus:border-gray-900 bg-white"
            >
              <option value="">-- Selecciona un atributo --</option>
              {Object.keys(PRESET_OPTIONS).map(key => (
                <option key={key} value={key}>{key}</option>
              ))}
            </select>
          </div>
          
          {selectedMainKey && (
            <div className="flex-1 w-full">
              <label className="block text-xs font-medium text-gray-700 mb-1">Formato</label>
              <select 
                value={selectedSubKey} 
                onChange={(e) => setSelectedSubKey(e.target.value)} 
                className="block w-full rounded-md border-gray-300 border px-3 py-2 text-sm focus:border-gray-900 bg-white"
              >
                <option value="">-- Selecciona un formato --</option>
                {Object.keys(PRESET_OPTIONS[selectedMainKey]).map(subKey => (
                  <option key={subKey} value={subKey}>{subKey}</option>
                ))}
              </select>
            </div>
          )}

          <button 
            type="button"
            disabled={!selectedMainKey || !selectedSubKey}
            onClick={applyPreset}
            className="w-full md:w-auto px-4 py-2 bg-blue-600 text-white rounded-md text-sm font-medium hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            Añadir Lista
          </button>
        </div>
      </div>

      {/* Listas Agrupadas de opciones */}
      {Object.entries(groupedOptions).map(([groupName, opts]) => (
        <div key={groupName} className="mb-6 border rounded-md p-4 bg-white shadow-sm animate-fade-in">
          <h5 className="font-bold text-gray-800 mb-3 border-b pb-2 text-base flex justify-between items-center">
            <span>Atributo: {groupName}</span>
            {hideStock && (
              <span className="text-xs font-mono font-bold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                ✂️ Confección por Encargo (Sin límite de existencias)
              </span>
            )}
          </h5>
          
          <div className="space-y-2 mb-4">
            <div className="hidden md:flex space-x-2 px-2 text-xs font-semibold text-gray-500 uppercase">
              <div className="flex-1">Valor / Talla a Encargar</div>
              {!hideStock && <div className="w-32 text-center">Stock</div>}
              {hideStock && <div className="w-32 text-center text-amber-700">Disponibilidad</div>}
              <div className="w-16"></div>
            </div>
            
            {opts.map((opt) => (
              <div key={opt.originalIndex} className="flex flex-wrap md:flex-nowrap space-x-0 md:space-x-2 space-y-2 md:space-y-0 bg-gray-50 p-2 rounded border items-center">
                {opt.isManual ? (
                  <input 
                    type="text" 
                    placeholder="Ej: XXL" 
                    value={opt.value} 
                    onChange={(e)=>handleOptionChange(opt.originalIndex, 'value', e.target.value)} 
                    className="flex-1 rounded-md border-gray-300 border px-3 py-2 text-sm w-full md:w-auto font-medium" 
                  />
                ) : (
                  <div className="flex-1 px-3 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-md border border-transparent">
                    {opt.value}
                  </div>
                )}
                
                {!hideStock ? (
                  <input 
                    type="number" 
                    placeholder="Stock" 
                    min="0"
                    value={opt.stock} 
                    onChange={(e)=>handleOptionChange(opt.originalIndex, 'stock', e.target.value)} 
                    className="w-full md:w-32 rounded-md border-gray-300 border px-3 py-2 text-sm text-center font-bold" 
                  />
                ) : (
                  <div className="w-full md:w-32 text-center text-xs font-bold text-amber-800 bg-amber-50/80 py-2 rounded-md border border-amber-200">
                    Bajo Pedido
                  </div>
                )}

                <button type="button" onClick={()=>removeOption(opt.originalIndex)} className="text-red-500 hover:text-red-700 hover:bg-red-50 px-2 py-2 text-sm w-full md:w-auto flex justify-center items-center rounded transition-colors" title="Borrar fila">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                </button>
              </div>
            ))}
          </div>

          <button 
            type="button" 
            onClick={() => addOption(groupName)} 
            className="text-sm bg-gray-100 text-gray-700 border border-gray-200 px-3 py-1.5 rounded hover:bg-gray-200 font-medium transition-colors cursor-pointer"
          >
            + Añadir fila manual a {groupName}
          </button>
        </div>
      ))}

      {/* Crear Atributo Personalizado */}
      <div className="mt-4 pt-4 border-t flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <input 
          type="text" 
          placeholder="Crear atributo personalizado (Ej. Talla o Color)" 
          value={customAttributeName} 
          onChange={(e) => setCustomAttributeName(e.target.value)} 
          className="flex-1 rounded-md border-gray-300 border px-3 py-2 text-sm w-full sm:w-64"
        />
        <button 
          type="button" 
          onClick={addCustomAttribute} 
          disabled={!customAttributeName.trim()}
          className="px-4 py-2 bg-gray-800 text-white text-sm font-semibold rounded-md hover:bg-black disabled:opacity-50 text-center cursor-pointer"
        >
          Crear
        </button>
      </div>

    </div>
  );
}
