"use client";
import EmptyState from "@/components/shared/EmptyState";

export default function InventoryTable({ variants, products, onUpdateStock }) {
  if (!variants || variants.length === 0) return <EmptyState title="No Inventory" />;

  const getProductName = (productId) => products?.find(p => p.id === productId)?.name || productId;

  return (
    <div className="w-full">
      {/* VISTA MÓVIL (md:hidden): Tarjetas limpias de inventario sin scroll horizontal */}
      <div className="md:hidden divide-y divide-gray-100 bg-white">
        {variants.map(variant => {
          const prodName = getProductName(variant.productId);
          const skuInfo = variant.sku || Object.entries(variant.options || {}).map(([k,v])=>`${k}: ${v}`).join(', ');

          return (
            <div key={variant.id} className="p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <h4 className="text-sm font-bold text-gray-900 truncate">{prodName}</h4>
                  <p className="text-xs text-gray-500 font-mono mt-0.5 truncate">{skuInfo || 'Sin SKU'}</p>
                </div>
                <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold shrink-0 ${variant.stock === 0 ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'}`}>
                  {variant.stock} uds
                </span>
              </div>

              <div className="pt-1 border-t border-gray-50">
                <button 
                  onClick={() => {
                    const newStock = prompt('Introduce nueva cantidad de existencias:', variant.stock);
                    if (newStock !== null && !isNaN(newStock)) onUpdateStock(variant.productId, variant.id, Number(newStock));
                  }} 
                  className="w-full py-2 bg-neutral-900 hover:bg-black text-white text-xs font-bold rounded-lg transition"
                >
                  Modificar Stock
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* VISTA ESCRITORIO (hidden md:block): Tabla original intacta */}
      <div className="hidden md:block overflow-x-auto rounded-lg border bg-white">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Producto</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">SKU / Options</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Existencias (Stock)</th>
              <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 bg-white">
            {variants.map(variant => (
              <tr key={variant.id}>
                <td className="whitespace-nowrap px-6 py-4 text-sm font-medium text-gray-900 truncate max-w-[200px]">{getProductName(variant.productId)}</td>
                <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-500">
                  {variant.sku || Object.entries(variant.options || {}).map(([k,v])=>`${k}:${v}`).join(', ')}
                </td>
                <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-500">
                  <span className={`inline-flex rounded-full px-2 text-xs font-semibold leading-5 ${variant.stock === 0 ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'}`}>
                    {variant.stock}
                  </span>
                </td>
                <td className="whitespace-nowrap px-6 py-4 text-right text-sm font-medium">
                  <button onClick={() => {
                    const newStock = prompt('Enter new stock quantity:', variant.stock);
                    if (newStock !== null && !isNaN(newStock)) onUpdateStock(variant.productId, variant.id, Number(newStock));
                  }} className="text-blue-600 hover:text-blue-900">Update Stock</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
