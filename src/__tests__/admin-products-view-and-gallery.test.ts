import { describe, it, expect, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { BADGE_OPTIONS, getBadgeStyle } from '@/components/admin/ProductTable';

describe('Admin Products View & Product Gallery Arrow Invariants', () => {
  it('1. ProductTable exporta y soporta onToggleFeatured para destacar o quitar destacado desde la vista general', () => {
    const tableFilePath = path.join(process.cwd(), 'components/admin/ProductTable.jsx');
    const content = fs.readFileSync(tableFilePath, 'utf8');

    expect(content).toContain('onToggleFeatured');
    expect(content).toContain('Destacado');
    expect(content).toContain('Destacar');
    expect(content).toContain('Star');
  });

  it('2. ProductTable fija la columna de Acciones (sticky right-0) para que nunca se oculte por zoom o ancho de pantalla', () => {
    const tableFilePath = path.join(process.cwd(), 'components/admin/ProductTable.jsx');
    const content = fs.readFileSync(tableFilePath, 'utf8');

    // Comprobar que tanto el encabezado th como las celdas td de Acciones tienen sticky right-0
    expect(content).toContain('sticky right-0 z-20');
    expect(content).toContain('sticky right-0 z-10');
  });

  it('3. AdminProductsPage conecta handleToggleFeatured con updateAdminProduct', () => {
    const pageFilePath = path.join(process.cwd(), 'app/[locale]/admin/products/page.jsx');
    const content = fs.readFileSync(pageFilePath, 'utf8');

    expect(content).toContain('handleToggleFeatured');
    expect(content).toContain('updateAdminProduct');
    expect(content).toContain('onToggleFeatured={handleToggleFeatured}');
  });

  it('4. ProductDetail mantiene una relación de aspecto estable (galleryAspectRatio) sin cambiar reactivamente al pasar de foto a foto', () => {
    const detailFilePath = path.join(process.cwd(), 'components/storefront/ProductDetail.jsx');
    const content = fs.readFileSync(detailFilePath, 'utf8');

    expect(content).toContain('galleryAspectRatio');
    // Comprobar que no tiene transition-[aspect-ratio] que haga saltar el botón
    expect(content).not.toContain('transition-[aspect-ratio]');
  });

  it('5. Las flechas de navegación de ProductDetail se ocultan cuando el ratón no está sobre las fotos (opacity-0 group-hover:opacity-100)', () => {
    const detailFilePath = path.join(process.cwd(), 'components/storefront/ProductDetail.jsx');
    const content = fs.readFileSync(detailFilePath, 'utf8');

    expect(content).toContain('opacity-0 group-hover:opacity-100');
    expect(content).toContain('pointer-events-none group-hover:pointer-events-auto');
    // Comprobar que se eliminó sm:opacity-75 para que no se quede visible en pantallas de escritorio
    expect(content).not.toContain('sm:opacity-75');
  });

  it('6. Las flechas de navegación en ProductDetail y ProductCard no se mueven hacia abajo al poner el puntero encima (no-tactile-transform)', () => {
    const detailFilePath = path.join(process.cwd(), 'components/storefront/ProductDetail.jsx');
    const cardFilePath = path.join(process.cwd(), 'components/storefront/ProductCard.jsx');
    const cssFilePath = path.join(process.cwd(), 'app/globals.css');

    const detailContent = fs.readFileSync(detailFilePath, 'utf8');
    const cardContent = fs.readFileSync(cardFilePath, 'utf8');
    const cssContent = fs.readFileSync(cssFilePath, 'utf8');

    // Comprobar que tienen la clase no-tactile-transform y hover:!transform-none
    expect(detailContent).toContain('no-tactile-transform');
    expect(detailContent).toContain('hover:!transform-none');
    expect(cardContent).toContain('no-tactile-transform');
    expect(cardContent).toContain('hover:!transform-none');

    // Comprobar que en globals.css se neutraliza el transform translateY en hover
    expect(cssContent).toContain('.no-tactile-transform');
    expect(cssContent).toContain('transform: none !important');
  });

  it('7. ProductTable incluye selector de etiquetas (BADGE_OPTIONS) con Oferta, Novedad, Edición Limitada y Exclusivo', () => {
    const tableFilePath = path.join(process.cwd(), 'components/admin/ProductTable.jsx');
    const content = fs.readFileSync(tableFilePath, 'utf8');

    expect(content).toContain('BADGE_OPTIONS');
    expect(content).toContain('onUpdateBadge');
    expect(content).toContain('ProductBadgeButton');

    const labels = BADGE_OPTIONS.map(b => b.label);
    expect(labels).toContain('Oferta');
    expect(labels).toContain('Novedad');
    expect(labels).toContain('Edición Limitada');
    expect(labels).toContain('Exclusivo');

    // Comprobar asignación de estilos visuales sin emojis
    expect(getBadgeStyle('Oferta').classes).toContain('bg-rose-50');
    expect(getBadgeStyle('Novedad').classes).toContain('bg-blue-50');
    expect(getBadgeStyle('Edición Limitada').classes).toContain('bg-purple-50');
    expect(getBadgeStyle('Exclusivo').classes).toContain('bg-amber-50');
    expect(getBadgeStyle('Oferta').icon).toBe('');
  });

  it('8. AdminProductsPage integra handleUpdateBadge para persistir badge en Firestore vía updateAdminProduct', () => {
    const pageFilePath = path.join(process.cwd(), 'app/[locale]/admin/products/page.jsx');
    const content = fs.readFileSync(pageFilePath, 'utf8');

    expect(content).toContain('handleUpdateBadge');
    expect(content).toContain('onUpdateBadge={handleUpdateBadge}');
    expect(content).toContain('updateAdminProduct(product.id, { badge: cleanBadge }, user)');
  });

  it('9. ProductForm incluye botones de acceso directo para las etiquetas oficiales', () => {
    const formFilePath = path.join(process.cwd(), 'components/admin/ProductForm.jsx');
    const content = fs.readFileSync(formFilePath, 'utf8');

    expect(content).toContain('Oferta');
    expect(content).toContain('Novedad');
    expect(content).toContain('Edición Limitada');
    expect(content).toContain('Exclusivo');
  });

  it('10. ProductTable renderiza botones interactivos para Estado (Activo/Inactivo), Destacado y Etiqueta con selector', () => {
    const tableFilePath = path.join(process.cwd(), 'components/admin/ProductTable.jsx');
    const content = fs.readFileSync(tableFilePath, 'utf8');

    // Botón de Estado Activo / Inactivo
    expect(content).toContain('onToggleActive');
    expect(content).toContain('Activo');
    expect(content).toContain('Inactivo');

    // Botón de Destacado
    expect(content).toContain('onToggleFeatured');

    // Botón de Etiqueta con selector desplegable
    expect(content).toContain('ProductBadgeControl');
    expect(content).toContain('select');
    expect(content).toContain('-- Sin etiqueta --');
    expect(content).toContain('Tag');
  });

  it('11. AdminProductsPage integra handleToggleActive para conmutar estado activo del producto vía updateAdminProduct', () => {
    const pageFilePath = path.join(process.cwd(), 'app/[locale]/admin/products/page.jsx');
    const content = fs.readFileSync(pageFilePath, 'utf8');

    expect(content).toContain('handleToggleActive');
    expect(content).toContain('onToggleActive={handleToggleActive}');
    expect(content).toContain('updateAdminProduct(product.id, { active: nextActive }, user)');
  });

  it('12. Elimina los botones manuales de Sync en ProductTable y AdminProductsPage ya que la sincronización con Stripe es 100% automática al guardar', () => {
    const tableFilePath = path.join(process.cwd(), 'components/admin/ProductTable.jsx');
    const tableContent = fs.readFileSync(tableFilePath, 'utf8');

    // Comprobar que no hay botón manual de "⚡ Sync" en las acciones
    expect(tableContent).not.toContain('⚡ Sync');

    const pageFilePath = path.join(process.cwd(), 'app/[locale]/admin/products/page.jsx');
    const pageContent = fs.readFileSync(pageFilePath, 'utf8');

    // Comprobar que se eliminó el botón manual "Sincronizar con Stripe" del encabezado
    expect(pageContent).not.toContain('Sincronizar con Stripe');

    // Comprobar que el backend de productos ejecuta syncProductToStripe en POST (crear) y PUT (editar)
    const routeFilePath = path.join(process.cwd(), 'app/api/admin/products/route.js');
    const routeContent = fs.readFileSync(routeFilePath, 'utf8');
    expect(routeContent).toContain('syncProductToStripe');
  });
});
