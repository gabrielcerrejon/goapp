"use client";

import { useAuth } from '@/contexts/AuthContext';
import { useEffect, useState, useMemo, useRef } from 'react';
import LoadingState from '@/components/shared/LoadingState';
import AdminInfoButton from '@/components/admin/AdminInfoButton';
import toast from 'react-hot-toast';
import { getCategoriesRealtime, getAdminCategories } from '@/services/categories';
import { getProductsRealtime, getAdminProducts } from '@/services/products';
import { updateAdminInventoryStock } from '@/services/inventory';
import { getVariantsRealtime, saveVariant } from '@/services/variants';

export default function AdminInventoryPage() {
  const { user } = useAuth();
  const [categories, setCategories] = useState([]);
  const [products, setProducts] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.location.replace('/admin');
    }
  }, []);

  if (true) return null;

  // Filtros y búsqueda
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState('all'); // 'all', 'in_cart', 'low_stock', 'out_of_stock_cart', 'out_of_stock_real', or categoryId

  // Estado para el modal de ajuste de stock
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [editingStock, setEditingStock] = useState([]);
  const [isSaving, setIsSaving] = useState(false);
  const variantUnsubRef = useRef(null);

  const handleCloseStockEditor = () => {
    if (variantUnsubRef.current) {
      try {
        variantUnsubRef.current();
      } catch {}
      variantUnsubRef.current = null;
    }
    setSelectedProduct(null);
  };

  // Cargar productos y categorías de forma robusta con suscripción en tiempo real y fallback
  useEffect(() => {
    let unsubCats = null;
    let unsubProds = null;
    let isMounted = true;

    async function loadInitialData() {
      try {
        // 1. Suscripción en tiempo real a productos (detecta al segundo cuando alguien añade a la cesta)
        unsubProds = getProductsRealtime(null, (data) => {
          if (isMounted) {
            if (data && data.length > 0) {
              setProducts(data);
              setIsLoading(false);
            }
          }
        }, async (err) => {
          console.warn('Realtime products warning, using admin API fallback...', err);
          if (isMounted) {
            try {
              const adminProds = await getAdminProducts(user);
              if (adminProds && adminProds.length > 0) {
                setProducts(adminProds);
              }
            } catch (e) {
              console.error('Fallback admin products failed:', e);
            }
            setIsLoading(false);
          }
        });

        // 2. Suscripción en tiempo real a categorías
        unsubCats = getCategoriesRealtime((data) => {
          if (isMounted && data && data.length > 0) {
            setCategories(data);
          }
        }, async (err) => {
          console.warn('Realtime categories warning, using admin API fallback...', err);
          if (isMounted) {
            try {
              const adminCats = await getAdminCategories(user);
              if (adminCats && adminCats.length > 0) {
                setCategories(adminCats);
              }
            } catch (e) {}
          }
        });

      } catch (err) {
        console.error('Error loading inventory data:', err);
        if (isMounted) setIsLoading(false);
      }
    }

    loadInitialData();

    return () => {
      isMounted = false;
      if (unsubCats) unsubCats();
      if (unsubProds) unsubProds();
      if (variantUnsubRef.current) {
        try {
          variantUnsubRef.current();
        } catch {}
        variantUnsubRef.current = null;
      }
    };
  }, [user?.uid]);

  // Abrir editor de stock
  const handleOpenStockEditor = (product) => {
    if (variantUnsubRef.current) {
      try {
        variantUnsubRef.current();
      } catch {}
      variantUnsubRef.current = null;
    }
    setSelectedProduct(product);

    const loadFromOptionsOrMain = () => {
      const options = product.options || [];
      const stockItems = options.length > 0
        ? options.map((opt, idx) => {
            const reserved = typeof opt.reservedStock === 'number' ? opt.reservedStock : 0;
            const physical = Math.max(0, typeof opt.totalStock === 'number' ? opt.totalStock : (typeof opt.stock === 'number' ? opt.stock : 0));
            const avail = Math.max(0, physical - reserved);
            return {
              ...opt,
              originalIndex: idx,
              currentAvailStock: avail,
              reservedStock: reserved,
              physicalStock: physical,
              id: `opt_${idx}`
            };
          })
        : [{
            name: 'Stock General',
            value: 'Principal',
            originalIndex: -1,
            reservedStock: typeof product.reservedStock === 'number' ? product.reservedStock : 0,
            physicalStock: Math.max(0, typeof product.totalStock === 'number' ? product.totalStock : (typeof product.stock === 'number' ? product.stock : 0)),
            currentAvailStock: Math.max(0, (typeof product.totalStock === 'number' ? product.totalStock : (typeof product.stock === 'number' ? product.stock : 0)) - (typeof product.reservedStock === 'number' ? product.reservedStock : 0)),
            id: 'main_stock'
          }];
      setEditingStock(stockItems);
    };

    if (!product.hasVariants) {
      loadFromOptionsOrMain();
    } else {
      setEditingStock([]);
      variantUnsubRef.current = getVariantsRealtime(product.id, (variantsData) => {
        if (variantsData && variantsData.length > 0) {
          setEditingStock(variantsData.map(v => {
            const avail = typeof v.stock === 'number' ? v.stock : 0;
            const reserved = typeof v.reservedStock === 'number' ? v.reservedStock : 0;
            const physical = typeof v.totalStock === 'number' ? v.totalStock : (avail + reserved);
            return {
              ...v,
              currentAvailStock: avail,
              reservedStock: reserved,
              physicalStock: physical,
              isVariant: true
            };
          }));
        } else {
          loadFromOptionsOrMain();
        }
      });
    }
  };

  // Modificar stock físico en el editor
  const handlePhysicalStockChange = (id, newPhysical) => {
    const val = Math.max(0, parseInt(newPhysical, 10) || 0);
    setEditingStock(prev => prev.map(item => {
      if (item.id === id) {
        const reserved = item.reservedStock || 0;
        const newAvail = Math.max(0, val - reserved);
        return { ...item, physicalStock: val, currentAvailStock: newAvail };
      }
      return item;
    }));
  };

  const handleIncrementPhysical = (id) => {
    setEditingStock(prev => prev.map(item => {
      if (item.id === id) {
        const newPhysical = item.physicalStock + 1;
        const newAvail = Math.max(0, newPhysical - (item.reservedStock || 0));
        return { ...item, physicalStock: newPhysical, currentAvailStock: newAvail };
      }
      return item;
    }));
  };

  const handleDecrementPhysical = (id) => {
    setEditingStock(prev => prev.map(item => {
      if (item.id === id && item.physicalStock > 0) {
        const newPhysical = item.physicalStock - 1;
        const newAvail = Math.max(0, newPhysical - (item.reservedStock || 0));
        return { ...item, physicalStock: newPhysical, currentAvailStock: newAvail };
      }
      return item;
    }));
  };

  const handleSaveStock = async () => {
    if (!selectedProduct) return;
    setIsSaving(true);
    try {
      const isSavingSubVariants = selectedProduct.hasVariants && editingStock.some(i => i.isVariant);

      if (!isSavingSubVariants) {
        if (selectedProduct.options && selectedProduct.options.length > 0) {
          const newOptions = [...selectedProduct.options];
          editingStock.forEach(item => {
            if (item.originalIndex >= 0 && newOptions[item.originalIndex]) {
              const res = item.reservedStock || 0;
              const phys = item.physicalStock || 0;
              newOptions[item.originalIndex] = {
                ...newOptions[item.originalIndex],
                stock: phys, // El stock real es el físico
                totalStock: phys,
                reservedStock: res
              };
            }
          });
          const totalPhys = newOptions.reduce((s, o) => s + (o.stock || 0), 0);
          const totalRes = newOptions.reduce((s, o) => s + (o.reservedStock || 0), 0);

          await updateAdminInventoryStock(user, selectedProduct.id, {
            options: newOptions,
            stock: totalPhys,
            reservedStock: totalRes,
            totalStock: totalPhys
          });
          
          setProducts(prev => prev.map(p => p.id === selectedProduct.id ? {
            ...p,
            options: newOptions,
            stock: totalPhys,
            reservedStock: totalRes,
            totalStock: totalPhys
          } : p));
        } else {
          const item = editingStock[0] || {};
          const res = item.reservedStock || 0;
          const phys = item.physicalStock || 0;

          await updateAdminInventoryStock(user, selectedProduct.id, {
            stock: phys,
            reservedStock: res,
            totalStock: phys
          });
          
          setProducts(prev => prev.map(p => p.id === selectedProduct.id ? {
            ...p,
            stock: phys,
            reservedStock: res,
            totalStock: phys
          } : p));
        }
      } else {
        const variantUpdates = editingStock.filter(v => v.isVariant).map(v =>
          saveVariant(selectedProduct.id, v.id, {
            ...v,
            stock: v.physicalStock,
            reservedStock: v.reservedStock,
            totalStock: v.physicalStock
          }, user)
        );
        await Promise.all(variantUpdates);
      }

      toast.success('Inventario actualizado con éxito');
      handleCloseStockEditor();
    } catch (e) {
      toast.error('Error al guardar inventario');
      console.error(e);
    } finally {
      setIsSaving(false);
    }
  };

  const matchesCategory = (p, cat) => {
    if (!cat) return false;
    return (
      (p.categoryId && p.categoryId === cat.id) ||
      (p.category && (p.category === cat.slug || p.category === cat.name || p.category === cat.id)) ||
      (p.categorySlug && cat.slug && p.categorySlug.toLowerCase() === cat.slug.toLowerCase())
    );
  };

  // Métricas de inventario
  const totalAvailableUnits = useMemo(() => {
    return products.reduce((acc, p) => {
      const phys = Math.max(0, typeof p.totalStock === 'number' ? p.totalStock : (typeof p.stock === 'number' ? p.stock : 0));
      const res = typeof p.reservedStock === 'number' ? p.reservedStock : 0;
      return acc + Math.max(0, phys - res);
    }, 0);
  }, [products]);

  const totalReservedInCarts = useMemo(() => {
    return products.reduce((acc, p) => acc + (typeof p.reservedStock === 'number' ? p.reservedStock : 0), 0);
  }, [products]);

  const totalPhysicalUnits = useMemo(() => {
    return products.reduce((acc, p) => {
      const phys = Math.max(0, typeof p.totalStock === 'number' ? p.totalStock : (typeof p.stock === 'number' ? p.stock : 0));
      return acc + phys;
    }, 0);
  }, [products]);

  const productsInCartCount = useMemo(() => {
    return products.filter(p => (p.reservedStock || 0) > 0).length;
  }, [products]);

  const lowStockCount = useMemo(() => {
    return products.filter(p => {
      const phys = Math.max(0, typeof p.totalStock === 'number' ? p.totalStock : (typeof p.stock === 'number' ? p.stock : 0));
      const res = typeof p.reservedStock === 'number' ? p.reservedStock : 0;
      const avail = Math.max(0, phys - res);
      return avail > 0 && avail <= 5;
    }).length;
  }, [products]);

  const outOfStockInCartOnlyCount = useMemo(() => {
    return products.filter(p => {
      const phys = Math.max(0, typeof p.totalStock === 'number' ? p.totalStock : (typeof p.stock === 'number' ? p.stock : 0));
      const res = typeof p.reservedStock === 'number' ? p.reservedStock : 0;
      const avail = Math.max(0, phys - res);
      return avail === 0 && res > 0 && phys > 0;
    }).length;
  }, [products]);

  const outOfStockRealCount = useMemo(() => {
    // Agotado real: 0 stock útil y 0 en carritos (cero unidades en almacén)
    return products.filter(p => {
      const phys = typeof p.totalStock === 'number' ? p.totalStock : ((p.stock || 0) + (p.reservedStock || 0));
      return phys === 0;
    }).length;
  }, [products]);

  // Filtrado de productos para la tabla
  const filteredProducts = useMemo(() => {
    return products.filter(p => {
      const physical = Math.max(0, typeof p.totalStock === 'number' ? p.totalStock : (typeof p.stock === 'number' ? p.stock : 0));
      const reserved = typeof p.reservedStock === 'number' ? p.reservedStock : 0;
      const avail = Math.max(0, physical - reserved);

      if (selectedFilter === 'in_cart') {
        if (reserved <= 0) return false;
      } else if (selectedFilter === 'low_stock') {
        if (avail <= 0 || avail > 5) return false;
      } else if (selectedFilter === 'out_of_stock_cart') {
        if (avail !== 0 || reserved <= 0) return false;
      } else if (selectedFilter === 'out_of_stock_real') {
        if (physical > 0) return false;
      } else if (selectedFilter !== 'all') {
        const cat = categories.find(c => c.id === selectedFilter);
        if (cat && !matchesCategory(p, cat)) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchName = (p.name || '').toLowerCase().includes(q);
        const matchSku = (p.sku || '').toLowerCase().includes(q);
        const matchCategory = (p.category || '').toLowerCase().includes(q);
        if (!matchName && !matchSku && !matchCategory) return false;
      }

      return true;
    });
  }, [products, categories, selectedFilter, searchQuery]);

  if (isLoading) return <LoadingState />;

  return (
    <div className="space-y-6 sm:space-y-7 w-full max-w-full min-w-0">
      {/* 1. Cabecera */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-white/60">
        <div className="flex items-center gap-2.5">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Control de Stock</h1>
          <AdminInfoButton
            title="Regla de Stock en Vivo"
            subtitle="Supervisa existencias vendibles, unidades retenidas en carritos y stock físico en almacén."
            items={[
              { label: "Fórmula vendible", value: "Físico − En carritos" },
              { label: "Agotados reales", value: `${outOfStockRealCount} productos`, tone: outOfStockRealCount > 0 ? "error" : "ok" },
              { label: "Solo en cestas", value: `${outOfStockInCartOnlyCount} productos`, tone: outOfStockInCartOnlyCount > 0 ? "warn" : "neutral" },
            ]}
            align="left"
            ariaLabel="Ver explicación de control de stock"
          />
        </div>
        <span className="text-xs font-mono font-semibold text-slate-500">
          {products.length} productos
        </span>
      </div>

      {/* 2. Tarjetas de Métricas de Stock con Diferenciación de Carrito y Agotados */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 sm:gap-4">
        {/* Total Catálogo */}
        <div>
          <div className="liquid-glass-panel liquid-glass-interactive rounded-xl p-3.5 sm:p-5 h-full">
            <p className="text-[11px] sm:text-xs font-bold text-slate-500 uppercase tracking-[0.06em]">Productos</p>
            <p className="text-xl sm:text-2xl font-bold text-slate-900 mt-1 sm:mt-2 tabular-nums">{products.length}</p>
            <span className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 sm:mt-1 block">Catálogo activo</span>
          </div>
        </div>

        {/* Stock Útil Disponible */}
        <div>
          <div className="liquid-glass-panel liquid-glass-interactive rounded-xl p-3.5 sm:p-5 h-full">
            <p className="text-[11px] sm:text-xs font-bold text-slate-500 uppercase tracking-[0.06em]">Stock Vendible</p>
            <p className="text-xl sm:text-2xl font-bold text-emerald-700 mt-1 sm:mt-2 tabular-nums">{totalAvailableUnits}</p>
            <span className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 sm:mt-1 block truncate">Disponibles</span>
          </div>
        </div>

        {/* En Carritos Activos */}
        <div>
          <div className="liquid-glass-panel liquid-glass-interactive rounded-xl p-3.5 sm:p-5 h-full">
            <p className="text-[11px] sm:text-xs font-bold text-slate-500 uppercase tracking-[0.06em]">En Cestas</p>
            <p className="text-xl sm:text-2xl font-bold text-slate-900 mt-1 sm:mt-2 tabular-nums">{totalReservedInCarts}</p>
            <span className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 sm:mt-1 block truncate">{productsInCartCount} prendas</span>
          </div>
        </div>

        {/* Total Físico en Almacén */}
        <div>
          <div className="liquid-glass-panel liquid-glass-interactive rounded-xl p-3.5 sm:p-5 h-full">
            <p className="text-[11px] sm:text-xs font-bold text-slate-500 uppercase tracking-[0.06em]">Total Físico</p>
            <p className="text-xl sm:text-2xl font-bold text-slate-900 mt-1 sm:mt-2 tabular-nums">{totalPhysicalUnits}</p>
            <span className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 sm:mt-1 block truncate">En almacén</span>
          </div>
        </div>

        {/* Desglose de Agotados */}
        <div className="col-span-2 md:col-span-1">
          <div className="liquid-glass-panel liquid-glass-interactive rounded-xl p-3.5 sm:p-5 h-full">
            <p className="text-[11px] sm:text-xs font-bold text-slate-500 uppercase tracking-[0.06em]">Agotados</p>
            <div className="flex items-baseline gap-2 mt-1 sm:mt-2">
              <span className="text-xl sm:text-2xl font-bold text-rose-600 tabular-nums" title="Agotados reales (0 físicos)">{outOfStockRealCount}</span>
              <span className="text-xs text-slate-400">reales</span>
              <span className="text-slate-300">|</span>
              <span className="text-lg sm:text-xl font-bold text-amber-600 tabular-nums" title="Agotados en tienda pero retenidos en carritos">{outOfStockInCartOnlyCount}</span>
              <span className="text-xs text-amber-600">en cesta</span>
            </div>
            <span className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 sm:mt-1 block">Estado de existencias</span>
          </div>
        </div>
      </div>

      {/* 3. Barra de Búsqueda y Filtros Rápidos */}
      <div>
        <div className="liquid-glass-panel rounded-xl p-3.5 sm:p-4 space-y-3 sm:space-y-4">
          <div className="flex flex-col md:flex-row gap-3 sm:gap-4 justify-between items-stretch md:items-center">
            {/* Input de búsqueda */}
            <div className="relative w-full md:w-80">
              <svg className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 sm:top-2.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                type="text"
                placeholder="Buscar prenda por nombre o SKU..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-1.5 text-xs sm:text-sm border border-black/[0.08] bg-white/60 rounded-md focus:outline-none focus:border-slate-900"
              />
            </div>

            {/* Filtros editoriales por pestaña */}
            <div className="flex gap-5 overflow-x-auto pb-1 scrollbar-none w-full md:w-auto border-b border-black/[0.06]">
              <button
                onClick={() => setSelectedFilter('all')}
                className={`pb-2 border-b-2 text-xs whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
                  selectedFilter === 'all'
                    ? 'border-slate-950 text-slate-950 font-bold'
                    : 'border-transparent text-slate-400 hover:text-slate-900 font-medium'
                }`}
              >
                Todos ({products.length})
              </button>

              {/* Pestaña: En Carritos */}
              <button
                onClick={() => setSelectedFilter('in_cart')}
                className={`pb-2 border-b-2 text-xs whitespace-nowrap transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  selectedFilter === 'in_cart'
                    ? 'border-slate-950 text-slate-950 font-bold'
                    : 'border-transparent text-slate-400 hover:text-slate-900 font-medium'
                }`}
              >
                <span>En Cestas</span>
                <span className="text-[10px] font-mono opacity-75">
                  ({productsInCartCount})
                </span>
              </button>

              {categories.map(cat => {
                const count = products.filter(p => matchesCategory(p, cat)).length;
                return (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedFilter(cat.id)}
                    className={`pb-2 border-b-2 text-xs whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
                      selectedFilter === cat.id
                        ? 'border-slate-950 text-slate-950 font-bold'
                        : 'border-transparent text-slate-400 hover:text-slate-900 font-medium'
                    }`}
                  >
                    {cat.name} ({count})
                  </button>
                );
              })}

              <button
                onClick={() => setSelectedFilter('low_stock')}
                className={`pb-2 border-b-2 text-xs whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
                  selectedFilter === 'low_stock'
                    ? 'border-amber-600 text-amber-700 font-bold'
                    : 'border-transparent text-amber-600/80 hover:text-amber-800 font-medium'
                }`}
              >
                Stock Bajo ({lowStockCount})
              </button>

              {/* Agotados por estar en carrito */}
              <button
                onClick={() => setSelectedFilter('out_of_stock_cart')}
                className={`pb-2 border-b-2 text-xs whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
                  selectedFilter === 'out_of_stock_cart'
                    ? 'border-slate-950 text-slate-950 font-bold'
                    : 'border-transparent text-slate-400 hover:text-slate-900 font-medium'
                }`}
              >
                Agotados en Cesta ({outOfStockInCartOnlyCount})
              </button>

              {/* Agotados Reales */}
              <button
                onClick={() => setSelectedFilter('out_of_stock_real')}
                className={`pb-2 border-b-2 text-xs whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
                  selectedFilter === 'out_of_stock_real'
                    ? 'border-rose-600 text-rose-700 font-bold'
                    : 'border-transparent text-rose-600/80 hover:text-rose-800 font-medium'
                }`}
              >
                Agotados Reales ({outOfStockRealCount})
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Tabla Completa de Inventario */}
      <div>
        <div className="liquid-glass-panel rounded-xl overflow-hidden">
          {/* VISTA MÓVIL (md:hidden): Tarjetas limpias de existencias sin scroll horizontal */}
          <div className="md:hidden divide-y divide-slate-200/40">
            {filteredProducts.length === 0 ? (
              <div className="py-12 text-center text-slate-500 text-xs">
                No se encontraron productos con los filtros seleccionados.
              </div>
            ) : (
              filteredProducts.map((product) => {
                const physical = Math.max(0, typeof product.totalStock === 'number' ? product.totalStock : (typeof product.stock === 'number' ? product.stock : 0));
                const inCart = typeof product.reservedStock === 'number' ? product.reservedStock : 0;
                const avail = Math.max(0, physical - inCart);

                let badgeStatus = {
                  text: 'Disponible',
                  bg: 'bg-emerald-50/15 text-emerald-800 border-emerald-500/25',
                  dot: 'bg-emerald-500',
                };

                if (physical === 0) {
                  badgeStatus = {
                    text: 'Agotado Real',
                    bg: 'bg-rose-50/15 text-rose-800 border-rose-500/25 font-bold',
                    dot: 'bg-rose-600',
                  };
                } else if (avail === 0 && inCart > 0) {
                  badgeStatus = {
                    text: '100% en Carritos',
                    bg: 'bg-amber-500/15 text-amber-900 border-amber-500/30 font-bold',
                    dot: 'bg-amber-500',
                  };
                } else if (inCart > 0) {
                  badgeStatus = {
                    text: `Útil Reducido (🛒 ${inCart})`,
                    bg: 'bg-indigo-50/15 text-indigo-800 border-indigo-500/25 font-semibold',
                    dot: 'bg-indigo-500',
                  };
                } else if (avail <= 5) {
                  badgeStatus = {
                    text: 'Stock Bajo',
                    bg: 'bg-amber-50/15 text-amber-800 border-amber-500/25',
                    dot: 'bg-amber-500',
                  };
                }

                return (
                  <div key={product.id} className="p-3.5 space-y-3 hover:bg-white/45 transition-colors">
                    <div className="flex items-start gap-3">
                      <div className="w-12 h-12 rounded-xl bg-white/70 overflow-hidden flex-shrink-0 border border-white/90 shadow-2xs">
                        {product.images?.[0] ? (
                          <img src={product.images[0]} alt={product.name} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[10px] text-slate-400">Sin foto</div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <p className="font-bold text-slate-900 text-sm truncate">{product.name}</p>
                            <AdminInfoButton
                              size="xs"
                              title={product.name}
                              statusTone={physical === 0 ? "error" : inCart > 0 || avail <= 5 ? "warn" : "ok"}
                              items={[
                                { label: "SKU", value: product.sku || "N/A", mono: true },
                                { label: "Sección", value: product.category || "General" },
                                { label: "Marca", value: product.brand || "Colección" },
                                { label: "Vendible", value: `${avail} uds` },
                                { label: "En carritos", value: `${inCart} uds` },
                                { label: "Físico total", value: `${physical} uds` },
                              ]}
                              align="left"
                              ariaLabel={`Detalles de stock de ${product.name}`}
                            />
                          </div>
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] border shrink-0 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] ${badgeStatus.bg}`}>
                            <span className={`w-1 h-1 rounded-full ${badgeStatus.dot}`} />
                            {badgeStatus.text}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Bloque resumen de existencias */}
                    <div className="grid grid-cols-3 gap-2 bg-white/65 p-2 rounded-xl text-center border border-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">Vendible</span>
                        <span className={`text-sm font-extrabold ${avail === 0 ? 'text-rose-600' : avail <= 5 ? 'text-amber-600' : 'text-emerald-700'}`}>
                          {avail} uds
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-indigo-400 block">En Cestas</span>
                        <span className="text-sm font-extrabold text-indigo-700">
                          {inCart > 0 ? `🛒 ${inCart}` : '0'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-400 block">Físico</span>
                        <span className="text-sm font-extrabold text-slate-700">
                          {physical} uds
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={() => handleOpenStockEditor(product)}
                      className="w-full py-2 bg-slate-900/95 hover:bg-slate-800 text-white text-xs font-bold rounded-full transition-all shadow-[0_4px_12px_rgba(15,23,42,0.2)] active:scale-[0.98]"
                    >
                      Ajustar Stock
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {/* VISTA ESCRITORIO (hidden md:block): Tabla original intacta */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-white/45 backdrop-blur-md border-b border-slate-200/50 text-[11px] font-bold text-slate-500 uppercase tracking-[0.06em]">
                <tr>
                  <th className="py-3.5 px-4">Prenda</th>
                  <th className="py-3.5 px-4">Tallas</th>
                  <th className="py-3.5 px-4 text-center">Vendible</th>
                  <th className="py-3.5 px-4 text-center">En Cestas</th>
                  <th className="py-3.5 px-4 text-center">Físico</th>
                  <th className="py-3.5 px-4 text-center">Estado</th>
                  <th className="py-3.5 px-4 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/40">
                {filteredProducts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 text-center text-slate-500">
                      No se encontraron productos con los filtros seleccionados.
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((product) => {
                    const physical = Math.max(0, typeof product.totalStock === 'number' ? product.totalStock : (typeof product.stock === 'number' ? product.stock : 0));
                    const inCart = typeof product.reservedStock === 'number' ? product.reservedStock : 0;
                    const avail = Math.max(0, physical - inCart);
                    const hasOptions = Array.isArray(product.options) && product.options.length > 0;

                    // Lógica de Diagnóstico del Producto
                    let badgeStatus = {
                      text: 'Disponible',
                      bg: 'bg-emerald-50/15 text-emerald-800 border-emerald-500/25',
                      dot: 'bg-emerald-500',
                      tooltip: 'Hay existencias libres para nuevos clientes'
                    };

                    if (physical === 0) {
                      badgeStatus = {
                        text: 'Agotado Real',
                        bg: 'bg-rose-50/15 text-rose-800 border-rose-500/25 font-bold',
                        dot: 'bg-rose-600',
                        tooltip: '0 existencias físicas en almacén'
                      };
                    } else if (avail === 0 && inCart > 0) {
                      badgeStatus = {
                        text: '100% en Carritos',
                        bg: 'bg-amber-500/15 text-amber-900 border-amber-500/30 font-bold',
                        dot: 'bg-amber-500',
                        tooltip: 'Stock útil agotado: todas las unidades están retenidas en carritos de clientes'
                      };
                    } else if (inCart > 0) {
                      badgeStatus = {
                        text: `Útil Reducido (🛒 ${inCart})`,
                        bg: 'bg-indigo-50/15 text-indigo-800 border-indigo-500/25 font-semibold',
                        dot: 'bg-indigo-500',
                        tooltip: `Quedan ${avail} disponibles, y ${inCart} están apartadas en carritos`
                      };
                    } else if (avail <= 5) {
                      badgeStatus = {
                        text: 'Stock Bajo',
                        bg: 'bg-amber-50/15 text-amber-800 border-amber-500/25',
                        dot: 'bg-amber-500',
                        tooltip: 'Quedan 5 o menos unidades útiles'
                      };
                    }

                    return (
                      <tr key={product.id} className="hover:bg-white/55 transition-colors">
                        {/* Prenda / Imagen */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-11 h-11 rounded-xl bg-white/70 overflow-hidden flex-shrink-0 border border-white/90 shadow-2xs">
                              {product.images?.[0] ? (
                                <img src={product.images[0]} alt={product.name} className="w-full h-full object-cover" />
                              ) : (
                                <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">Sin foto</div>
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 leading-tight truncate max-w-[200px]">{product.name}</p>
                            </div>
                          </div>
                        </td>

                        {/* Desglose por Tallas */}
                        <td className="py-3.5 px-4">
                          {hasOptions ? (
                            <div className="flex flex-wrap gap-1.5 max-w-sm">
                              {product.options.map((opt, i) => {
                                const optPhys = Math.max(0, typeof opt.totalStock === 'number' ? opt.totalStock : (typeof opt.stock === 'number' ? opt.stock : 0));
                                const optRes = typeof opt.reservedStock === 'number' ? opt.reservedStock : 0;
                                const optAvail = Math.max(0, optPhys - optRes);

                                return (
                                  <span
                                    key={i}
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs border backdrop-blur-sm ${
                                      optPhys === 0
                                        ? 'bg-rose-500/10 text-rose-700 border-rose-500/25 line-through opacity-70'
                                        : optAvail === 0 && optRes > 0
                                        ? 'bg-amber-500/15 text-amber-900 border-amber-500/30 font-semibold'
                                        : optRes > 0
                                        ? 'bg-indigo-50/15 text-indigo-800 border-indigo-500/25 font-medium'
                                        : optAvail <= 2
                                        ? 'bg-amber-50/15 text-amber-800 border-amber-500/25 font-medium'
                                        : 'bg-white/80 text-slate-700 border-white/90'
                                    }`}
                                    title={`${opt.value}: ${optAvail} útiles, ${optRes} en carritos, ${optPhys} físicas`}
                                  >
                                    <span className="font-bold">{opt.value}:</span>
                                    <span>{optAvail}</span>
                                    {optRes > 0 && (
                                      <span className="text-[10px] font-bold text-indigo-700 bg-indigo-100/80 px-1 rounded-sm ml-0.5" title={`${optRes} unidades en carritos de clientes`}>
                                        🛒{optRes}
                                      </span>
                                    )}
                                  </span>
                                );
                              })}
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400 italic">Talla única</span>
                          )}
                        </td>

                        {/* Stock Útil (Vendible) */}
                        <td className="py-3.5 px-4 text-center">
                          <span className={`text-base font-bold tabular-nums ${
                            avail === 0 ? 'text-rose-600' : avail <= 5 ? 'text-amber-600' : 'text-emerald-700'
                          }`}>
                            {avail}
                          </span>
                        </td>

                        {/* En Carritos */}
                        <td className="py-3.5 px-4 text-center">
                          {inCart > 0 ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-500/15 text-indigo-800 border border-indigo-500/30">
                              <span>🛒</span>
                              <span>{inCart}</span>
                            </span>
                          ) : (
                            <span className="text-slate-300 text-xs font-mono">-</span>
                          )}
                        </td>

                        {/* Total Físico */}
                        <td className="py-3.5 px-4 text-center font-bold text-slate-700 text-sm tabular-nums">
                          {physical}
                        </td>

                        {/* Diagnóstico / Estado */}
                        <td className="py-3.5 px-4 text-center">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs border shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] ${badgeStatus.bg}`}
                            title={badgeStatus.tooltip}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${badgeStatus.dot}`} />
                            {badgeStatus.text}
                          </span>
                        </td>

                        {/* Acción */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <AdminInfoButton
                              size="xs"
                              title={product.name}
                              statusTone={physical === 0 ? "error" : inCart > 0 || avail <= 5 ? "warn" : "ok"}
                              items={[
                                { label: "SKU", value: product.sku || "N/A", mono: true },
                                { label: "ID", value: product.id, mono: true },
                                { label: "Sección", value: product.category || "General" },
                                { label: "Marca", value: product.brand || "Colección" },
                                { label: "Diagnóstico", value: badgeStatus.tooltip },
                              ]}
                              align="right"
                              ariaLabel={`Detalles técnicos de ${product.name}`}
                            />
                            <button
                              onClick={() => handleOpenStockEditor(product)}
                              className="px-3.5 py-1.5 bg-slate-900/95 hover:bg-slate-800 text-white text-xs font-semibold rounded-full transition-all shadow-[0_4px_12px_rgba(15,23,42,0.2)] active:scale-[0.98] cursor-pointer"
                            >
                              Ajustar Stock
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* 5. Modal de Ajuste de Stock Físico con desglose de Carritos */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-md flex items-center justify-center p-3 sm:p-4">
          <div className="liquid-glass-bezel w-full max-w-xl">
            <div className="liquid-glass-panel max-h-[90vh] flex flex-col overflow-hidden bg-whit/90 backdrop-blur-2xl animate-in fade-in zoom-in-95 duration-150">
              {/* Cabecera del Modal */}
              <div className="p-4 sm:p-5 border-b border-slate-200/50 flex items-center justify-between shrink-0 bg-white/50">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-white/80 overflow-hidden border border-white/90 flex-shrink-0 shadow-2xs">
                    {selectedProduct.images?.[0] ? (
                      <img src={selectedProduct.images[0]} alt={selectedProduct.name} className="w-full h-full object-cover" />
                    ) : null}
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-slate-900 text-sm sm:text-base leading-tight truncate">{selectedProduct.name}</h3>
                    <p className="text-xs text-slate-500 font-mono mt-0.5 truncate">SKU: {selectedProduct.sku || 'N/A'}</p>
                  </div>
                </div>
                <button
                  onClick={handleCloseStockEditor}
                  className="p-1.5 text-slate-400 hover:text-slate-900 rounded-full hover:bg-white/80 transition-colors shrink-0"
                >
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>

              {/* Explicación de Stock Físico vs Carrito en botón "i" */}
              <div className="px-4 sm:px-6 py-2 bg-white/50 border-b border-white/60 flex items-center justify-between gap-2 shrink-0">
                <span className="text-[11px] font-medium text-slate-500">Stock físico en almacén</span>
                <AdminInfoButton
                  size="xs"
                  badgeText="Cómo se calcula"
                  title="Stock Físico vs Carrito"
                  subtitle="Ajusta el Stock Físico Total en almacén. Las unidades retenidas en carritos se restan automáticamente para calcular el stock vendible."
                  items={[
                    { label: "Vendible", value: "Físico − En carritos" },
                  ]}
                  align="right"
                  ariaLabel="Explicación sobre cálculo de stock"
                />
              </div>

              {/* Contenido / Lista de Opciones */}
              <div className="p-3.5 sm:p-6 overflow-y-auto space-y-3 sm:space-y-4 flex-1">
                <div className="hidden sm:grid grid-cols-12 gap-2 text-xs font-bold text-slate-500 uppercase tracking-wider border-b border-slate-200/50 pb-2">
                  <span className="col-span-4">Talla / Opción</span>
                  <span className="col-span-3 text-center">En Carritos</span>
                  <span className="col-span-5 text-right pr-2">Stock Físico Total</span>
                </div>

                {editingStock.length === 0 ? (
                  <p className="text-sm text-slate-500 py-4 text-center">No hay opciones configuradas.</p>
                ) : (
                  editingStock.map((item) => (
                    <div key={item.id} className="flex flex-col sm:grid sm:grid-cols-12 gap-2 p-3 rounded-xl bg-white/75 border border-white/90 shadow-2xs">
                      {/* Nombre de la Talla */}
                      <div className="sm:col-span-4 flex items-center justify-between sm:block">
                        <span className="font-bold text-slate-900 text-sm">
                          {item.isVariant ? (item.name || 'Variante') : (item.value ? `${item.name}: ${item.value}` : item.name)}
                        </span>
                        <span className="text-[11px] text-emerald-700 font-semibold block sm:mt-0.5">
                          {item.currentAvailStock} útiles disponibles
                        </span>
                      </div>

                      {/* Unidades en Carrito */}
                      <div className="sm:col-span-3 flex items-center justify-between sm:justify-center text-xs">
                        <span className="text-slate-500 sm:hidden">En cestas:</span>
                        {(item.reservedStock || 0) > 0 ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold bg-indigo-500/15 text-indigo-800 border border-indigo-500/30">
                            <span>🛒</span>
                            <span>{item.reservedStock}</span>
                          </span>
                        ) : (
                          <span className="text-slate-400 font-mono">0</span>
                        )}
                      </div>

                      {/* Editor de Stock Físico */}
                      <div className="sm:col-span-5 flex items-center justify-between sm:justify-end gap-2 pt-1 sm:pt-0 border-t sm:border-t-0 border-slate-200/50">
                        <span className="text-xs font-semibold text-slate-700 sm:hidden">Stock Físico Total:</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDecrementPhysical(item.id)}
                            className="w-8 h-8 rounded-lg bg-white border border-slate-200/80 text-slate-700 font-bold hover:bg-slate-50 flex items-center justify-center transition-colors shadow-2xs active:scale-95"
                          >
                            -
                          </button>

                          <input
                            type="number"
                            min="0"
                            value={item.physicalStock}
                            onChange={(e) => handlePhysicalStockChange(item.id, e.target.value)}
                            className="w-16 h-8 text-center text-sm font-bold border border-slate-200/80 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 focus:border-slate-900 bg-white"
                          />

                          <button
                            type="button"
                            onClick={() => handleIncrementPhysical(item.id)}
                            className="w-8 h-8 rounded-lg bg-white border border-slate-200/80 text-slate-700 font-bold hover:bg-slate-50 flex items-center justify-center transition-colors shadow-2xs active:scale-95"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}

                {/* Resumen Total Acumulado */}
                <div className="pt-3 border-t border-slate-200/50 flex justify-between items-center text-xs sm:text-sm bg-white/75 border border-white/90 p-3 rounded-xl">
                  <div>
                    <span className="text-xs text-slate-500 block">Total Físico: <strong>{editingStock.reduce((acc, i) => acc + (i.physicalStock || 0), 0)}</strong></span>
                    <span className="text-xs text-indigo-700 block mt-0.5">En Cestas: <strong>{editingStock.reduce((acc, i) => acc + (i.reservedStock || 0), 0)}</strong></span>
                  </div>
                  <div className="text-right">
                    <span className="text-xs font-semibold text-emerald-800 block">Stock Útil Vendible:</span>
                    <span className="text-lg sm:text-xl font-extrabold text-emerald-700 tabular-nums">
                      {editingStock.reduce((acc, i) => acc + (i.currentAvailStock || 0), 0)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Pie del Modal */}
              <div className="p-3.5 sm:p-4 bg-white/60 border-t border-slate-200/50 flex flex-col-reverse sm:flex-row sm:justify-end gap-2 sm:gap-3 shrink-0">
                <button
                  type="button"
                  onClick={handleCloseStockEditor}
                  className="w-full sm:w-auto px-4 py-2.5 sm:py-2 text-xs sm:text-sm font-semibold text-slate-700 bg-white/80 hover:bg-white border border-white/90 rounded-full transition-colors text-center"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleSaveStock}
                  disabled={isSaving}
                  className="w-full sm:w-auto px-5 py-2.5 sm:py-2 text-xs sm:text-sm font-bold text-white bg-slate-900/95 hover:bg-slate-800 rounded-full disabled:opacity-50 transition-all shadow-[0_6px_18px_-4px_rgba(15,23,42,0.35)] text-center"
                >
                  {isSaving ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
