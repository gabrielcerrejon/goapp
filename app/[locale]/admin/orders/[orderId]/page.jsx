"use client";

import { useAuth } from '@/contexts/AuthContext';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import OrderDetailAdmin, { hasSendcloudTakenControl } from '@/components/admin/OrderDetailAdmin';
import LoadingState from '@/components/shared/LoadingState';
import toast from 'react-hot-toast';
import { getAdminOrder, updateAdminOrderStatus, deleteAdminOrder } from '@/services/orders';
import useI18n from '@/hooks/useI18n';

export default function AdminOrderDetailPage() {
  const { orderId } = useParams();
  const { user } = useAuth();
  const router = useRouter();
  const { locale } = useI18n();
  const [order, setOrder] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const fetchOrder = async () => {
    try {
      const data = await getAdminOrder(orderId, user);
      setOrder(data);
    } catch (e) {
      toast.error('Error al cargar pedido');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (orderId) fetchOrder();
  }, [user, orderId]);

  const handleUpdateStatus = async (newStatus) => {
    try {
      await updateAdminOrderStatus(orderId, newStatus, user);
      toast.success('Estado actualizado');
      fetchOrder();
    } catch (e) {
      toast.error('Error al actualizar');
    }
  };

  const isCanceled = String(order?.status || '').toLowerCase().includes('cancel');

  const handleCancelOrder = async () => {
    if (isCanceled) return;
    const confirmed = window.confirm(
      `¿Deseas solicitar la cancelación del pedido #${orderId} y su reembolso íntegro en Stripe?\n\n⚠️ Acción de seguridad económica:\n- Si el pedido está pendiente, se cancela y se expira la sesión de Stripe.\n- Si el pedido ya está pagado, se emite el reembolso total en Stripe y el pedido pasará a cancelado cuando Stripe confirme el evento.`
    );
    if (!confirmed) return;

    try {
      await updateAdminOrderStatus(orderId, 'cancelled', user, {
        reason: 'requested_by_customer',
        justification: 'Cancelación solicitada desde panel de administración',
      });
      toast.success(`Cancelación tramitada con éxito.`);
      fetchOrder();
    } catch (e) {
      console.error('[AdminOrderDetailPage] Error al cancelar pedido:', e);
      toast.error(e?.message || 'Error al tramitar la cancelación');
    }
  };

  if (isLoading) return <LoadingState />;
  if (!order) return <div className="text-slate-500 py-10 text-center">Pedido no encontrado</div>;

  return (
    <div className="w-full max-w-full min-w-0 space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-white/60">
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight break-all">Gestionar Pedido #{orderId}</h1>
        {isCanceled ? (
          <span className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-white/70 backdrop-blur-xl text-slate-500 font-semibold rounded-full border border-white/85 text-xs sm:text-sm cursor-not-allowed shadow-2xs">
            🔒 Pedido Cancelado (Inmutable)
          </span>
        ) : hasSendcloudTakenControl(order) ? (
          <span className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-amber-50/15 backdrop-blur-xl text-amber-900 font-semibold rounded-full border border-amber-300/70 text-xs sm:text-sm cursor-not-allowed shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]" title="Paquete en manos de Sendcloud: no admite modificaciones manuales">
            📦 En manos de Sendcloud (Automático)
          </span>
        ) : (
          <button 
            onClick={handleCancelOrder}
            className="w-full sm:w-auto px-4 py-2 bg-rose-50/15 hover:bg-rose-500/20 backdrop-blur-xl text-rose-700 font-semibold rounded-full border border-rose-300/70 transition-all text-xs sm:text-sm text-center cursor-pointer shadow-[inset_0_1px_0_rgba(255,255,255,0.75)]"
          >
            Cancelar y Reembolsar
          </button>
        )}
      </div>

      {(order.returnId || order.withdrawalRequested) && (
        <div className="p-4 rounded-2xl bg-blue-50/15 backdrop-blur-2xl border border-blue-300/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-blue-950 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
          <div className="flex items-center gap-2">
            <span className="text-base">↩</span>
            <span>
              <strong>Solicitud de Devolución Activa:</strong> Estado actual <strong>{order.returnStatus || 'pending'}</strong>.
            </span>
          </div>
          <Link
            href={`/${locale}/admin/returns?orderId=${orderId}`}
            className="px-4 py-1.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white font-bold transition-colors text-center w-full sm:w-auto shadow-xs"
          >
            Gestionar Devolución &rarr;
          </Link>
        </div>
      )}
      
      <div className="liquid-glass-bezel">
        <div className="liquid-glass-panel rounded-[18px] overflow-hidden">
          <OrderDetailAdmin order={order} onUpdateStatus={handleUpdateStatus} />
        </div>
      </div>
    </div>
  );
}
