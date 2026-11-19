/**
 * Inicialización controlada de componentes complejos preinstalados en la plataforma.
 * Garantiza registro estático sin dynamic imports ni inyección de cadenas arbitrarias.
 */
import { registerComplexComponent, isComplexRegistered } from "./registry";
import ExperienceOrbitVariant from "@/components/builder/interactive-complex/ExperienceOrbitVariant";
import AboutHaloVariant from "@/components/builder/interactive-complex/AboutHaloVariant";
import InteractiveGradientBackground from "@/components/builder/InteractiveGradientBackground";
import BrandMarqueeSection from "@/components/builder/BrandMarqueeSection";
import CategoryMarqueeSection from "@/components/builder/CategoryMarqueeSection";
import JaguarPawVariant from "@/components/builder/interactive-complex/JaguarPawVariant";
import RealReviewsSection from "@/components/builder/RealReviewsSection";
import BrandGuaranteeBadge from "@/components/builder/BrandGuaranteeBadge";
import BlackFridaySection from "@/components/builder/BlackFridaySection";

let initialized = false;

export function ensureBuiltinComplexComponents() {
  if (initialized) return;
  initialized = true;

  if (!isComplexRegistered("experience_orbit")) {
    registerComplexComponent("experience_orbit", {
      name: "Órbita Interactiva de Partículas",
      description: "Física de partículas orbitales con aceleración por cursor y shaders WebGL.",
      component: ExperienceOrbitVariant,
      category: "section",
      defaultMetadata: { interactive: true },
    });
  }

  if (!isComplexRegistered("about_halo_3d")) {
    registerComplexComponent("about_halo_3d", {
      name: "Halo 3D Editorial",
      description: "Canvas volumétrico con efecto halo de luz reactiva y profundidad.",
      component: AboutHaloVariant,
      category: "section",
      defaultMetadata: { interactive: true },
    });
  }

  if (!isComplexRegistered("brand_marquee")) {
    registerComplexComponent("brand_marquee", {
      name: "Carrusel de Marcas (Marquee 60 FPS)",
      description: "Carrusel continuo deslizable con aceleración táctil y microiluminación.",
      component: BrandMarqueeSection,
      category: "section",
      defaultMetadata: { touchSwipe: true },
    });
  }

  if (!isComplexRegistered("category_marquee")) {
    registerComplexComponent("category_marquee", {
      name: "Carrusel de Categorías (Marquee 1:1)",
      description: "Carrusel continuo 1:1 autodeslizable de izquierda a derecha con fotografías y enlaces directos a categorías.",
      component: CategoryMarqueeSection,
      category: "section",
      defaultMetadata: { interactive: true, autoSlide: "left-to-right", ratio: "1:1" },
    });
  }

  if (!isComplexRegistered("interactive_gradient")) {
    registerComplexComponent("interactive_gradient", {
      name: "Gradiente Reactivo Mesh",
      description: "Fondo fluido animado con detección de hardware y fallback CSS adaptativo.",
      component: InteractiveGradientBackground,
      category: "background",
      defaultMetadata: { hardwareAdaptive: true },
    });
  }

  if (!isComplexRegistered("jaguar_paw")) {
    registerComplexComponent("jaguar_paw", {
      name: "Huella Jaguar Interactiva",
      description: "Huella bioluminiscente de jaguar de perfil con garras curvas y destello reactivo direccional al cursor.",
      component: JaguarPawVariant,
      category: "section",
      defaultMetadata: { text: "PURO RESET // DEPREDADOR", flashColor: "#FF5E00" },
    });
  }

  if (!isComplexRegistered("real_reviews")) {
    registerComplexComponent("real_reviews", {
      name: "Reseñas Reales de Clientes",
      description: "Carrusel editorial con valoraciones reales publicadas y redirección directa al producto.",
      component: RealReviewsSection,
      category: "element",
      defaultMetadata: { maxItems: 12 },
    });
  }

  if (!isComplexRegistered("brand_guarantee")) {
    registerComplexComponent("brand_guarantee", {
      name: "Sello de Autenticidad y Marcas Originales",
      description: "Distintivo editorial con bordes naranja y conmutación de tema para Marcas Originales y Autenticidad Garantizada.",
      component: BrandGuaranteeBadge,
      category: "element",
      defaultMetadata: {},
    });
  }

  if (!isComplexRegistered("black_friday")) {
    registerComplexComponent("black_friday", {
      name: "Edición Black Friday (Minimalista)",
      description: "Sección editorial minimalista de Black Friday con cuenta atrás tabular, bóveda interactiva y tira de drops del catálogo.",
      component: BlackFridaySection,
      category: "section",
      defaultMetadata: { accentColor: "#FF5E00" },
    });
  }
}

// Auto-inicialización
ensureBuiltinComplexComponents();
