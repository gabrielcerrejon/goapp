"use client";

import { useState, useEffect } from "react";
import { fetchPublicHomepage } from "@/services/homepage";

export default function useHomepage(mode = "published") {
  const [page, setPage] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let mounted = true;
    const controller = new AbortController();
    setIsLoading(true);
    setError(null);

    fetchPublicHomepage(mode, { signal: controller.signal })
      .then((result) => {
        if (!mounted) return;
        setPage(result);
        setIsLoading(false);
      })
      .catch((fetchError) => {
        if (!mounted || fetchError?.name === "AbortError") return;
        setError(fetchError);
        setIsLoading(false);
      });

    return () => {
      mounted = false;
      controller.abort();
    };
  }, [mode]);

  return { page, isLoading, error };
}
