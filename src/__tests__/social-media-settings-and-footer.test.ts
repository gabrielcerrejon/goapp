import { describe, it, expect } from "vitest";
import {
  cleanSocialHandle,
  getSocialUrl,
  getSocialDisplayHandle,
  getActiveSocialNetworks,
  SOCIAL_NETWORKS_META,
} from "@/lib/utils/socialMedia";
import defaultStoreConfig from "@/config/store.config";
import { filterStoreConfigByScope } from "@/services/settings";

describe("Panel de Redes Sociales, Enlaces en Footer y Plantillas de Correo", () => {
  describe("1. Normalización de usuarios y construcción de URLs", () => {
    it("limpia arrobas iniciales y espacios en blanco", () => {
      expect(cleanSocialHandle("instagram", "@puroreset.atelier")).toBe("puroreset.atelier");
      expect(cleanSocialHandle("tiktok", "  @puroreset  ")).toBe("puroreset");
      expect(cleanSocialHandle("x", "@@puroreset")).toBe("puroreset");
    });

    it("extrae el usuario si se introduce una URL completa", () => {
      expect(cleanSocialHandle("instagram", "https://www.instagram.com/puroreset.atelier/")).toBe("puroreset.atelier");
      expect(cleanSocialHandle("tiktok", "https://tiktok.com/@puroreset")).toBe("puroreset");
      expect(cleanSocialHandle("x", "https://x.com/puroreset")).toBe("puroreset");
      expect(cleanSocialHandle("youtube", "https://youtube.com/@puroreset")).toBe("puroreset");
    });

    it("construye URLs válidas para todas las plataformas", () => {
      expect(getSocialUrl("instagram", "puroreset.atelier")).toBe("https://instagram.com/puroreset.atelier");
      expect(getSocialUrl("tiktok", "@puroreset")).toBe("https://tiktok.com/@puroreset");
      expect(getSocialUrl("x", "puroreset")).toBe("https://x.com/puroreset");
      expect(getSocialUrl("facebook", "puroreset")).toBe("https://facebook.com/puroreset");
      expect(getSocialUrl("youtube", "puroreset")).toBe("https://youtube.com/@puroreset");
      expect(getSocialUrl("threads", "puroreset")).toBe("https://threads.net/@puroreset");
    });

    it("retorna display handles con prefijo @", () => {
      expect(getSocialDisplayHandle("instagram", "puroreset.atelier")).toBe("@puroreset.atelier");
      expect(getSocialDisplayHandle("tiktok", "@puroreset")).toBe("@puroreset");
      expect(getSocialDisplayHandle("instagram", "")).toBe("");
    });
  });

  describe("2. Filtrado de redes activas", () => {
    it("retorna solo las redes que tienen usuario configurado", () => {
      const socialMedia = {
        instagram: "puroreset.atelier",
        tiktok: "",
        x: "puroreset",
        facebook: "",
        youtube: null,
      };

      const active = getActiveSocialNetworks(socialMedia);
      expect(active).toHaveLength(2);
      expect(active.map((a) => a.id)).toEqual(["instagram", "x"]);
      expect(active[0].url).toBe("https://instagram.com/puroreset.atelier");
      expect(active[0].displayHandle).toBe("@puroreset.atelier");
    });

    it("retorna lista vacía si ninguna red está configurada", () => {
      expect(getActiveSocialNetworks({})).toEqual([]);
      expect(getActiveSocialNetworks(null)).toEqual([]);
      expect(getActiveSocialNetworks({ instagram: "", tiktok: "   " })).toEqual([]);
    });
  });

  describe("3. Configuración por defecto y persistencia", () => {
    it("defaultStoreConfig incluye socialMedia con instagram configurado por defecto a puroreset.atelier", () => {
      expect(defaultStoreConfig.socialMedia).toBeDefined();
      expect(defaultStoreConfig.socialMedia.instagram).toBe("puroreset.atelier");
    });

    it("filterStoreConfigByScope conserva socialMedia en el ámbito público", () => {
      const filtered = filterStoreConfigByScope(defaultStoreConfig, "public");
      expect(filtered.socialMedia).toBeDefined();
      expect(filtered.socialMedia.instagram).toBe("puroreset.atelier");
    });
  });
});
