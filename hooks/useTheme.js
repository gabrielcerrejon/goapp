"use client";

import { useTheme as useThemeFromContext } from "@/contexts/ThemeContext";

export function useTheme() {
  return useThemeFromContext();
}

export default useTheme;
