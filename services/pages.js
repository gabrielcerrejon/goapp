import { createDefaultHomePage } from "@/lib/builder/schema";
import { DEFAULT_ABOUT_PAGE } from "@/services/about";

export const DEFAULT_PAGE_CONFIGS = {
  home: createDefaultHomePage(),
  about: DEFAULT_ABOUT_PAGE,
  collections: {
    pageId: "collections",
    title: "Colecciones",
    sections: [],
  },
};

