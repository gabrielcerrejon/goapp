"use client";

import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { Sparkles, Zap, Crosshair } from "lucide-react";

/**
 * JaguarPawInteractive
 * Elemento Interactivo Complejo (Tipo B) - Arquitectura Desacoplada High-End
 *
 * Mejoras Canónicas Solicitadas:
 * 1. Transición Progresiva al teñirse de blanco:
 *    - Capa independiente de incandescencia pura (#FFFFFF) que emerge suavemente (fade-in ~220ms)
 *      y se desvanece de manera cinemática (fade-out ~650ms), sin saltos bruscos.
 * 2. Arañazo de 3 Garras Direccionales Fluidas:
 *    - 3 incisiones de corte paralelas (offset -20px, 0px, +20px), esbeltas (strokeWidth ~2.6px),
 *      con ligera curvatura orgánica y trazado progresivo escalonado (stagger) hacia el cursor.
 * 3. Fondo Velvet OLED Puro:
 *    - Cuadrícula eliminada por completo. Atmósfera profunda de espacio negro (#060A14) con halo orgánico.
 * 4. Silueta Canónica 1:1 e Inclinación Sutil (-14°): Preservadas con fidelidad geométrica total.
 */

// Las 9 siluetas vectoriales extraídas y suavizadas con curvas Bézier cúbicas
const PAW_VECTORS = {
  // Almohadilla central plantar (3 lóbulos basales y bóveda superior)
  mainPad:
    "M 397.4 423.4 C 398.3 423.4, 396.5 425.6, 400.0 426.0 C 403.5 426.4, 412.6 425.1, 418.2 426.0 C 423.8 426.9, 426.0 427.3, 433.8 431.2 C 441.6 435.1, 457.2 443.8, 465.0 449.4 C 472.8 455.0, 474.1 455.9, 480.6 465.0 C 487.1 474.1, 497.5 494.5, 504.0 504.0 C 510.5 513.5, 505.3 511.8, 519.6 522.2 C 533.9 532.6, 573.8 555.1, 589.8 566.4 C 605.8 577.7, 609.7 583.3, 615.8 589.8 C 621.9 596.3, 623.2 599.3, 626.2 605.4 C 629.2 611.5, 632.7 618.8, 634.0 626.2 C 635.3 633.6, 635.7 642.2, 634.0 649.6 C 632.3 657.0, 627.9 664.3, 623.6 670.4 C 619.3 676.5, 614.5 680.8, 608.0 686.0 C 601.5 691.2, 595.0 697.3, 584.6 701.6 C 574.2 705.9, 558.6 710.7, 545.6 712.0 C 532.6 713.3, 518.7 711.6, 506.6 709.4 C 494.5 707.2, 481.9 702.5, 472.8 699.0 C 463.7 695.5, 458.9 691.2, 452.0 688.6 C 445.1 686.0, 436.8 684.3, 431.2 683.4 C 425.6 682.5, 420.8 683.8, 418.2 683.4 C 415.6 683.0, 419.5 681.2, 415.6 680.8 C 411.7 680.4, 398.7 680.4, 394.8 680.8 C 390.9 681.2, 394.8 683.0, 392.2 683.4 C 389.6 683.8, 384.8 682.5, 379.2 683.4 C 373.6 684.3, 368.8 684.7, 358.4 688.6 C 348.0 692.5, 328.9 702.5, 316.8 706.8 C 304.7 711.1, 296.4 713.3, 285.6 714.6 C 274.8 715.9, 257.9 715.0, 251.8 714.6 C 245.7 714.2, 253.1 712.9, 249.2 712.0 C 245.3 711.1, 237.1 712.9, 228.4 709.4 C 219.7 705.9, 205.9 697.7, 197.2 691.2 C 188.5 684.7, 181.2 676.9, 176.4 670.4 C 171.6 663.9, 169.9 658.3, 168.6 652.2 C 167.3 646.1, 167.7 640.1, 168.6 634.0 C 169.5 627.9, 170.8 622.3, 173.8 615.8 C 176.8 609.3, 180.3 602.4, 186.8 595.0 C 193.3 587.6, 198.1 582.4, 212.8 571.6 C 227.5 560.8, 262.2 539.5, 275.2 530.0 C 288.2 520.5, 284.3 523.9, 290.8 514.4 C 297.3 504.9, 305.1 484.9, 314.2 472.8 C 323.3 460.7, 334.6 449.4, 345.4 441.6 C 356.2 433.8, 371.0 428.6, 379.2 426.0 C 387.4 423.4, 391.8 426.4, 394.8 426.0 C 397.8 425.6, 396.5 423.4, 397.4 423.4 Z",

  // Las 4 almohadillas digitales en arco
  toePads: [
    // Dedo interior izquierdo
    "M 285.6 160.8 C 289.1 160.4, 298.6 159.1, 303.8 160.8 C 309.0 162.5, 311.6 164.7, 316.8 171.2 C 322.0 177.7, 330.2 191.1, 335.0 199.8 C 339.8 208.5, 339.3 213.2, 345.4 223.2 C 351.5 233.2, 365.3 250.1, 371.4 259.6 C 377.5 269.1, 379.2 273.5, 381.8 280.4 C 384.4 287.3, 386.1 295.6, 387.0 301.2 C 387.9 306.8, 387.4 311.6, 387.0 314.2 C 386.6 316.8, 385.3 312.9, 384.4 316.8 C 383.5 320.7, 384.8 329.8, 381.8 337.6 C 378.8 345.4, 373.6 356.7, 366.2 363.6 C 358.8 370.5, 349.3 376.2, 337.6 379.2 C 325.9 382.2, 307.3 383.5, 296.0 381.8 C 284.7 380.1, 275.6 372.3, 270.0 368.8 C 264.4 365.3, 266.1 366.6, 262.2 361.0 C 258.3 355.4, 251.4 346.7, 246.6 335.0 C 241.8 323.3, 235.8 303.8, 233.6 290.8 C 231.4 277.8, 233.2 263.1, 233.6 257.0 C 234.0 250.9, 235.3 260.0, 236.2 254.4 C 237.1 248.8, 237.5 231.4, 238.8 223.2 C 240.1 215.0, 241.0 211.9, 244.0 205.0 C 247.0 198.1, 252.7 187.7, 257.0 181.6 C 261.3 175.5, 265.7 171.6, 270.0 168.6 C 274.3 165.6, 280.4 164.7, 283.0 163.4 C 285.6 162.1, 282.1 161.2, 285.6 160.8 Z",
    // Dedo interior derecho
    "M 488.4 158.2 C 491.9 157.8, 501.0 156.9, 506.6 158.2 C 512.2 159.5, 516.1 160.8, 522.2 166.0 C 528.3 171.2, 537.8 181.2, 543.0 189.4 C 548.2 197.6, 551.7 209.3, 553.4 215.4 C 555.1 221.5, 552.5 221.5, 553.4 225.8 C 554.3 230.1, 557.7 235.8, 558.6 241.4 C 559.5 247.0, 558.2 256.1, 558.6 259.6 C 559.0 263.1, 560.8 257.9, 561.2 262.2 C 561.6 266.5, 562.9 274.8, 561.2 285.6 C 559.5 296.4, 555.1 315.5, 550.8 327.2 C 546.5 338.9, 540.0 348.9, 535.2 355.8 C 530.4 362.7, 526.5 365.3, 522.2 368.8 C 517.9 372.3, 512.7 374.9, 509.2 376.6 C 505.7 378.3, 508.3 378.8, 501.4 379.2 C 494.5 379.6, 477.6 380.5, 467.6 379.2 C 457.6 377.9, 447.2 373.6, 441.6 371.4 C 436.0 369.2, 437.3 369.7, 433.8 366.2 C 430.3 362.7, 424.7 357.5, 420.8 350.6 C 416.9 343.7, 412.6 332.8, 410.4 324.6 C 408.2 316.4, 406.9 309.9, 407.8 301.2 C 408.7 292.5, 411.7 282.1, 415.6 272.6 C 419.5 263.1, 426.0 252.2, 431.2 244.0 C 436.4 235.8, 441.2 233.2, 446.8 223.2 C 452.4 213.2, 460.2 193.3, 465.0 184.2 C 469.8 175.1, 471.9 172.5, 475.4 168.6 C 478.9 164.7, 483.6 162.5, 485.8 160.8 C 488.0 159.1, 484.9 158.6, 488.4 158.2 Z",
    // Dedo exterior izquierdo
    "M 158.2 306.4 C 161.7 306.8, 169.9 307.3, 176.4 311.6 C 182.9 315.9, 190.7 324.6, 197.2 332.4 C 203.7 340.2, 207.6 349.3, 215.4 358.4 C 223.2 367.5, 236.6 378.8, 244.0 387.0 C 251.4 395.2, 254.8 399.1, 259.6 407.8 C 264.4 416.5, 270.4 429.5, 272.6 439.0 C 274.8 448.5, 273.5 457.6, 272.6 465.0 C 271.7 472.4, 270.0 477.1, 267.4 483.2 C 264.8 489.3, 260.9 496.6, 257.0 501.4 C 253.1 506.2, 251.4 507.9, 244.0 511.8 C 236.6 515.7, 222.8 522.6, 212.8 524.8 C 202.8 527.0, 193.7 527.4, 184.2 524.8 C 174.7 522.2, 163.8 516.1, 155.6 509.2 C 147.4 502.3, 140.4 491.9, 134.8 483.2 C 129.2 474.5, 125.3 466.7, 121.8 457.2 C 118.3 447.7, 115.3 441.6, 114.0 426.0 C 112.7 410.4, 111.8 379.6, 114.0 363.6 C 116.2 347.6, 121.8 338.5, 127.0 329.8 C 132.2 321.1, 140.4 315.1, 145.2 311.6 C 150.0 308.1, 153.4 309.9, 155.6 309.0 C 157.8 308.1, 154.7 306.0, 158.2 306.4 Z",
    // Dedo exterior derecho
    "M 628.8 301.2 C 632.3 301.2, 640.5 300.3, 647.0 303.8 C 653.5 307.3, 663.0 316.8, 667.8 322.0 C 672.6 327.2, 673.0 328.5, 675.6 335.0 C 678.2 341.5, 682.1 346.3, 683.4 361.0 C 684.7 375.7, 683.8 412.6, 683.4 423.4 C 683.0 434.2, 681.2 423.8, 680.8 426.0 C 680.4 428.2, 682.1 430.8, 680.8 436.4 C 679.5 442.0, 677.3 450.7, 673.0 459.8 C 668.7 468.9, 660.9 482.8, 654.8 491.0 C 648.7 499.2, 641.8 504.9, 636.6 509.2 C 631.4 513.5, 627.1 515.3, 623.6 517.0 C 620.1 518.7, 621.9 519.2, 615.8 519.6 C 609.7 520.0, 597.6 521.8, 587.2 519.6 C 576.8 517.4, 561.6 511.4, 553.4 506.6 C 545.2 501.8, 542.1 497.9, 537.8 491.0 C 533.5 484.1, 529.1 475.4, 527.4 465.0 C 525.7 454.6, 525.2 439.4, 527.4 428.6 C 529.6 417.8, 531.7 412.1, 540.4 400.0 C 549.1 387.9, 569.4 368.4, 579.4 355.8 C 589.4 343.2, 593.7 332.8, 600.2 324.6 C 606.7 316.4, 614.1 309.9, 618.4 306.4 C 622.7 302.9, 624.5 304.7, 626.2 303.8 C 627.9 302.9, 625.3 301.2, 628.8 301.2 Z",
  ],

  // Las 4 garras afiladas curvadas
  claws: [
    // Garra dedo interior izquierdo
    "M 306.4 85.4 C 308.1 85.0, 312.9 84.5, 314.2 85.4 C 315.5 86.3, 316.4 85.4, 314.2 90.6 C 312.0 95.8, 302.5 107.1, 301.2 116.6 C 299.9 126.1, 306.0 142.2, 306.4 147.8 C 306.8 153.4, 307.7 150.4, 303.8 150.4 C 299.9 150.4, 288.6 147.4, 283.0 147.8 C 277.4 148.2, 273.5 152.6, 270.0 153.0 C 266.5 153.4, 262.6 154.3, 262.2 150.4 C 261.8 146.5, 264.8 136.5, 267.4 129.6 C 270.0 122.7, 273.5 114.9, 277.8 108.8 C 282.1 102.7, 289.1 96.7, 293.4 93.2 C 297.7 89.7, 301.6 89.3, 303.8 88.0 C 306.0 86.7, 304.7 85.8, 306.4 85.4 Z",
    // Garra dedo interior derecho
    "M 475.4 82.8 C 477.6 82.8, 482.3 81.5, 488.4 85.4 C 494.5 89.3, 505.3 97.5, 511.8 106.2 C 518.3 114.9, 524.8 130.5, 527.4 137.4 C 530.0 144.3, 528.3 145.6, 527.4 147.8 C 526.5 150.0, 525.2 150.8, 522.2 150.4 C 519.2 150.0, 515.3 145.6, 509.2 145.2 C 503.1 144.8, 489.3 153.4, 485.8 147.8 C 482.3 142.2, 490.1 121.8, 488.4 111.4 C 486.7 101.0, 477.6 90.2, 475.4 85.4 C 473.2 80.6, 473.2 82.8, 475.4 82.8 Z",
    // Garra dedo exterior izquierdo
    "M 160.8 231.0 C 162.1 231.0, 166.4 229.7, 166.0 233.6 C 165.6 237.5, 159.5 248.3, 158.2 254.4 C 156.9 260.5, 156.9 264.4, 158.2 270.0 C 159.5 275.6, 164.7 283.9, 166.0 288.2 C 167.3 292.5, 169.0 294.7, 166.0 296.0 C 163.0 297.3, 153.0 294.7, 147.8 296.0 C 142.6 297.3, 138.7 302.5, 134.8 303.8 C 130.9 305.1, 126.1 306.0, 124.4 303.8 C 122.7 301.6, 123.1 297.7, 124.4 290.8 C 125.7 283.9, 130.0 268.7, 132.2 262.2 C 134.4 255.7, 133.1 256.6, 137.4 251.8 C 141.7 247.0, 154.3 237.1, 158.2 233.6 C 162.1 230.1, 159.5 231.0, 160.8 231.0 Z",
    // Garra dedo exterior derecho
    "M 628.8 225.8 C 630.5 225.8, 634.4 224.9, 639.2 228.4 C 644.0 231.9, 652.2 237.1, 657.4 246.6 C 662.6 256.1, 668.2 277.4, 670.4 285.6 C 672.6 293.8, 670.8 293.8, 670.4 296.0 C 670.0 298.2, 671.3 299.5, 667.8 298.6 C 664.3 297.7, 655.7 292.1, 649.6 290.8 C 643.5 289.5, 634.9 291.2, 631.4 290.8 C 627.9 290.4, 629.2 289.9, 628.8 288.2 C 628.4 286.5, 627.5 284.7, 628.8 280.4 C 630.1 276.1, 635.3 267.0, 636.6 262.2 C 637.9 257.4, 637.9 257.4, 636.6 251.8 C 635.3 246.2, 630.1 232.7, 628.8 228.4 C 627.5 224.1, 627.1 225.8, 628.8 225.8 Z",
  ],
};

export default function JaguarPawInteractive({
  text = "PURO RESET // DEPREDADOR",
  flashColor = "#FF5E00",
  isDarkTheme: isDarkThemeProp,
  isEditMode = false,
  isSelected = false,
  onSelect = () => {},
}) {
  const containerRef = useRef(null);
  const pawGraphicRef = useRef(null);

  const [mousePos, setMousePos] = useState({ x: 0, y: 0, relX: 0.5, relY: 0.5 });
  const [targetTilt, setTargetTilt] = useState({ x: 0, y: 0 });
  const [currentTilt, setCurrentTilt] = useState({ x: 0, y: 0 });
  const [isHovered, setIsHovered] = useState(false);
  const [flash, setFlash] = useState(null);
  const [isWhiteSurgeActive, setIsWhiteSurgeActive] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [isClientDark, setIsClientDark] = useState(true);

  // Sincronización reactiva del tema (Light vs Dark) tanto en storefront como en editor
  useEffect(() => {
    const checkDark = () => {
      if (typeof isDarkThemeProp === "boolean") {
        setIsClientDark(isDarkThemeProp);
        return;
      }
      if (typeof document !== "undefined") {
        const isElementDark = Boolean(
          containerRef.current?.closest(".dark") ||
          document.documentElement.classList.contains("dark")
        );
        setIsClientDark(isElementDark);
      }
    };

    checkDark();

    if (typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
      const observer = new MutationObserver(checkDark);
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
      window.addEventListener("theme_changed", checkDark);
      return () => {
        observer.disconnect();
        window.removeEventListener("theme_changed", checkDark);
      };
    }
  }, [isDarkThemeProp]);

  const isDark = typeof isDarkThemeProp === "boolean" ? isDarkThemeProp : isClientDark;

  // Normalizar color hex a formato rgb (ej. "255, 94, 0")
  const hexToRgb = (hex, fallback = "255, 94, 0") => {
    if (!hex || typeof hex !== "string") return fallback;
    const clean = hex.replace("#", "").trim();
    if (clean.length === 3) {
      const r = parseInt(clean[0] + clean[0], 16);
      const g = parseInt(clean[1] + clean[1], 16);
      const b = parseInt(clean[2] + clean[2], 16);
      return `${r}, ${g}, ${b}`;
    }
    if (clean.length === 6) {
      const r = parseInt(clean.slice(0, 2), 16);
      const g = parseInt(clean.slice(2, 4), 16);
      const b = parseInt(clean.slice(4, 6), 16);
      return `${r}, ${g}, ${b}`;
    }
    return fallback;
  };

  const rgbStr = hexToRgb(flashColor);

  // Detección de preferencia de movimiento reducido
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReducedMotion(mq.matches);
    const handler = (e) => setPrefersReducedMotion(e.matches);
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", handler);
      return () => mq.removeEventListener("change", handler);
    }
  }, []);

  // Seguimiento suave del ratón
  const handleMouseMove = useCallback((e) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const relX = x / rect.width;
    const relY = y / rect.height;

    setMousePos({ x, y, relX, relY });

    if (!prefersReducedMotion) {
      // Inclinación 3D máxima muy sutil: ~8° en X y ~12° en Y
      setTargetTilt({
        x: (relY - 0.5) * -10,
        y: (relX - 0.5) * 14,
      });
    }
  }, [prefersReducedMotion]);

  const handleMouseLeave = useCallback(() => {
    setIsHovered(false);
    setTargetTilt({ x: 0, y: 0 });
  }, []);

  // Bucle lerp (0.06) para suavizado cinemático
  useEffect(() => {
    if (prefersReducedMotion) return;
    let animId;
    const lerpLoop = () => {
      setCurrentTilt((prev) => {
        const nextX = prev.x + (targetTilt.x - prev.x) * 0.06;
        const nextY = prev.y + (targetTilt.y - prev.y) * 0.06;
        return { x: nextX, y: nextY };
      });
      animId = requestAnimationFrame(lerpLoop);
    };
    animId = requestAnimationFrame(lerpLoop);
    return () => cancelAnimationFrame(animId);
  }, [targetTilt, prefersReducedMotion]);

  // Disparo canónico del fogonazo, arañazo de 3 garras y teñido progresivo de blanco
  const triggerInteraction = useCallback((clientX, clientY) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const clickX = clientX - rect.left;
    const clickY = clientY - rect.top;

    let originX = rect.width * 0.5;
    let originY = rect.height * 0.5;

    if (pawGraphicRef.current) {
      const pRect = pawGraphicRef.current.getBoundingClientRect();
      originX = pRect.left + pRect.width * 0.5 - rect.left;
      originY = pRect.top + pRect.height * 0.5 - rect.top;
    }

    const dx = clickX - originX;
    const dy = clickY - originY;
    // Ángulo direccional desde el origen hacia el cursor; si coincide exactamente, inclinación felina a -35°
    const angle = Math.hypot(dx, dy) > 2 ? Math.atan2(dy, dx) * (180 / Math.PI) : -35;
    const distance = Math.hypot(dx, dy);

    const flashId = Date.now();
    setFlash({
      id: flashId,
      originX,
      originY,
      targetX: clickX,
      targetY: clickY,
      angle,
      distance: Math.max(distance, 180),
    });

    // 1. Teñido de blanco PROGRESIVO:
    // Sube a máxima incandescencia en 200ms y luego se relaja suavemente durante 600ms
    setIsWhiteSurgeActive(true);
    setTimeout(() => {
      setIsWhiteSurgeActive(false);
    }, 280);

    // Limpieza del fogonazo completo tras 900ms
    setTimeout(() => {
      setFlash((current) => (current?.id === flashId ? null : current));
    }, 900);
  }, []);

  const handleClick = (e) => {
    triggerInteraction(e.clientX, e.clientY);
  };

  // Delegación de eventos en la sección anfitriona para que los clics y movimientos sean reactivos
  // INCLUSO si se han añadido textos, imágenes u otros elementos adyacentes por encima de la huella
  useEffect(() => {
    const hostEl =
      containerRef.current?.closest(".interactive-paw-host") ||
      containerRef.current?.closest("section[id]") ||
      containerRef.current?.parentElement?.parentElement;

    if (!hostEl) return;

    const onHostPointerMove = (e) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const relX = Math.max(0, Math.min(1, x / rect.width));
      const relY = Math.max(0, Math.min(1, y / rect.height));

      setMousePos({ x, y, relX, relY });

      if (!prefersReducedMotion) {
        setTargetTilt({
          x: (relY - 0.5) * -10,
          y: (relX - 0.5) * 14,
        });
      }
    };

    const onHostEnter = () => setIsHovered(true);
    const onHostLeave = () => {
      setIsHovered(false);
      setTargetTilt({ x: 0, y: 0 });
    };

    const onHostClick = (e) => {
      // Disparar siempre la animación reactiva de la garra en el punto exacto pulsado
      triggerInteraction(e.clientX, e.clientY);
    };

    hostEl.addEventListener("pointermove", onHostPointerMove, { passive: true });
    hostEl.addEventListener("pointerenter", onHostEnter, { passive: true });
    hostEl.addEventListener("pointerleave", onHostLeave, { passive: true });
    // Usamos capture: true para asegurar que clics sobre elementos hijos (textos, cajas) siempre activen la garra
    hostEl.addEventListener("click", onHostClick, { capture: true });

    return () => {
      hostEl.removeEventListener("pointermove", onHostPointerMove);
      hostEl.removeEventListener("pointerenter", onHostEnter);
      hostEl.removeEventListener("pointerleave", onHostLeave);
      hostEl.removeEventListener("click", onHostClick, { capture: true });
    };
  }, [prefersReducedMotion, triggerInteraction]);

  // Cálculo geométrico de las 3 GARRAS DEL ARAÑAZO (centradas exactamente en el puntero del ratón)
  const clawSlashes = useMemo(() => {
    if (!flash) return [];
    const { originX, originY, targetX, targetY, angle } = flash;
    const rad = (angle * Math.PI) / 180;
    const dirX = Math.cos(rad);
    const dirY = Math.sin(rad);
    const perpX = -Math.sin(rad);
    const perpY = Math.cos(rad);

    // 3 garras paralelas con separación armónica elegante (~20px entre cada incisión)
    const offsets = [-20, 0, 20];
    const halfLen = 65; // Longitud total de corte de cada garra (~130px), centrada en el cursor

    return offsets.map((off, idx) => {
      // Centro de cada incisión desplazado perpendicularmente en torno al puntero del ratón
      const cx = targetX + perpX * off;
      const cy = targetY + perpY * off;

      // Extremos de la garra atravesando la posición exacta del clic
      const p1x = cx - dirX * halfLen;
      const p1y = cy - dirY * halfLen;
      const p2x = cx + dirX * halfLen;
      const p2y = cy + dirY * halfLen;

      // Ligero arco felino orgánico curvado
      const midX = cx + perpX * 8;
      const midY = cy + perpY * 8;

      const len = Math.hypot(p2x - p1x, p2y - p1y);
      const d = `M ${p1x.toFixed(1)} ${p1y.toFixed(1)} Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${p2x.toFixed(1)} ${p2y.toFixed(1)}`;

      return {
        id: `claw-slash-${flash.id}-${idx}`,
        d,
        length: Math.max(len, 140),
        delay: idx * 35, // Escalonado cinemático suave entre las 3 garras
        p2x,
        p2y,
      };
    });
  }, [flash]);

  return (
    <section
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={handleMouseLeave}
      onClick={handleClick}
      aria-label={text || "Silueta interactiva de la garra de jaguar PURO RESET"}
      className="relative w-full h-full min-h-[300px] sm:min-h-[350px] lg:min-h-[400px] bg-white dark:bg-[#060A14] text-neutral-900 dark:text-white overflow-hidden select-none cursor-crosshair flex items-center justify-center border-t border-b border-neutral-200/80 dark:border-white/5 transition-colors duration-500"
      style={{
        "--flash-color": flashColor,
        "--flash-rgb": rgbStr,
        backgroundColor: isDark ? "#060A14" : "var(--main-bg, #ffffff)",
      }}
    >
      {/* 1. HALO AMBIENTAL PROFUNDO REACTIVO (ESTILO CORUXWEB - SIN CUADRÍCULA) */}
      <div
        className="absolute inset-0 pointer-events-none transition-opacity duration-700 ease-out z-0"
        style={{
          background: `radial-gradient(ellipse 65% 55% at ${
            mousePos.x || "50%"
          }px ${mousePos.y || "50%"}px, rgba(${rgbStr}, ${
            flash ? (isDark ? 0.35 : 0.28) : isHovered ? (isDark ? 0.16 : 0.09) : (isDark ? 0.08 : 0.04)
          }) 0%, rgba(${rgbStr}, 0.02) 45%, transparent 70%)`,
        }}
        aria-hidden="true"
      />

      {/* 2. ARAÑAZO DE 3 GARRAS Y FOGONAZO DIRECCIONAL REACTIVO */}
      {flash && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden z-30" aria-hidden="true">
          {/* A. Núcleo fulgurante suave en el origen */}
          <div
            className="absolute rounded-full pointer-events-none animate-ping"
            style={{
              left: `${flash.originX}px`,
              top: `${flash.originY}px`,
              width: "140px",
              height: "140px",
              transform: "translate(-50%, -50%)",
              background: `radial-gradient(circle, #ffffff 0%, rgba(${rgbStr}, 0.85) 30%, transparent 70%)`,
              animationDuration: "0.55s",
            }}
          />

          {/* B. SVG CON LAS 3 GARRAS DEL ARAÑAZO (DELGADAS, SUAVES, FLUIDAS) */}
          <svg className="absolute inset-0 w-full h-full pointer-events-none overflow-visible">
            <defs>
              <filter id="slashGlowFilter" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="3" result="blur1" />
                <feGaussianBlur stdDeviation="8" result="blur2" />
                <feMerge>
                  <feMergeNode in="blur2" />
                  <feMergeNode in="blur1" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {clawSlashes.map((slash) => (
              <g key={slash.id} filter="url(#slashGlowFilter)">
                {/* Aura exterior luminosa del corte */}
                <path
                  d={slash.d}
                  fill="none"
                  stroke={flashColor}
                  strokeWidth="5.5"
                  strokeLinecap="round"
                  style={{
                    strokeDasharray: slash.length,
                    strokeDashoffset: slash.length,
                    animation: "clawSlashRake 0.75s cubic-bezier(0.16, 1, 0.3, 1) forwards",
                    animationDelay: `${slash.delay}ms`,
                    opacity: 0.65,
                  }}
                />
                {/* Filo afilado: en modo oscuro blanco ultra-brillante, en modo claro corte obsidiana afilado con resplandor neón */}
                <path
                  d={slash.d}
                  fill="none"
                  stroke={isDark ? "#FFFFFF" : "#0A0F1A"}
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  style={{
                    strokeDasharray: slash.length,
                    strokeDashoffset: slash.length,
                    animation: "clawSlashRake 0.75s cubic-bezier(0.16, 1, 0.3, 1) forwards",
                    animationDelay: `${slash.delay}ms`,
                  }}
                />
              </g>
            ))}
          </svg>

          {/* C. Onda de choque expansiva suave centrada en el impacto del cursor */}
          <div
            className="absolute rounded-full pointer-events-none"
            style={{
              left: `${flash.targetX}px`,
              top: `${flash.targetY}px`,
              transform: "translate(-50%, -50%)",
              border: `1.5px solid ${isDark ? "rgba(255, 255, 255, 0.85)" : `rgba(${rgbStr}, 0.85)`}`,
              boxShadow: `0 0 25px rgba(${rgbStr}, 0.7), inset 0 0 15px rgba(${rgbStr}, 0.35)`,
              animation: "jaguarShockwave 0.75s cubic-bezier(0.15, 0.85, 0.35, 1) forwards",
            }}
          />

          {/* D. Destello focal suave en el cursor */}
          <div
            className="absolute rounded-full pointer-events-none"
            style={{
              left: `${flash.targetX}px`,
              top: `${flash.targetY}px`,
              width: "80px",
              height: "80px",
              transform: "translate(-50%, -50%)",
              background: `radial-gradient(circle, #ffffff 0%, rgba(${rgbStr}, 0.75) 40%, transparent 75%)`,
              boxShadow: `0 0 24px rgba(${rgbStr}, 0.8)`,
              animation: "jaguarBeamDecay 0.5s ease-out forwards",
            }}
          />
        </div>
      )}

      {/* 3. SILUETA PURA, ELEMENTAL Y GRÁFICA DE LA HUELLA Y GARRAS (ÚNICO ELEMENTO VISUAL) */}
      <div
        ref={pawGraphicRef}
        className="w-full h-full relative z-10 flex items-center justify-center select-none py-4 sm:py-6 px-4"
        style={{
          transform: prefersReducedMotion
            ? "none"
            : `perspective(1200px) rotateX(${currentTilt.x.toFixed(2)}deg) rotateY(${currentTilt.y.toFixed(2)}deg)`,
          transformStyle: "preserve-3d",
          willChange: "transform",
        }}
      >
        {/* Halo ambiental suave detrás del artwork de la huella */}
        <div
          aria-hidden="true"
          className="absolute w-[320px] sm:w-[420px] lg:w-[500px] h-[320px] sm:h-[420px] lg:h-[500px] rounded-full pointer-events-none transition-all duration-700 -z-10"
          style={{
            background: `radial-gradient(circle at 50% 50%, rgba(${rgbStr}, ${
              flash ? (isDark ? 0.42 : 0.32) : isHovered ? (isDark ? 0.22 : 0.14) : (isDark ? 0.12 : 0.06)
            }) 0%, rgba(${rgbStr}, 0.02) 45%, transparent 70%)`,
            filter: "blur(40px)",
            transform: "translate3d(0, 0, -20px)",
          }}
        />

        {/* SVG PURO DE LA HUELLA: SILUETA CANÓNICA 1:1 CON BORDE RADIANTE LUMINOSO E INCLINACIÓN SUTIL (-14°) */}
        <svg
          viewBox="0 0 800 800"
          className="w-full max-w-[300px] sm:max-w-[360px] lg:max-w-[420px] h-auto max-h-[340px] sm:max-h-[390px] overflow-visible select-none drop-shadow-2xl transition-transform duration-300"
          style={{
            filter: `drop-shadow(0 0 ${isWhiteSurgeActive ? "45px" : isHovered ? "28px" : "18px"} rgba(${
              isWhiteSurgeActive ? (isDark ? "255, 255, 255" : rgbStr) : rgbStr
            }, ${isWhiteSurgeActive ? 0.95 : isHovered ? (isDark ? 0.75 : 0.6) : (isDark ? 0.5 : 0.35)}))`,
            transition: "filter 0.4s ease-out",
          }}
        >
          <defs>
              {/* Gradiente Obsidian de fondo para el interior de las almohadillas */}
              <linearGradient id="pawObsidianGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#141D2D" />
                <stop offset="50%" stopColor="#0A0F1A" />
                <stop offset="100%" stopColor="#04060C" />
              </linearGradient>

              {/* Gradiente LUMINOSO base para el borde brillante de la huella */}
              <linearGradient id="pawRimNeonGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="35%" stopColor={flashColor} />
                <stop offset="85%" stopColor={flashColor} />
                <stop offset="100%" stopColor="#FFFFFF" />
              </linearGradient>

              {/* Filtro de resplandor para el borde brillante */}
              <filter id="jaguarGlowFilter" x="-20%" y="-20%" width="140%" height="140%">
                <feGaussianBlur stdDeviation="4" result="blur1" />
                <feGaussianBlur stdDeviation="12" result="blur2" />
                <feMerge>
                  <feMergeNode in="blur2" />
                  <feMergeNode in="blur1" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* GRUPO CON INCLINACIÓN SUTIL (-14deg) ALREDEDOR DEL CENTRO (400, 400) */}
            <g
              transform="rotate(-14 400 400)"
              filter="url(#jaguarGlowFilter)"
              className="transition-all duration-300"
            >
              {/* 1. ALMOHADILLA PRINCIPAL (BASE DE LA HUELLA) */}
              <path
                d={PAW_VECTORS.mainPad}
                fill="url(#pawObsidianGrad)"
                stroke="url(#pawRimNeonGrad)"
                strokeWidth={isHovered ? "3.6" : "2.8"}
                strokeLinejoin="round"
                strokeLinecap="round"
                className="transition-all duration-300 cursor-pointer"
              />
              {/* Capa de destello blanco PROGRESIVO en la almohadilla principal */}
              <path
                d={PAW_VECTORS.mainPad}
                fill="none"
                stroke="#FFFFFF"
                strokeWidth={isHovered ? "4.5" : "3.8"}
                strokeLinejoin="round"
                strokeLinecap="round"
                className="pointer-events-none"
                style={{
                  opacity: isWhiteSurgeActive ? 1 : 0,
                  transition: isWhiteSurgeActive
                    ? "opacity 0.22s ease-out"
                    : "opacity 0.65s cubic-bezier(0.22, 1, 0.36, 1)",
                }}
              />

              {/* 2. LAS 4 ALMOHADILLAS DIGITALES EN ARCO */}
              {PAW_VECTORS.toePads.map((pathD, idx) => (
                <React.Fragment key={`toe-${idx}`}>
                  <path
                    d={pathD}
                    fill="url(#pawObsidianGrad)"
                    stroke="url(#pawRimNeonGrad)"
                    strokeWidth={isHovered ? "3.6" : "2.8"}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    className="transition-all duration-300 cursor-pointer"
                  />
                  {/* Capa de destello blanco PROGRESIVO en dedos */}
                  <path
                    d={pathD}
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth={isHovered ? "4.5" : "3.8"}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    className="pointer-events-none"
                    style={{
                      opacity: isWhiteSurgeActive ? 1 : 0,
                      transition: isWhiteSurgeActive
                        ? "opacity 0.22s ease-out"
                        : "opacity 0.65s cubic-bezier(0.22, 1, 0.36, 1)",
                    }}
                  />
                </React.Fragment>
              ))}

              {/* 3. LAS 4 GARRAS AFILADAS CURVADAS */}
              {PAW_VECTORS.claws.map((pathD, idx) => (
                <React.Fragment key={`claw-${idx}`}>
                  <path
                    d={pathD}
                    fill="url(#pawObsidianGrad)"
                    stroke="url(#pawRimNeonGrad)"
                    strokeWidth={isHovered ? "3.2" : "2.4"}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    className="transition-all duration-300 cursor-pointer"
                  />
                  {/* Capa de destello blanco PROGRESIVO en garras */}
                  <path
                    d={pathD}
                    fill="none"
                    stroke="#FFFFFF"
                    strokeWidth={isHovered ? "4.2" : "3.4"}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    className="pointer-events-none"
                    style={{
                      opacity: isWhiteSurgeActive ? 1 : 0,
                      transition: isWhiteSurgeActive
                        ? "opacity 0.22s ease-out"
                        : "opacity 0.65s cubic-bezier(0.22, 1, 0.36, 1)",
                    }}
                  />
                </React.Fragment>
              ))}
            </g>
          </svg>
        </div>

      {/* ESTILOS CSS CLAVE PARA EL ARAÑAZO DE 3 GARRAS Y DESTELO */}
      <style>{`
        @keyframes clawSlashRake {
          0% {
            stroke-dashoffset: 100%;
            opacity: 0;
          }
          15% {
            opacity: 1;
          }
          65% {
            stroke-dashoffset: 0;
            opacity: 1;
          }
          100% {
            stroke-dashoffset: 0;
            opacity: 0;
          }
        }
        @keyframes jaguarBeamDecay {
          0% {
            opacity: 1;
            transform: translate(-50%, -50%) scale(0.6);
          }
          100% {
            opacity: 0;
            transform: translate(-50%, -50%) scale(1.4);
          }
        }
        @keyframes jaguarShockwave {
          0% {
            width: 30px;
            height: 30px;
            opacity: 1;
          }
          100% {
            width: 650px;
            height: 650px;
            opacity: 0;
          }
        }
      `}</style>
    </section>
  );
}
