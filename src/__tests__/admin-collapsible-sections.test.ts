import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

describe('Admin Accordion & Collapsible Sections Engine (Reducción de Densidad Visual)', () => {
  const settingsPath = path.resolve('app/[locale]/admin/settings/page.jsx');
  const productFormPath = path.resolve('components/admin/ProductForm.jsx');

  const settingsCode = fs.readFileSync(settingsPath, 'utf8');
  const productFormCode = fs.readFileSync(productFormPath, 'utf8');

  describe('1. Panel de Configuración (/admin/settings): Acordeones Principales', () => {
    it('declara estado independiente para las 5 secciones de configuración', () => {
      expect(settingsCode).toContain('const [openSections, setOpenSections] = useState({');
      expect(settingsCode).toContain('identity: true');
      expect(settingsCode).toContain('aiAssistant: false');
      expect(settingsCode).toContain('legalData: false');
      expect(settingsCode).toContain('returnsPolicy: false');
      expect(settingsCode).toContain('userAvatars: false');
    });

    it('proporciona barra de control global con Expandir Todo, Colapsar Todo y contador dinámico', () => {
      expect(settingsCode).toContain('expandAllSections');
      expect(settingsCode).toContain('collapseAllSections');
      expect(settingsCode).toContain('Expandir todo');
      expect(settingsCode).toContain('Colapsar todo');
      expect(settingsCode).toContain('abiertos');
    });

    it('cada una de las 5 secciones cuenta con botón accesible aria-expanded y chevron animado', () => {
      expect(settingsCode).toContain('toggleSection("identity")');
      expect(settingsCode).toContain('toggleSection("aiAssistant")');
      expect(settingsCode).toContain('toggleSection("legalData")');
      expect(settingsCode).toContain('toggleSection("returnsPolicy")');
      expect(settingsCode).toContain('toggleSection("userAvatars")');
      expect(settingsCode).toContain('aria-expanded={openSections.identity}');
      expect(settingsCode).toContain('aria-expanded={openSections.aiAssistant}');
      expect(settingsCode).toContain('aria-expanded={openSections.legalData}');
      expect(settingsCode).toContain('aria-expanded={openSections.returnsPolicy}');
      expect(settingsCode).toContain('aria-expanded={openSections.userAvatars}');
    });

    it('incorpora sub-desplegables anidados para aligerar bloques extensos (IA y Documentación LOPD)', () => {
      expect(settingsCode).toContain('openSubSections');
      expect(settingsCode).toContain('toggleSubSection("aiPrimary")');
      expect(settingsCode).toContain('toggleSubSection("aiSecondary")');
      expect(settingsCode).toContain('toggleSubSection("officialDocs")');
    });

    it('auto-despliega de forma inteligente si faltan datos obligatorios o vía hash de URL', () => {
      expect(settingsCode).toContain('window.location.hash');
      expect(settingsCode).toContain('legalStatus.hasMissing');
      expect(settingsCode).toContain('#datos-legales');
      expect(settingsCode).toContain('handleSubmit');
    });
  });

  describe('2. Formulario de Productos (ProductForm.jsx): Secciones Plegables Auxiliares', () => {
    it('declara estados para desplegar Especificaciones Técnicas y Logística Sendcloud', () => {
      expect(productFormCode).toContain('const [isSpecsOpen, setIsSpecsOpen] = useState(');
      expect(productFormCode).toContain('const [isShippingOpen, setIsShippingOpen] = useState(false)');
    });

    it('cuenta con botones desplegables con chevrons para aligerar la vista vertical', () => {
      expect(productFormCode).toContain('onClick={() => setIsSpecsOpen(!isSpecsOpen)}');
      expect(productFormCode).toContain('onClick={() => setIsShippingOpen(!isShippingOpen)}');
      expect(productFormCode).toContain('aria-expanded={isSpecsOpen}');
      expect(productFormCode).toContain('aria-expanded={isShippingOpen}');
    });

    it('auto-despliega las secciones en handleSubmit si falta algún campo obligatorio antes de alertar', () => {
      expect(productFormCode).toContain('if (missingImportantFields.includes("Material y Composición"))');
      expect(productFormCode).toContain('setIsSpecsOpen(true)');
      expect(productFormCode).toContain('setIsShippingOpen(true)');
    });
  });
});
