"use client";

import { useRef } from "react";
import PageRenderer from "@/components/builder/PageRenderer";
import useAbout from "@/hooks/useAbout";
import useProducts from "@/hooks/useProducts";
import useCategories from "@/hooks/useCategories";
import useTheme from "@/hooks/useTheme";
import { isDarkColor } from "@/lib/utils/colorContrast";
import LoadingState from "@/components/shared/LoadingState";
import useI18n from "@/hooks/useI18n";

export default function AboutPage() {
  const container = useRef(null);
  const themeContext = useTheme();
  const isDark = themeContext?.resolvedTheme === "dark";
  const { t } = useI18n("About");
  const { aboutData, isLoading } = useAbout("published");
  const { products: featuredProducts, isLoading: isLoadingFeatured } = useProducts(null, "featured");
  const { categories, isLoading: isLoadingCategories } = useCategories();

  const sharedData = {
    products: featuredProducts || [],
    allProducts: featuredProducts || [],
    featuredProducts: featuredProducts || [],
    categories: categories || [],
    isLoadingProducts: isLoadingFeatured,
    isLoadingCategories: isLoadingCategories,
    isDarkTheme: isDark,
  };

  const cleanAboutPage = aboutData ? {
    ...aboutData,
    sections: [...(aboutData.sections || [])].filter((s) => s.enabled !== false),
  } : null;

  const effectiveBg = isDark
    ? "var(--main-bg, #09090b)"
    : aboutData?.backgroundColor && isDarkColor(aboutData.backgroundColor)
    ? "var(--main-bg, #ffffff)"
    : (aboutData?.backgroundColor || "var(--main-bg, #ffffff)");

  return (
    <div 
      ref={container} 
      className="transition-colors duration-300 min-h-screen"
      style={{ backgroundColor: effectiveBg }}
    >
      {!cleanAboutPage ? (
        <div className="min-h-[50vh] flex items-center justify-center">
          <LoadingState message={t("loading", "Cargando historia...")} />
        </div>
      ) : (
        <PageRenderer 
          pageData={cleanAboutPage} 
          sharedData={sharedData} 
          mode="live" 
        />
      )}
    </div>
  );
}
