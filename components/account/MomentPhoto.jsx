"use client";

import React, { useEffect, useState } from "react";
import { Image as ImageIcon, RefreshCw } from "lucide-react";
import { getMomentPhotoObjectUrl } from "@/services/moments";

/**
 * Shared private Moment photo renderer.
 * - In dev mode (or direct URLs), renders `moment.photoUrl` directly.
 * - In production, resolves `moment.photoPath` via authenticated `/api/account/moments/photo`
 *   using `getMomentPhotoObjectUrl`, with safe timeout & retry support.
 */
export default function MomentPhoto({ moment, alt, className = "", compactError = false }) {
  const directUrl = moment?.photoUrl || "";
  const photoPath = moment?.photoPath || "";

  const [src, setSrc] = useState(directUrl);
  const [status, setStatus] = useState(
    directUrl ? "loaded" : photoPath ? "loading" : "error"
  );
  const [retryIndex, setRetryIndex] = useState(0);

  useEffect(() => {
    let cancelled = false;

    if (directUrl) {
      setSrc(directUrl);
      setStatus("loaded");
      return undefined;
    }

    if (!photoPath) {
      setSrc("");
      setStatus("error");
      return undefined;
    }

    setStatus("loading");

    const safetyTimer = setTimeout(() => {
      if (!cancelled) {
        setStatus((prev) => (prev === "loading" ? "error" : prev));
      }
    }, 10000);

    getMomentPhotoObjectUrl(photoPath)
      .then((url) => {
        if (cancelled) return;
        clearTimeout(safetyTimer);
        if (url) {
          setSrc(url);
          setStatus("loaded");
        } else {
          setStatus("error");
        }
      })
      .catch(() => {
        if (cancelled) return;
        clearTimeout(safetyTimer);
        setStatus("error");
      });

    return () => {
      cancelled = true;
      clearTimeout(safetyTimer);
    };
  }, [directUrl, photoPath, retryIndex]);

  if (status === "error") {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center p-3 bg-neutral-100 dark:bg-neutral-900 text-neutral-500 dark:text-neutral-400 gap-1.5">
        <ImageIcon className="w-5 h-5 opacity-50" aria-hidden="true" />
        {!compactError && (
          <span className="text-sm font-sans text-center">No disponible</span>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setRetryIndex((i) => i + 1);
          }}
          className="min-h-[44px] min-w-[44px] px-2.5 text-sm font-medium underline underline-offset-2 hover:text-neutral-950 dark:hover:text-white transition-colors cursor-pointer inline-flex items-center justify-center gap-1"
          aria-label="Reintentar carga de foto"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Reintentar</span>
        </button>
      </div>
    );
  }

  if (!src) {
    return (
      <div
        className="w-full h-full bg-neutral-100 dark:bg-neutral-900 motion-safe:animate-pulse"
        aria-hidden="true"
      />
    );
  }

  // eslint-disable-next-line @next/next/no-img-element
  return (
    <img
      src={src}
      alt={alt || moment?.title || "Momento"}
      loading="lazy"
      decoding="async"
      className={className}
      onLoad={() => setStatus("loaded")}
      onError={() => setStatus("error")}
    />
  );
}
