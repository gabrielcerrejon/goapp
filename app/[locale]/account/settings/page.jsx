"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import useI18n from "@/hooks/useI18n";
import LoadingState from "@/components/shared/LoadingState";

export default function SettingsPage() {
  const router = useRouter();
  const { locale } = useI18n();

  useEffect(() => {
    router.replace(`/${locale || 'es-ES'}/account/profile`);
  }, [router, locale]);

  return <LoadingState />;
}
