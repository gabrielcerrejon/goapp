"use client";

import { useAuth } from '@/contexts/AuthContext';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import OrderTable from '@/components/admin/OrderTable';
import SendcloudSyncPanel from '@/components/admin/SendcloudSyncPanel';
import AdminInfoButton from '@/components/admin/AdminInfoButton';
import LoadingState from '@/components/shared/LoadingState';
import toast from 'react-hot-toast';
import { getAllOrdersRealtime, deleteAdminOrder, updateAdminOrderStatus, isOrderConfirmedWithLabel } from '@/services/orders';
import useI18n from '@/hooks/useI18n';

export default function AdminOrdersPage() {
  const { user } = useAuth();
  const router = useRouter();
  const { locale } = useI18n();
  const [orders, setOrders] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    const safetyTimer = setTimeout(() => {
      if (isMounted) setIsLoading(false);
    }, 4000);

    let unsubscribe = getAllOrdersRealtime(
      (data) => {
        if (!isMounted) return;
        setOrders(data || []);
        setIsLoading(false);
      },
      (e) => {
        if (!isMounted) return;
        console.error('[AdminOrdersPage] Error al cargar pedidos:', e);
        setIsLoading(false);
      },
      user
    );
    return () => {
      isMounted = false;
      clearTimeout(safetyTimer);
      if (unsubscribe) unsubscribe();
    };
  }, [user]);

  const handleDeleteOrder = async (orderId) => {
    const confirmed = window.confirm(
      `¿Deseas solicitar la cancelación del pedido #${orderId} y el reembolso íntegro en Stripe?\n\n⚠️ Acción de seguridad económica:\n- Si el pedido está pendiente, se cancelará y expirará la sesión de Stripe.\n- Si está pagado, se emitirá el reembolso íntegro en Stripe y el pedido pasará a cancelado cuando Stripe confirme el reembolso.`
    );
    if (!confirmed) return;

    try {
      await updateAdminOrderStatus(orderId, 'cancelled', user, {
        reason: 'requested_by_customer',
        justification: 'Cancelación y reembolso solicitados desde listado de pedidos',
      });
      toast.success(`Cancelación solicitada con éxito.`);
    } catch (e) {
      console.error('[AdminOrdersPage] Error cancelando pedido:', e);
      toast.error(e?.message || 'Error al procesar la cancelación');
    }
  };

  const handleUpdateStatus = async (orderId, newStatus) => {
    try {
      let extra = {};
      if (newStatus === 'cancelled' || newStatus === 'cancelado') {
        const inputReason = window.prompt(
          `⚠️ Cancelación de Pedido y Reembolso en Stripe:\n\nSelecciona el motivo oficial de Stripe:\n1. Solicitado por el cliente / Cambio de opinión\n2. Pedido duplicado\n3. Sospecha de fraude / Cargo no autorizado\n4. Error logístico inesperado / Incidencia`,
          "1"
        );
        if (!inputReason) return;

        const reasonMap = {
          "1": "requested_by_customer",
          "2": "duplicate",
          "3": "fraudulent",
          "4": "error_logistico_inesperado"
        };
        const reason = reasonMap[inputReason.trim()] || "requested_by_customer";

        const inputJustification = window.prompt(
          `Introduce la justificación detallada de la cancelación (se registrará en los metadatos oficiales del reembolso en Stripe):`,
          "Cancelación tramitada desde el panel de administración"
        );
        if (!inputJustification || inputJustification.trim().length < 3) {
          toast.error("Es obligatoria una justificación para emitir el reembolso en Stripe");
          return;
        }

        extra = {
          reason,
          justification: inputJustification.trim(),
        };
      }

      await updateAdminOrderStatus(orderId, newStatus, user, extra);
      toast.success(`Estado del pedido #${orderId} actualizado`);
      setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: newStatus } : o));
    } catch (e) {
      console.error('[AdminOrdersPage] Error actualizando estado:', e);
      toast.error('Error al actualizar el estado del pedido');
    }
  };

  const displayOrders = (orders || []).filter(isOrderConfirmedWithLabel);

  if (isLoading && displayOrders.length === 0) {
    return (
      <div className="w-full max-w-full min-w-0 space-y-5 sm:space-y-6">
        <div className="flex items-center justify-between pb-2 border-b border-white/60">
          <div className="h-7 w-32 bg-slate-200/60 rounded-lg animate-pulse" />
          <div className="h-6 w-20 bg-slate-200/60 rounded-full animate-pulse" />
        </div>
        <div className="liquid-glass-bezel">
          <div className="liquid-glass-panel rounded-[18px] p-8 text-center space-y-3">
            <div className="inline-block w-6 h-6 border-2 border-slate-900 border-t-transparent rounded-full animate-spin" />
            <p className="text-xs font-semibold text-slate-600">Cargando pedidos confirmados...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-full min-w-0 space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-white/60">
        <div className="flex items-center gap-2.5">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">Pedidos</h1>
          <AdminInfoButton
            title="Sincronización y Logística"
            subtitle="Panel técnico de Sendcloud, webhooks y seguimiento de envíos."
            statusTone="neutral"
            align="left"
            widthClass="w-[92vw] sm:w-[460px]"
            ariaLabel="Ver sincronización con Sendcloud"
          >
            <SendcloudSyncPanel />
          </AdminInfoButton>
        </div>
        <span className="text-xs font-semibold px-3 py-1 bg-white/75 backdrop-blur-xl border border-white/90 text-slate-700 rounded-full shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]">
          Total: {displayOrders.length}
        </span>
      </div>

      <div className="liquid-glass-bezel">
        <div className="liquid-glass-panel rounded-[18px] overflow-hidden">
          <OrderTable 
            orders={displayOrders} 
            onViewDetail={(orderId) => router.push(`/${locale}/admin/orders/${orderId}`)} 
            onDeleteOrder={handleDeleteOrder}
            onUpdateStatus={handleUpdateStatus}
          />
        </div>
      </div>
    </div>
  );
}
