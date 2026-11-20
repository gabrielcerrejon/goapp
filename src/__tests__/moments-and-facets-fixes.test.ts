import { describe, it, expect, beforeEach } from 'vitest';
import * as devAdapter from '@/lib/dev/adapter';
import {
  createFacet,
  addElementToFacet,
  updateElementInFacet,
  updateFacet,
} from '@/services/facets';
import { createTask, getDevTaskCol } from '@/services/tasks';
import { createMoment, getMonthKey, getMomentPhotoObjectUrl } from '@/services/moments';

describe('Corrección: Galería de Recuerdos / Momentos y Edición de Colección/Elemento en Faceta', () => {
  const TEST_UID = 'test_user_fixes_123';

  beforeEach(() => {
    // Limpiar devAdapter para el usuario de test
    devAdapter.setDoc(`facetas_${TEST_UID}`, 'fac_1', null);
    devAdapter.setDoc(`tasks_${TEST_UID}`, 'task_1', null);
    devAdapter.setDoc(`moments_${TEST_UID}`, 'moment_1', null);
  });

  describe('Problema 1: Galería de recuerdos / momentos no se queda cargando', () => {
    it('crea un momento con fotoBlob en dev sin bloquearse y genera photoUrl inmediatamente', async () => {
      // Mock de Blob
      const fakeBlob = new Blob(['fake image bytes'], { type: 'image/jpeg' });
      const now = new Date();
      const monthKey = getMonthKey(now);

      const created = await createMoment(TEST_UID, {
        title: 'Mi recuerdo especial',
        photoBlob: fakeBlob,
        date: now.toISOString().slice(0, 10),
      });

      expect(created).toBeDefined();
      expect(created.id).toContain(monthKey);
      expect(created.title).toBe('Mi recuerdo especial');
      // Debe haber generado una photoUrl para consumo inmediato
      expect(created.photoUrl).toBeDefined();
      expect(typeof created.photoUrl).toBe('string');
    });

    it('getMonthKey extrae el prefijo YYYY-MM correcto', () => {
      expect(getMonthKey('2026-11-20')).toBe('2026-11');
      expect(getMonthKey(new Date(2026, 10, 20))).toBe('2026-11');
    });

    it('getMomentPhotoObjectUrl retorna inmediatamente si la ruta es data URL o ruta directa', async () => {
      const dataUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
      const resolved = await getMomentPhotoObjectUrl(dataUrl);
      expect(resolved).toBe(dataUrl);

      const httpUrl = 'https://storage.googleapis.com/test-bucket/sample.jpg';
      const resolvedHttp = await getMomentPhotoObjectUrl(httpUrl);
      expect(resolvedHttp).toBe(httpUrl);

      const empty = await getMomentPhotoObjectUrl('');
      expect(empty).toBe('');
    });
  });

  describe('Problema 2: Edición del nombre de la colección (elemento) dentro de una faceta para tareas', () => {
    it('permite actualizar el elemento dentro de una faceta sin errores de campos undefined', async () => {
      // 1. Crear faceta
      const facet = await createFacet(TEST_UID, {
        name: 'Universidad',
        description: 'Grado y asignaturas',
        elements: [],
      });
      expect(facet.id).toBeDefined();

      // 2. Añadir elemento inicial
      const elem = await addElementToFacet(TEST_UID, facet.id, {
        name: 'Álgebra',
        level: 1,
      });
      expect(elem.id).toBeDefined();
      expect(elem.name).toBe('Álgebra');

      // 3. Crear una tarea asignada a ese elemento
      const task = await createTask(TEST_UID, {
        title: 'Práctica Matrices',
        facetId: facet.id,
        facetName: facet.name,
        elementId: elem.id,
        elementName: elem.name,
        status: 'pending',
      });
      expect(task.elementName).toBe('Álgebra');

      // 4. Actualizar el nombre del elemento / colección con caracteres como tildes, dos puntos, etc.
      // e incluir campos potencialmente undefined en el payload para verificar la sanitización profunda
      const updatedElem = await updateElementInFacet(TEST_UID, facet.id, elem.id, {
        name: 'Álgebra Lineal y Geometría: Grupo B',
        level: 2,
        photo: undefined, // no debe romper ni enviarse undefined
        notes: 'Créditos: 6 ECTS',
      });

      expect(updatedElem.name).toBe('Álgebra Lineal y Geometría: Grupo B');
      expect(updatedElem.level).toBe(2);
      expect(updatedElem.notes).toBe('Créditos: 6 ECTS');
      expect(updatedElem.photo).toBe('');

      // 5. Verificar que la tarea se haya sincronizado con el nuevo nombre
      const colTasks = devAdapter.getCollectionArray(getDevTaskCol(TEST_UID));
      const syncTask = colTasks.find((t) => t.id === task.id);
      expect(syncTask?.elementName).toBe('Álgebra Lineal y Geometría: Grupo B');
    });

    it('actualiza el nombre de la faceta y sincroniza las tareas asociadas', async () => {
      const facet = await createFacet(TEST_UID, {
        name: 'Uni',
        description: '',
      });

      const task = await createTask(TEST_UID, {
        title: 'Estudiar examen',
        facetId: facet.id,
        facetName: 'Uni',
        status: 'pending',
      });

      await updateFacet(TEST_UID, facet.id, {
        name: 'Universidad Rey Juan Carlos (Grado)',
      });

      const colTasks = devAdapter.getCollectionArray(getDevTaskCol(TEST_UID));
      const syncTask = colTasks.find((t) => t.id === task.id);
      expect(syncTask?.facetName).toBe('Universidad Rey Juan Carlos (Grado)');
    });
  });
});
