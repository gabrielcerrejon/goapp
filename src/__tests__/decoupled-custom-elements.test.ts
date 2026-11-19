import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

/**
 * Escanea recursivamente un directorio y devuelve todas las rutas absolutas de archivos con las extensiones indicadas.
 */
function getAllFiles(dirPath, extensions = [".js", ".jsx", ".ts", ".tsx"]) {
  const fileList = [];
  if (!fs.existsSync(dirPath)) return fileList;

  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      fileList.push(...getAllFiles(fullPath, extensions));
    } else if (extensions.some((ext) => entry.name.endsWith(ext))) {
      fileList.push(fullPath);
    }
  }
  return fileList;
}

/**
 * Extrae todos los módulos importados (estáticos o dinámicos) en un archivo JavaScript / TypeScript.
 */
function extractImportSources(fileContent) {
  const sources = [];
  // Import estático: import ... from "..." o import "..."
  const importRegex = /(?:import\s+[\s\S]*?from\s+['"]([^'"]+)['"]|import\s*\(['"]([^'"]+)['"]\)|require\s*\(['"]([^'"]+)['"]\))/g;
  let match;
  while ((match = importRegex.exec(fileContent)) !== null) {
    const src = match[1] || match[2] || match[3];
    if (src) sources.push(src);
  }
  return sources;
}

describe("Guarda de Arquitectura: Desacoplamiento de Elementos Complejos Manuales", () => {
  const customDir = path.resolve("components/custom");
  const rulePath = path.resolve(".agents/rules/decoupled-custom-elements.md");
  const agentsMdPath = path.resolve("AGENTS.md");
  const projectContextPath = path.resolve(".agents/rules/project-context.md");

  it("1. La regla permanente está documentada y presente en los archivos de directrices", () => {
    expect(fs.existsSync(rulePath)).toBe(true);
    const ruleContent = fs.readFileSync(rulePath, "utf8");
    expect(ruleContent).toContain("Todo elemento complejo que se añada manualmente por código");
    expect(ruleContent).toContain("debe vivir desacoplado del sistema de elementos del editor");

    expect(fs.existsSync(projectContextPath)).toBe(true);
    const projectContext = fs.readFileSync(projectContextPath, "utf8");
    expect(projectContext).toContain("components/custom/");
    expect(projectContext).toContain("Desacoplamiento de Elementos Complejos Manuales");

    expect(fs.existsSync(agentsMdPath)).toBe(true);
    const agentsMd = fs.readFileSync(agentsMdPath, "utf8");
    expect(agentsMd).toContain("decoupled-custom-elements.md");
  });

  it("2. El directorio components/custom/, su README y su TEMPLATE.jsx existen", () => {
    expect(fs.existsSync(customDir)).toBe(true);

    const readmePath = path.join(customDir, "README.md");
    expect(fs.existsSync(readmePath)).toBe(true);
    const readmeContent = fs.readFileSync(readmePath, "utf8");
    expect(readmeContent).toContain("PROHIBIDO IMPORTAR DEL EDITOR");
    expect(readmeContent).toContain("PROHIBIDO REGISTRAR EN EL CATÁLOGO");

    const templatePath = path.join(customDir, "TEMPLATE.jsx");
    expect(fs.existsSync(templatePath)).toBe(true);
    const templateContent = fs.readFileSync(templatePath, "utf8");
    expect(templateContent).toContain("CustomElementTemplate");
    const templateImports = extractImportSources(templateContent);
    expect(templateImports.some((i) => /components\/(admin|builder)|lib\/builder/.test(i))).toBe(false);
  });

  it("3. Guarda Saliente: NINGÚN archivo dentro de components/custom/ importa del editor (admin, builder, lib/builder)", () => {
    const customFiles = getAllFiles(customDir);
    expect(customFiles.length).toBeGreaterThan(0);

    const forbiddenPatterns = [
      /components\/admin/i,
      /@\/components\/admin/i,
      /components\/builder/i,
      /@\/components\/builder/i,
      /lib\/builder/i,
      /@\/lib\/builder/i,
    ];

    const violations = [];

    for (const filePath of customFiles) {
      const content = fs.readFileSync(filePath, "utf8");
      const imports = extractImportSources(content);

      for (const importSrc of imports) {
        if (forbiddenPatterns.some((pattern) => pattern.test(importSrc))) {
          violations.push({
            file: path.relative(process.cwd(), filePath),
            import: importSrc,
          });
        }
      }
    }

    if (violations.length > 0) {
      const details = violations.map((v) => `\n - En ${v.file}: import "${v.import}"`).join("");
      throw new Error(`Violación de desacoplamiento: Elementos en components/custom/ no pueden importar del editor:${details}`);
    }

    expect(violations).toEqual([]);
  });

  it("4. Guarda Entrante: El catálogo del editor y esquemas del builder NO importan de components/custom/", () => {
    const editorCatalogFiles = [
      path.resolve("components/admin/ElementLibrary.jsx"),
      path.resolve("components/admin/SectionLibrary.jsx"),
      path.resolve("lib/builder/schema.js"),
    ];

    const forbiddenCustomImport = /components\/custom/i;
    const violations = [];

    for (const filePath of editorCatalogFiles) {
      if (!fs.existsSync(filePath)) continue;
      const content = fs.readFileSync(filePath, "utf8");
      const imports = extractImportSources(content);

      for (const importSrc of imports) {
        if (forbiddenCustomImport.test(importSrc)) {
          violations.push({
            file: path.relative(process.cwd(), filePath),
            import: importSrc,
          });
        }
      }
    }

    if (violations.length > 0) {
      const details = violations.map((v) => `\n - En ${v.file}: import "${v.import}"`).join("");
      throw new Error(`Violación de desacoplamiento: El catálogo del editor no puede importar de components/custom/:${details}`);
    }

    expect(violations).toEqual([]);
  });
});
