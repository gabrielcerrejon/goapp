export const UNIVERSITIES = [
  {
    id: 'urjc',
    name: 'URJC — Universidad Rey Juan Carlos',
    shortName: 'URJC',
    accent: '#c81e1e',
    baseUrl: 'https://www.aulavirtual.urjc.es/moodle',
    hosts: ['www.aulavirtual.urjc.es', 'aulavirtual.urjc.es']
  },
  {
    id: 'upm',
    name: 'UPM — Universidad Politécnica de Madrid',
    shortName: 'UPM',
    accent: '#1d4ed8',
    baseUrl: 'https://moodle.upm.es/titulaciones/oficiales',
    hosts: ['moodle.upm.es']
  },
  {
    id: 'uam',
    name: 'UAM — Universidad Autónoma de Madrid',
    shortName: 'UAM',
    accent: '#047857',
    baseUrl: 'https://moodle.uam.es',
    hosts: ['moodle.uam.es']
  },
  {
    id: 'uc3m',
    name: 'UC3M — Aula Global (Carlos III)',
    shortName: 'UC3M',
    accent: '#1e40af',
    baseUrl: 'https://aulaglobal.uc3m.es',
    hosts: ['aulaglobal.uc3m.es']
  },
  {
    id: 'ucm',
    name: 'UCM — Campus Virtual (Complutense)',
    shortName: 'UCM',
    accent: '#881337',
    baseUrl: 'https://cv.ucm.es',
    hosts: ['cv.ucm.es', 'cvmdp.ucm.es', 'campusvirtual.ucm.es']
  },
  {
    id: 'comillas',
    name: 'Comillas — SIFO (Pontificia Comillas)',
    shortName: 'Comillas',
    accent: '#b45309',
    baseUrl: 'https://sifo.comillas.edu',
    hosts: ['sifo.comillas.edu']
  },
  {
    id: 'custom',
    name: 'Otra universidad (URL Moodle personalizada)',
    shortName: 'Moodle',
    accent: '#0284c7',
    baseUrl: '',
    hosts: []
  }
];

export function getUniversityById(id) {
  return UNIVERSITIES.find((u) => u.id === id) || UNIVERSITIES[0];
}

export function detectUniversityFromUrl(url) {
  if (!url) return null;
  try {
    const hostname = new URL(url).hostname.toLowerCase();
    return UNIVERSITIES.find((u) => u.hosts.some((h) => hostname === h || hostname.endsWith(`.${h}`))) || null;
  } catch {
    return null;
  }
}
