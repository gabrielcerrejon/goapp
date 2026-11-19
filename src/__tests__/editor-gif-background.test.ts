import { describe, it, expect, vi } from "vitest";
import {
  MAX_BACKGROUND_GIF_SIZE,
  MAX_BACKGROUND_IMAGE_SIZE,
  readGifAsDataUrl,
  processAndUploadBackgroundImage,
} from "@/lib/utils/imageOptimizer";
import fs from "fs";
import path from "path";

describe("Soporte de GIFs de Fondo en el Editor y Portadas de Categorías (Límite 5MB)", () => {
  it("define el límite de tamaño para GIFs animados en 5 MB exactos", () => {
    expect(MAX_BACKGROUND_GIF_SIZE).toBe(5 * 1024 * 1024);
    expect(MAX_BACKGROUND_IMAGE_SIZE).toBe(10 * 1024 * 1024);
  });

  it("readGifAsDataUrl rechaza archivos GIF superiores a 5 MB", async () => {
    const fakeOversizedGif = {
      name: "animacion-grande.gif",
      type: "image/gif",
      size: 5.5 * 1024 * 1024, // 5.5 MB
    } as unknown as File;

    await expect(readGifAsDataUrl(fakeOversizedGif)).rejects.toThrow(
      "El archivo GIF excede el tamaño máximo permitido de 5 MB."
    );
  });

  it("processAndUploadBackgroundImage rechaza GIFs que superan los 5 MB", async () => {
    const fakeOversizedGif = {
      name: "hero-animado.gif",
      type: "image/gif",
      size: 6 * 1024 * 1024,
    } as unknown as File;

    await expect(processAndUploadBackgroundImage(fakeOversizedGif)).rejects.toThrow(
      "El archivo GIF excede el tamaño máximo permitido de 5 MB."
    );
  });

  it("Inspector.jsx tiene integrado el límite de 5 MB y subida segura mediante processAndUploadBackgroundImage", () => {
    const inspectorSource = fs.readFileSync(
      path.resolve(process.cwd(), "components/admin/Inspector.jsx"),
      "utf-8"
    );

    // Debe contener el límite de 5MB en lugar de 10MB para GIFs
    expect(inspectorSource).toContain("5 * 1024 * 1024");
    expect(inspectorSource).not.toContain("excede el tamaño máximo permitido de 10 MB");
    expect(inspectorSource).toContain("Subir GIF Animado (hasta 5 MB)");

    // Ambos inputs (imagen y gif) utilizan processAndUploadBackgroundImage
    expect(inspectorSource).toContain("processAndUploadBackgroundImage(file, user, selectedItem.style?.backgroundImage)");
  });

  it("CategoryForm.jsx limita las portadas GIF a 5 MB y utiliza el endpoint de subida", () => {
    const categoryFormSource = fs.readFileSync(
      path.resolve(process.cwd(), "components/admin/CategoryForm.jsx"),
      "utf-8"
    );

    expect(categoryFormSource).toContain("El archivo GIF excede el límite máximo de 5 MB.");
    expect(categoryFormSource).not.toContain("excede el límite máximo de 10 MB");
    expect(categoryFormSource).toContain("Soporta JPG, PNG, WebP, AVIF o GIF animado (máx. 5 MB)");
  });
});
