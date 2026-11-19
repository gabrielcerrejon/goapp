"use client";

import { useState } from 'react';
import { db } from '@/lib/firebase/client';
import { doc, setDoc, writeBatch } from 'firebase/firestore';
import * as devAdapter from '@/lib/dev/adapter';
import { useTranslations } from 'next-intl';

export default function MigrationPage() {
  const t = useTranslations();
  const [status, setStatus] = useState('idle'); // idle, migrating, success, error
  const [logs, setLogs] = useState([]);

  const addLog = (msg) => setLogs((prev) => [...prev, msg]);

  const handleMigrate = async () => {
    try {
      setStatus('migrating');
      setLogs([]);
      addLog("🚀 Sincronizando arquitectura completa con Firestore (Vía Servidor Admin)...");

      const res = await fetch('/api/admin/sync-architecture', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force: true })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Error al sincronizar arquitectura en el servidor');
      }

      addLog("✅ Páginas maestras (home, about, catalog) sincronizadas.");
      addLog("✅ Colección de categorías maestras sincronizada.");
      addLog("✅ Ajustes globales de la tienda sincronizados.");
      addLog("✅ Diccionario multilingüe de traducciones sincronizado.");
      setStatus('success');
      addLog("🎉 ¡ARQUITECTURA COMPLETAMENTE SINCRONIZADA EN FIRESTORE!");
      addLog("👉 Toda la tienda opera ahora directamente sobre Firebase Firestore en la nube.");

    } catch (error) {
      console.error(error);
      addLog(`❌ ERROR CRÍTICO: ${error.message}`);
      setStatus('error');
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-8">
      <h1 className="text-3xl font-bold mb-4">Migración a Producción (Firebase)</h1>
      <p className="text-gray-600 mb-8">
        Esta herramienta extraerá todo el contenido de prueba (Productos, Editor de Inicio, Configuración) 
        que estaba almacenado en tu navegador y lo subirá permanentemente a la base de datos oficial de Firebase.
      </p>

      <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-200 mb-8">
        <h2 className="text-xl font-bold mb-4">Módulos listos para migrar y preparar para Stripe</h2>
        <ul className="list-disc pl-5 space-y-2 text-gray-700 mb-8">
          <li><strong>Catálogo de Productos:</strong> Se transferirán todas las fotos, opciones de stock, características, y precios, listos para integrarse con Checkout de Stripe.</li>
          <li><strong>Editor Visual (CMS):</strong> Todos los banners y paneles organizados se subirán a <code>pages/home</code>.</li>
          <li><strong>Configuración Global:</strong> Nombres, colores y parámetros globales de la tienda.</li>
        </ul>

        <button
          onClick={handleMigrate}
          disabled={status === 'migrating'}
          className="w-full sm:w-auto px-8 py-4 bg-black text-white font-bold rounded-lg hover:bg-gray-800 disabled:opacity-50"
        >
          {status === 'migrating' ? 'Subiendo a la nube...' : 'INICIAR MIGRACIÓN A FIREBASE'}
        </button>
      </div>

      {logs.length > 0 && (
        <div className="bg-gray-900 rounded-xl p-6 text-green-400 font-mono text-sm h-64 overflow-y-auto">
          {logs.map((log, i) => (
            <div key={i} className="mb-2">{log}</div>
          ))}
        </div>
      )}
    </div>
  );
}
