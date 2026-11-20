export const DEFAULT_ACCENT_COLOR = 'blue';

export const ACCENT_COLORS = [
  {
    id: 'blue',
    name: 'Azul',
    tag: 'Base',
    swatch: ['#9ce8ff', '#29bef7', '#0ea5e9', '#0374b5'],
    assetFilter: 'none',
    palette: {
      50: '240 249 255',
      100: '224 242 254',
      200: '186 230 253',
      300: '125 211 252',
      400: '56 189 248',
      500: '14 165 233',
      600: '2 132 199',
      700: '3 105 161',
      800: '7 89 133',
      900: '12 74 110',
      950: '8 47 73',
    },
    cyl: {
      highlight: '#9ce8ff',
      midLight: '#52d6ff',
      main: '#0ea5e9',
      dark: '#045e93',
      deeper: '#05578a',
      edge: '#0b7eb8',
      deep: '#082f49',
      bounce: 'rgba(125, 211, 252, 0.34)',
      shadow: 'rgba(3, 55, 92, 0.56)',
      glow: 'rgba(14, 165, 233, 0.34)',
    },
  },
  {
    id: 'emerald',
    name: 'Esmeralda',
    tag: null,
    swatch: ['#a7f3d0', '#34d399', '#10b981', '#047857'],
    assetFilter: 'hue-rotate(-40deg) saturate(0.96) brightness(0.98)',
    palette: {
      50: '236 253 245',
      100: '209 250 229',
      200: '167 243 208',
      300: '110 231 183',
      400: '52 211 153',
      500: '16 185 129',
      600: '5 150 105',
      700: '4 120 87',
      800: '6 95 70',
      900: '6 78 59',
      950: '2 44 34',
    },
    cyl: {
      highlight: '#a7f3d0',
      midLight: '#6ee7b7',
      main: '#10b981',
      dark: '#047857',
      deeper: '#065f46',
      edge: '#059669',
      deep: '#022c22',
      bounce: 'rgba(110, 231, 183, 0.34)',
      shadow: 'rgba(2, 44, 34, 0.56)',
      glow: 'rgba(16, 185, 129, 0.34)',
    },
  },
  {
    id: 'violet',
    name: 'Violeta',
    tag: null,
    swatch: ['#ddd6fe', '#a78bfa', '#8b5cf6', '#5b21b6'],
    assetFilter: 'hue-rotate(64deg) saturate(1.06) brightness(0.98)',
    palette: {
      50: '245 243 255',
      100: '237 233 254',
      200: '221 214 254',
      300: '196 181 253',
      400: '167 139 250',
      500: '139 92 246',
      600: '124 58 237',
      700: '109 40 217',
      800: '91 33 182',
      900: '76 29 149',
      950: '46 16 101',
    },
    cyl: {
      highlight: '#ddd6fe',
      midLight: '#c4b5fd',
      main: '#8b5cf6',
      dark: '#6d28d9',
      deeper: '#5b21b6',
      edge: '#7c3aed',
      deep: '#2e1065',
      bounce: 'rgba(196, 181, 253, 0.34)',
      shadow: 'rgba(46, 16, 101, 0.56)',
      glow: 'rgba(139, 92, 246, 0.36)',
    },
  },
  {
    id: 'rose',
    name: 'Carmesí',
    tag: null,
    swatch: ['#fecdd3', '#fb7185', '#f43f5e', '#be123c'],
    assetFilter: 'hue-rotate(148deg) saturate(1.1) brightness(0.98)',
    palette: {
      50: '255 241 242',
      100: '255 228 230',
      200: '254 205 211',
      300: '253 164 175',
      400: '251 113 133',
      500: '244 63 94',
      600: '225 29 72',
      700: '190 18 60',
      800: '159 18 57',
      900: '136 19 55',
      950: '76 5 25',
    },
    cyl: {
      highlight: '#fecdd3',
      midLight: '#fda4af',
      main: '#f43f5e',
      dark: '#be123c',
      deeper: '#9f1239',
      edge: '#e11d48',
      deep: '#4c0519',
      bounce: 'rgba(253, 164, 175, 0.34)',
      shadow: 'rgba(76, 5, 25, 0.56)',
      glow: 'rgba(244, 63, 94, 0.36)',
    },
  },
  {
    id: 'gold',
    name: 'Dorado',
    tag: null,
    swatch: ['#fef08a', '#facc15', '#eab308', '#a16207'],
    assetFilter: 'hue-rotate(-152deg) saturate(1.08) brightness(1.06)',
    palette: {
      50: '254 252 232',
      100: '254 249 195',
      200: '254 240 138',
      300: '253 224 71',
      400: '250 204 21',
      500: '234 179 8',
      600: '202 138 4',
      700: '161 98 7',
      800: '133 77 14',
      900: '113 63 18',
      950: '66 32 6',
    },
    cyl: {
      highlight: '#fef08a',
      midLight: '#fde047',
      main: '#eab308',
      dark: '#a16207',
      deeper: '#854d0e',
      edge: '#ca8a04',
      deep: '#422006',
      bounce: 'rgba(253, 224, 71, 0.34)',
      shadow: 'rgba(66, 32, 6, 0.52)',
      glow: 'rgba(234, 179, 8, 0.34)',
    },
  },
  {
    id: 'mono',
    name: 'Titanio',
    tag: null,
    swatch: ['#f4f4f5', '#a1a1aa', '#71717a', '#27272a'],
    assetFilter: 'grayscale(1) contrast(1.08) brightness(1.02)',
    palette: {
      50: '250 250 250',
      100: '244 244 245',
      200: '228 228 231',
      300: '212 212 216',
      400: '161 161 170',
      500: '113 113 122',
      600: '82 82 91',
      700: '63 63 70',
      800: '39 39 42',
      900: '24 24 27',
      950: '9 9 11',
    },
    cyl: {
      highlight: '#f4f4f5',
      midLight: '#d4d4d8',
      main: '#71717a',
      dark: '#3f3f46',
      deeper: '#27272a',
      edge: '#52525b',
      deep: '#09090b',
      bounce: 'rgba(228, 228, 231, 0.3)',
      shadow: 'rgba(9, 9, 11, 0.56)',
      glow: 'rgba(161, 161, 170, 0.28)',
    },
  },
];

export const VALID_ACCENT_COLOR_IDS = ACCENT_COLORS.map((c) => c.id);

export function resolveAccentColor(id) {
  return ACCENT_COLORS.find((c) => c.id === id) || ACCENT_COLORS[0];
}

export function getAccentCssVars(id) {
  const color = resolveAccentColor(id);
  const vars = {
    '--ygt-asset-filter': color.assetFilter,
    '--ygt-cyl-highlight': color.cyl.highlight,
    '--ygt-cyl-mid-light': color.cyl.midLight,
    '--ygt-cyl-main': color.cyl.main,
    '--ygt-cyl-dark': color.cyl.dark,
    '--ygt-cyl-deeper': color.cyl.deeper,
    '--ygt-cyl-edge': color.cyl.edge,
    '--ygt-cyl-deep': color.cyl.deep,
    '--ygt-cyl-bounce': color.cyl.bounce,
    '--ygt-cyl-shadow': color.cyl.shadow,
    '--ygt-cyl-glow': color.cyl.glow,
  };
  for (const [shade, rgb] of Object.entries(color.palette)) {
    vars[`--ygt-accent-${shade}`] = rgb;
  }
  return vars;
}

export function buildAccentFaviconSvg(id) {
  const color = resolveAccentColor(id);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="${color.cyl.main}"/></svg>`;
}

export function buildAccentFaviconDataUri(id) {
  return `data:image/svg+xml,${encodeURIComponent(buildAccentFaviconSvg(id))}`;
}
