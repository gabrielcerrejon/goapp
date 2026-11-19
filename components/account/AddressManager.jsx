"use client";

import useI18n from "@/hooks/useI18n";

export default function AddressManager({ addresses, onAdd, onEdit, onDelete, onSetDefault }) {
  const { locale } = useI18n();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap justify-between items-center gap-4">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-neutral-900 tracking-tight">
            {locale === "es-ES" ? "Tus Direcciones de Envío" : locale === "fr-FR" ? "Vos Adresses" : "Your Shipping Addresses"}
          </h2>
          <p className="text-xs md:text-sm text-neutral-500 mt-0.5">
            {locale === "es-ES" 
              ? "Gestiona tus lugares de entrega habituales y la dirección predeterminada." 
              : "Manage your delivery locations and default shipping address."}
          </p>
        </div>
        <button 
          onClick={onAdd}
          className="inline-flex items-center gap-2 py-1.5 border-b border-black/25 dark:border-white/25 hover:border-neutral-950 dark:hover:border-white text-neutral-900 dark:text-white text-xs sm:text-sm font-heading uppercase tracking-wider font-bold transition-colors cursor-pointer"
        >
          <svg className="w-4 h-4 opacity-70" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M12 4v16m8-8H4" />
          </svg>
          <span>{locale === "es-ES" ? "Añadir Nueva Dirección" : locale === "fr-FR" ? "Ajouter Adresse" : "Add New Address"}</span>
        </button>
      </div>

      {(!addresses || addresses.length === 0) ? (
        <div className="text-center py-16 px-4 border border-dashed border-neutral-300 rounded-3xl bg-neutral-50/60">
          <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-white border border-neutral-200/80 flex items-center justify-center text-2xl shadow-2xs">
            📍
          </div>
          <h3 className="text-base font-bold text-neutral-900">
            {locale === "es-ES" ? "No tienes direcciones guardadas" : "No saved addresses"}
          </h3>
          <p className="text-xs text-neutral-500 max-w-sm mx-auto mt-1 mb-6">
            {locale === "es-ES" 
              ? "Añade una dirección con nuestro buscador inteligente para agilizar tus futuras compras." 
              : "Add an address using our smart search engine to speed up your checkout."}
          </p>
          <button 
            onClick={onAdd}
            className="inline-flex items-center gap-2 bg-neutral-900 text-white px-5 py-2.5 rounded-xl text-xs font-semibold hover:bg-black transition-all shadow-sm"
          >
            <span>{locale === "es-ES" ? "Añadir mi primera dirección" : "Add my first address"}</span>
          </button>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {addresses.map((addr) => {
            const hasApartmentDetails = addr.floor || addr.door || addr.stair;

            return (
              <div 
                key={addr.id} 
                className={`relative flex flex-col justify-between rounded-none p-5 md:p-6 transition-all duration-200 bg-white/65 dark:bg-white/[0.03] backdrop-blur-xl border ${
                  addr.isDefault 
                    ? "border-black/25 dark:border-white/30 shadow-sm" 
                    : "border-black/[0.07] dark:border-white/[0.08] hover:border-black/20 dark:hover:border-white/20"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-none bg-black/[0.04] dark:bg-white/[0.06] flex items-center justify-center text-neutral-700 dark:text-neutral-200 text-sm">
                        🏠
                      </div>
                      <p className="font-bold text-neutral-900 dark:text-white text-base">{addr.name || `${addr.firstName || ''} ${addr.lastName || ''}`.trim() || 'Dirección de Entrega'}</p>
                    </div>
                    {addr.isDefault && (
                      <span className="inline-flex items-center gap-1.5 border-l border-black/30 dark:border-white/30 pl-2 text-[11px] font-mono uppercase tracking-wider font-bold text-neutral-700 dark:text-neutral-300">
                        {locale === "es-ES" ? "Predeterminada" : "Default"}
                      </span>
                    )}
                  </div>

                  {/* Dirección y Detalles */}
                  <div className="space-y-1.5 text-sm text-neutral-600 pl-1">
                    <p className="font-semibold text-neutral-900 text-sm">
                      {addr.street || addr.address}
                    </p>

                    {hasApartmentDetails && (
                      <div className="inline-flex flex-wrap items-center gap-1.5 py-0.5">
                        {addr.floor && (
                          <span className="bg-neutral-100 text-neutral-800 text-xs px-2 py-0.5 rounded-md font-medium">
                            {addr.floor.toLowerCase().startsWith('planta') || addr.floor.toLowerCase().startsWith('piso')
                              ? addr.floor 
                              : (locale === "es-ES" ? `Planta ${addr.floor}` : `Floor ${addr.floor}`)}
                          </span>
                        )}
                        {addr.door && (
                          <span className="bg-neutral-100 text-neutral-800 text-xs px-2 py-0.5 rounded-md font-medium">
                            {addr.door.toLowerCase().startsWith('puerta') || addr.door.toLowerCase().startsWith('bloque')
                              ? addr.door 
                              : (locale === "es-ES" ? `Puerta ${addr.door}` : `Door ${addr.door}`)}
                          </span>
                        )}
                        {addr.stair && (
                          <span className="bg-neutral-100 text-neutral-800 text-xs px-2 py-0.5 rounded-md font-medium">
                            {addr.stair}
                          </span>
                        )}
                      </div>
                    )}

                    <p className="text-xs text-neutral-600">
                      {addr.postalCode ? `${addr.postalCode} ` : ''}{addr.city}{addr.province ? `, ${addr.province}` : ''}
                    </p>
                    <p className="text-xs text-neutral-500 font-medium">{addr.country}</p>
                    
                    {addr.phone && (
                      <p className="text-xs text-neutral-500 pt-1 flex items-center gap-1.5">
                        <svg className="w-3.5 h-3.5 text-neutral-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                        </svg>
                        {addr.phone}
                      </p>
                    )}

                    {addr.extraDetails && (
                      <div className="mt-2.5 p-2.5 rounded-xl bg-amber-50/70 border border-amber-200/60 text-[11px] text-amber-900 leading-snug">
                        <span className="font-bold">📝 {locale === "es-ES" ? "Nota entrega:" : "Delivery note:"} </span>
                        {addr.extraDetails}
                      </div>
                    )}
                  </div>
                </div>

                {/* Acciones */}
                <div className="flex items-center justify-between gap-3 mt-5 pt-4 border-t border-neutral-100 text-xs">
                  <div className="flex items-center gap-3">
                    <button 
                      onClick={() => onEdit(addr)} 
                      className="font-semibold text-neutral-800 hover:text-black hover:underline transition-colors"
                    >
                      {locale === "es-ES" ? "Editar" : locale === "fr-FR" ? "Modifier" : "Edit"}
                    </button>
                    <span className="text-neutral-300">•</span>
                    <button 
                      onClick={() => onDelete(addr.id)} 
                      className="font-semibold text-rose-600 hover:text-rose-800 hover:underline transition-colors"
                    >
                      {locale === "es-ES" ? "Eliminar" : locale === "fr-FR" ? "Supprimer" : "Delete"}
                    </button>
                  </div>

                  {!addr.isDefault && (
                    <button 
                      onClick={() => onSetDefault(addr.id)} 
                      className="font-semibold text-neutral-500 hover:text-neutral-900 hover:underline transition-colors ml-auto"
                    >
                      {locale === "es-ES" ? "Hacer Predeterminada" : "Make Default"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
