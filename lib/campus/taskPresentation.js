/**
 * Client-safe presentation formatter for Campus Sync and Calendar tasks.
 * Ensures every task displays uniformly as:
 *   "<Nombre abreviado constante de asignatura>; <Concepto general de la tarea>" + Fecha/Hora + "Más info"
 * while preserving the exact Aula Virtual details (full course, professor, raw title, details, "Ir a la tarea") inside "Más info".
 */

const ACCENT_WORD_MAP = {
  propulsion: 'Propulsión',
  aerodinamica: 'Aerodinámica',
  subsonica: 'Subsónica',
  supersonica: 'Supersónica',
  electronica: 'Electrónica',
  mecanica: 'Mecánica',
  solidos: 'Sólidos',
  aeronautica: 'Aeronáutica',
  aeronauticas: 'Aeronáuticas',
  algebra: 'Álgebra',
  calculo: 'Cálculo',
  fisica: 'Física',
  quimica: 'Química',
  estadistica: 'Estadística',
  informatica: 'Informática',
  automatica: 'Automática',
  matematica: 'Matemática',
  matematicas: 'Matemáticas',
  tecnologia: 'Tecnología',
  tecnologias: 'Tecnologías',
  ingenieria: 'Ingeniería',
  practica: 'Práctica',
  practicas: 'Prácticas',
  evaluacion: 'Evaluación',
  tematica: 'Temática',
  presentacion: 'Presentación',
  eleccion: 'Elección',
  realizacion: 'Realización',
};

function restoreAccents(str) {
  return String(str || '').replace(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+/g, (word) => {
    const lower = word
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    return ACCENT_WORD_MAP[lower] || word;
  });
}

function toTitleCaseIfLoud(str) {
  const s = String(str || '').trim();
  if (s === s.toUpperCase() && s.length > 4) {
    const minorWords = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'e', 'en', 'a', 'para', 'por']);
    return s
      .toLowerCase()
      .split(/\s+/)
      .map((word, idx) =>
        idx > 0 && minorWords.has(word)
          ? word
          : word.charAt(0).toUpperCase() + word.slice(1)
      )
      .join(' ');
  }
  return s;
}

export function getConstantCourseAbbreviation(rawCourse) {
  if (!rawCourse) return 'Universidad';
  let s = String(rawCourse)
    .replace(/^\[ENTREGADA\]\s*/i, '')
    .replace(/^\[([^\]]+)\].*$/, '$1')
    .replace(/^\d{3,6}\s*-\s*/, '')
    .replace(/\s*-\s*(?:MAÑANA|TARDE|NOCHE|GRUPO|TURNO)\b.*$/i, '')
    .replace(/\s*-\s*[12]Q\s*$/i, '')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .trim();

  s = restoreAccents(toTitleCaseIfLoud(s));

  s = s.replace(
    /^(?:Fundamentos|Introducci[oó]n|Principios|Bases|Elementos|Teor[ií]a)\s+(?:de\s+la\s+|del\s+|de\s+los\s+|de\s+las\s+|de\s+|a\s+la\s+|al\s+|a\s+)/i,
    ''
  );

  s = s
    .replace(/^Sistemas\s+(?:de\s+)?/i, 'Sist. ')
    .replace(/^Mec[aá]nica\s+(?:de\s+los\s+|de\s+)?/i, 'Mec. ')
    .replace(/^Ingenier[ií]a\s+(?:de\s+la\s+|del\s+|de\s+)?/i, 'Ing. ')
    .replace(/^Estructuras?\s+(?:de\s+)?/i, 'Estr. ')
    .replace(/^Arquitectura\s+(?:de\s+)?/i, 'Arq. ')
    .replace(/^Programaci[oó]n\s+(?:de\s+|en\s+)?/i, 'Prog. ')
    .replace(/^Laboratorio\s+(?:de\s+)?/i, 'Lab. ')
    .replace(/^Direcci[oó]n\s+(?:de\s+)?/i, 'Dir. ')
    .replace(/^Gesti[oó]n\s+(?:de\s+)?/i, 'Gest. ')
    .replace(/^Tecnolog[ií]as?\s+(?:de\s+la\s+|del\s+|de\s+)?/i, 'Tecn. ')
    .replace(/^Matem[aá]ticas?\s+(?:para\s+)?/i, 'Mat. ')
    .replace(/^Estad[ií]stica\s+(?:aplicada\s+)?/i, 'Estad. ');

  s = s
    .replace(/\s+Subs[oó]nica\s+y\s+Supers[oó]nica.*$/i, '')
    .replace(/\s+y\s+Estructuras\s+Aeron[aá]uticas.*$/i, '')
    .replace(/\s+(?:Aeroespacial(?:es)?|Aeron[aá]utica(?:s)?|Aplicada(?:s)?|General(?:es)?)\b/gi, '')
    .replace(/\s+[yYeE]\s+[A-ZÁÉÍÓÚÑa-záéíóúñ]{4,}.*$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  return s.slice(0, 26) || 'Universidad';
}

export function getGeneralTaskConcept(task = {}) {
  let raw = String(
    task.shortTitle ||
      task.generalConcept ||
      task.title ||
      task.calendarEvent?.summary ||
      'Entrega'
  )
    .replace(/^\[ENTREGADA\]\s*/i, '')
    .replace(/^\[[^\]]+\]\s*/, '')
    .replace(/^\d{3,6}\s*-\s*[^:]+:\s*/i, '')
    .replace(/^(?:Abre|Cierra|Disponible|Vence|Vencida)\s+en\s+.*?\d{1,2}:\d{2}:\s*/i, '')
    .replace(/^(?:Abre|Cierra|Disponible|Vence|Vencida)\s+en\s+[^:]+:\s*/i, '')
    .replace(/^(?:Vencida:\s*|Vence[^:]*:\s*|Usted ha realizado su entrega en la tarea\s*|Re:\s*)/i, '')
    .replace(/^\d{1,2}:\s+/, '')
    .replace(/\s+se\s+cierra$/i, '')
    .replace(/\s*_+\s*Individualizado\b/i, ' (Individual)')
    .replace(/Problema\/s\b/gi, 'Problemas')
    .trim();

  // If title was already stored as "Asignatura; Concepto", keep only Concepto
  if (raw.includes('; ')) {
    const parts = raw.split('; ');
    if (parts.length >= 2 && parts[0].length <= 28) {
      raw = parts.slice(1).join('; ').trim();
    }
  }

  raw = restoreAccents(toTitleCaseIfLoud(raw));

  raw = raw
    .replace(/^Trabajo\s+por\s+Equipos\s+Entrega\s+Parcial$/i, 'Entrega Parcial · Trabajo en Equipo')
    .replace(/^Memoria\s+del\s+Trabajo\s+por\s+Equipos$/i, 'Memoria · Trabajo en Equipo')
    .replace(/^Trabajo\s+por\s+Equipos\s+Presentaci[oó]n$/i, 'Presentación · Trabajo en Equipo')
    .replace(
      /^Evaluaci[oó]n\s+del\s+trabajo\s+por\s+parte\s+de\s+los\s+compa[ñn]eros(?:\s+de\s+equipo)?\s*(?:\(Individual\))?$/i,
      'Evaluación por Compañeros (Individual)'
    )
    .replace(
      /^Elecci[oó]n\s+de\s+grupos\s+para\s+realizaci[oó]n\s+del\s+proyecto$/i,
      'Elección de Grupos de Proyecto'
    )
    .replace(/^Entrega\s+de\s+Grupos\s+y\s+Tem[aá]tica\s+del\s+Trabajo$/i, 'Entrega de Grupos y Temática')
    .replace(/^Tem[aá]tica\s+trabajo\s+asignatura$/i, 'Temática del Trabajo')
    .replace(/\s+-\s+([A-Za-z0-9\s]{1,18})$/, ' ($1)');

  if (
    task.type === 'quiz' &&
    !/^(?:Cuestionario|Test|Examen|Evaluaci[oó]n|Prueba|Parcial)\b/i.test(raw)
  ) {
    raw = `Cuestionario: ${raw}`;
  }

  return raw.slice(0, 58) || 'Entrega académica';
}

export function formatDeadlineShort(iso, dueText = '') {
  if (iso) {
    try {
      const d = new Date(iso);
      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleString('es-ES', {
          day: '2-digit',
          month: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
        });
      }
    } catch {
      // Fall through
    }
  }
  const cleanDue = String(dueText || '').trim();
  if (!cleanDue || cleanDue === '-') return 'Sin fecha límite';
  return cleanDue.slice(0, 36);
}

export function getTaskCompactPresentation(task = {}) {
  const rawCourseSource =
    task.courseName ||
    task.courseShort ||
    task.facetName ||
    (task.calendarEvent?.summary?.match(/^\[(?:ENTREGADA\]\s*\[)?([^\]]+)\]/)?.[1] ?? '');

  const courseAbbr = task.courseAbbr || getConstantCourseAbbreviation(rawCourseSource);
  const generalConcept = getGeneralTaskConcept(task);

  const teachersList = Array.isArray(task.teachers)
    ? task.teachers.map((p) => p?.name).filter(Boolean).join(', ')
    : '';
  const professor = teachersList || String(task.professor || '').trim() || 'No especificado en el aula';

  const rawCourseName =
    String(task.courseName || task.courseShort || task.facetName || courseAbbr).trim();
  const rawTaskTitle =
    String(task.originalTitle || task.title || generalConcept)
      .replace(/^\d{1,2}:\s+/, '')
      .trim();

  const dueIso = task.dueIso || task.calendarEvent?.endIso || task.date || null;
  const dueFormatted = formatDeadlineShort(dueIso, task.dueText || task.dueDate);
  const fullDueText =
    String(task.dueText || '').replace(/Hola,\s+.*$/i, '').trim() || dueFormatted;

  const submissionStatus = String(task.submissionStatus || '').trim();
  const rawDetails =
    String(
      task.rawDescription ||
        task.summaryNote ||
        task.groqMessage ||
        task.classificationReason ||
        ''
    ).trim();

  const moodleUrl = String(task.url || task.moodleUrl || '').trim();

  return {
    courseAbbr,
    generalConcept,
    compactHeadline: `${courseAbbr}; ${generalConcept}`,
    dueFormatted,
    fullDueText,
    rawCourseName,
    rawTaskTitle,
    professor,
    submissionStatus,
    rawDetails,
    moodleUrl,
  };
}
