/**
 * Stadio 3D (three.js, in vendor/three), costruito tutto via codice: nessun modello da scaricare.
 * Campo, pista d'atletica, spalti da 1 a 3 anelli, seggiolini, coperture, facciate, ingressi, fari, tifo.
 * Mappa del file e regole: docs/stadio3d.md.
 *
 * - createStadiumViewer(container, { zoom }): stadio ruotabile col dito (editor), con focus() sulle parti.
 * - renderStadiumImage(stadium, opts): foto PNG (data URL) dello stadio, per il salvataggio.
 * - stadiumCapacity(stadium): numero di seggiolini (capienza).
 * - normalizeStadium / defaultStadium: dati dello stadio (team.stadium).
 * Misure in metri; il campo è al centro, lato lungo sull'asse x.
 */
import { getCutout } from '../services/imageCutout.js';
import { injectZoomStyle } from './Kit3D.js';

let lib = null;
function loadLib() {
  if (!lib) {
    lib = Promise.all([
      import('../../vendor/three/three.module.min.js'),
      import('../../vendor/three/OrbitControls.js'),
      import('../../vendor/three/RoomEnvironment.js')
    ]).then(([THREE, o, r]) => ({ THREE, OrbitControls: o.OrbitControls, RoomEnvironment: r.RoomEnvironment }));
  }
  return lib;
}

/** Carica in anticipo la libreria 3D (all'avvio dell'app), così la prima apertura del live o dell'editor è già pronta. */
export function preloadStadium3D() {
  return loadLib().then(() => {}, () => {});
}

/* ------------------------------------------------------------------ dati */
export const MAX_NAME = 40;
export const MAX_CAPACITY = 200000;
export const MAX_STAND_TEXT = 16;
/** Scritte sugli spalti: quante al massimo, grandezza (% della larghezza del settore) e posizione (0 sinistra, 100 destra). */
export const MAX_STAND_TEXTS = 12, STAND_TEXT_SIZE = [20, 100];
export const MAX_OUTER_TEXT = 24;

export const RINGS = [
  { id: 1, label: '1 anello' },
  { id: 2, label: '2 anelli' },
  { id: 3, label: '3 anelli' }
];
export const SHAPES = [
  { id: 'rect',    label: 'Squadrate' },
  { id: 'soft',    label: 'Squadrate smussate' },
  { id: 'rounded', label: 'Angoli arrotondati' },
  { id: 'oval',    label: 'Curve a semicerchio' }
];
export const CORNERS = [
  { id: 'closed', label: 'Attaccate' },
  { id: 'open',   label: 'Staccate' }
];
export const MOWING = [
  { id: 'stripes', label: 'Strisce' },
  { id: 'checks',  label: 'Scacchi' },
  { id: 'plain',   label: 'Uniforme' }
];
export const SEAT_MODES = [
  { id: 'single',  label: 'Tinta unita' },
  { id: 'sectors', label: 'Tribune e curve' },
  { id: 'rings',   label: 'Un colore per anello' },
  { id: 'sides',   label: 'Un colore per lato' },
  { id: 'grid',    label: 'Ogni settore e anello' }
];
/** Effetto mosaico, scelto prima e valido con ogni colorazione. */
export const MOSAICS = [
  { id: 'none',   label: 'Nessuno' },
  { id: 'shades', label: 'Sfumature dello stesso colore' },
  { id: 'mix',    label: 'Altri due colori sparsi' }
];
export const OUTER_STYLES = [
  { id: 'outline', label: 'Lettere con contorno' },
  { id: 'panel',   label: 'Insegna con fondo' },
  { id: 'lit',     label: 'Luminosa' },
  { id: 'plain',   label: 'Solo lettere' }
];
export const TEXT_SIZES = [
  { id: 'S',  label: 'Piccola',    k: 0.7 },
  { id: 'M',  label: 'Media',      k: 1 },
  { id: 'L',  label: 'Grande',     k: 1.35 },
  { id: 'XL', label: 'Grandissima', k: 1.75 }
];
/** Lati degli spalti (come nelle info dei seggiolini): 0 tribuna vicina, 1 curva destra, 2 tribuna di fronte, 3 curva sinistra. */
export const SEAT_SIDES = [
  { id: 0, label: 'Tribuna vicina' },
  { id: 2, label: 'Tribuna di fronte' },
  { id: 3, label: 'Curva sinistra' },
  { id: 1, label: 'Curva destra' }
];
export const TEXT_SIDES = [
  { id: 'far',   side: 2, label: 'Tribuna di fronte' },
  { id: 'near',  side: 0, label: 'Tribuna vicina' },
  { id: 'left',  side: 3, label: 'Curva sinistra' },
  { id: 'right', side: 1, label: 'Curva destra' }
];
/** Coperture che di notte si accendono con un colore a scelta (colors.roofLight, vuoto = questo colore). */
export const ROOF_GLOWS = { wave: '#7d858e', crown: '#b4bcc2', blades: '#ffe2b8', dome: '#aeb6be' };

/** Pavimento intorno al campo (tra il campo e gli spalti, anche dentro la pista). */
export const APRON_STYLES = [
  { id: 'grass',    label: 'Prato' },
  { id: 'tartan',   label: 'Gomma come la pista' },
  { id: 'color',    label: 'Resina colorata' },
  { id: 'concrete', label: 'Cemento' }
];
/** Pavimento fuori dallo stadio (piazzale). */
export const GROUND_STYLES = [
  { id: 'concrete', label: 'Lastre di cemento' },
  { id: 'tiles',    label: 'Piastrelle' },
  { id: 'cobbles',  label: 'Sampietrini' },
  { id: 'asphalt',  label: 'Asfalto' },
  { id: 'grass',    label: 'Prato' }
];
/** Cartelloni LED: a bordo campo e, volendo, anche sul fronte degli anelli più alti. */
export const AD_BOARDS = [
  { id: 'none',  label: 'Nessuno' },
  { id: 'pitch', label: 'A bordo campo' },
  { id: 'both',  label: 'Bordo campo e anelli' }
];

/** Texture del muro esterno (muro liscio, pilastri, spianata): tinte col colore del muro. */
export const WALL_TEXTURES = [
  { id: 'plain',    label: 'Intonaco' },
  { id: 'concrete', label: 'Cemento a pannelli' },
  { id: 'brick',    label: 'Mattoni' },
  { id: 'stone',    label: 'Pietra a blocchi' },
  { id: 'metal',    label: 'Lamiera grecata' },
  { id: 'louvres',  label: 'Lamelle' },
  { id: 'windows',  label: 'Finestre a nastro' },
  { id: 'arches',   label: 'Archi' }
];
/** Muri esterni su cui si vede la texture. */
export const WALL_TEX_FACADES = ['wall', 'columns', 'esplanade'];
export const SHELL_PATTERNS = [
  { id: 'rhombus', label: 'Rombi' },
  { id: 'hex',     label: 'Esagoni' },
  { id: 'scales',  label: 'Squame' },
  { id: 'stripes', label: 'Fasce' },
  { id: 'plain',   label: 'Liscio' }
];
/** Caratteri delle scritte: i font locali sono in fonts/fonts.css (gli stessi della divisa), gli altri sono di sistema. */
export const TEXT_FONTS = [
  { id: 'black',     label: 'Pesante',     css: "'Arial Black', Arial, sans-serif", weight: 900, style: 'normal' },
  { id: 'seriea',    label: 'Serie A',     css: "'Seri EA', 'Bebas Neue', Impact, sans-serif", weight: 400, style: 'normal' },
  { id: 'champions', label: 'Champions',   css: "'Champions', 'Bebas Neue', Impact, sans-serif", weight: 700, style: 'normal' },
  { id: 'bebas',     label: 'Moderno',     css: "'Bebas Neue', Impact, sans-serif", weight: 400, style: 'normal' },
  { id: 'nemoy',     label: 'Squadrato',   css: "'Nemoy', 'Arial Black', sans-serif", weight: 700, style: 'normal' },
  { id: 'pirates',   label: 'Futuristico', css: "'Pirates of Cydonia', 'Arial Black', sans-serif", weight: 400, style: 'normal' },
  { id: 'sport',     label: 'Sportivo',    css: "'Arial Black', Arial, sans-serif", weight: 900, style: 'italic' },
  { id: 'novarese',  label: 'Elegante',    css: "'Novarese', Georgia, serif", weight: 700, style: 'normal' },
  { id: 'serif',     label: 'Classico',    css: "Georgia, 'Times New Roman', serif", weight: 700, style: 'normal' },
  { id: 'script',    label: 'Corsivo',     css: "'Brush Script MT', 'Segoe Script', cursive", weight: 700, style: 'italic' }
];
const fontOf = (id) => TEXT_FONTS.find(f => f.id === id) || TEXT_FONTS[0];
const fontCss = (ft, px) => `${ft.style} ${ft.weight} ${Math.round(px)}px ${ft.css}`;

/** Aspetta i font delle scritte (se sono font web) prima di disegnarle sulle tele. */
async function loadTextFonts(st) {
  if (typeof document === 'undefined' || !document.fonts || !document.fonts.load) return;
  const ids = [...(st.standTexts || []).filter(t => t.text.trim()).map(t => t.font), st.outerText && st.outerTextFont].filter(Boolean);
  try { await Promise.all(ids.map(id => document.fonts.load(fontCss(fontOf(id), 100), 'AZ'))); } catch (e) { /* uso il ripiego */ }
}

/** Cosa mostrano i maxischermi: i loghi della partita o un'immagine caricata. */
export const SCREEN_SHOWS = [{ id: 'match', label: 'Loghi della partita' }, { id: 'image', label: 'La tua immagine' }];
/** Reti delle porte: disegni (due colori). */
export const NET_PATTERNS = [
  { id: 'square', label: 'Maglia quadrata' }, { id: 'diamond', label: 'A rombi' }, { id: 'hex', label: 'Esagonale' },
  { id: 'stripes', label: 'A strisce' }, { id: 'checks', label: 'A scacchi' }, { id: 'rings', label: 'A cerchi' }
];
export const SCREENS = [
  { id: 'none', label: 'Nessuno' },
  { id: 'ring', label: 'Anello a 360°' },
  { id: 'ends', label: 'Sopra le curve' }
];
export const ROOFS = [
  { id: 'none',     label: 'Nessuna' },
  { id: 'truss',    label: 'Reticolare in acciaio' },
  { id: 'membrane', label: 'Moderna' },
  { id: 'girders',  label: 'Travi rosse su torri' },
  { id: 'shell',    label: 'Involucro a cuscini' },
  { id: 'wave',     label: 'Ondulata a sella' },
  { id: 'stands',   label: 'Tetti separati per tribuna' },
  { id: 'anfield',  label: 'Tetti con le travi sopra (Anfield)' },
  { id: 'dome',     label: 'Cupola a raggiera' },
  { id: 'tent',     label: 'Tenda con pennoni' },
  { id: 'petals',   label: 'Petali' },
  { id: 'dragon',   label: 'Drago a pannelli solari' },
  { id: 'crown',    label: 'Corona di vele piegate' },
  { id: 'blades',   label: 'Lame d\'acciaio (Bernabéu)' },
  { id: 'sliding',  label: 'Pannelli scorrevoli (Wembley)' },
  { id: 'retract',  label: 'Tetto apribile (Amsterdam)' }
];
/** Coperture che avvolgono tutto lo stadio con un'unica superficie (si estendono sempre tutto intorno). */
export const WRAP_ROOFS = ['shell', 'wave', 'dome', 'tent', 'petals', 'crown', 'blades'];
const SHELLISH = ['shell', 'tent', 'petals'];
/** Coperture che si possono mescolare settore per settore (le altre avvolgono tutto o stanno su torri comuni). */
export const MIX_ROOFS = ['none', 'membrane', 'truss', 'stands', 'anfield', 'dragon', 'sliding'];
/** Coperture "una per tribuna" (ogni tribuna alla sua altezza): Stamford Bridge e Anfield. */
const STANDS_ROOFS = ['stands', 'anfield'], isStands = (r) => STANDS_ROOFS.includes(r);
/** Facciate inglesi (parete chiara sopra il basamento): Stamford Bridge e Anfield (mattoni rossi). */
const CLAD_FACADES = ['cladding', 'brick'], isClad = (f) => CLAD_FACADES.includes(f);
/** Texture che si possono mettere sulla copertura ('auto' = quella dello stile) e coperture che la accettano. */
export const ROOF_TEXTURES = [
  { id: 'auto',       label: 'Quella dello stile' },
  { id: 'corrugated', label: 'Lamiera grecata' },
  { id: 'standing',   label: 'Lamiera aggraffata' },
  { id: 'barrel',     label: 'Lamiera curva' },
  { id: 'membrane',   label: 'Membrana tesa' },
  { id: 'solar',      label: 'Pannelli solari' },
  { id: 'cushions',   label: 'Cuscini a rombi' },
  { id: 'quilt',      label: 'Cuscini a spicchi' },
  { id: 'glass',      label: 'Vetro trasparente' }
];
export const TEXTURE_ROOFS = ['membrane', 'truss', 'girders', 'dragon', 'dome', 'wave', 'crown', 'blades', 'sliding', 'retract'];
/** Ondulazione della copertura: altezza massima delle onde (m), numero di onde sul giro (cursori). */
export const ROOF_WAVE_MAX = 14, ROOF_WAVES = [1, 8];
export const ROOF_COVERS = [
  { id: 'all',     label: 'Tutto unito' },
  { id: 'sectors', label: 'Staccata per settore' },
  { id: 'main',    label: 'Solo la tribuna principale' },
  { id: 'stands',  label: 'Entrambe le tribune' },
  { id: 'ends',    label: 'Solo le curve' },
  { id: 'pick',    label: 'Scegli i settori' }
];
export const ROOF_REACHES = [
  { id: 'open',   label: 'Molto aperta', m: -8 },
  { id: 'less',   label: 'Aperta',       m: -4 },
  { id: 'normal', label: 'Normale',      m: 0 },
  { id: 'more',   label: 'Coperta',      m: 6 },
  { id: 'max',    label: 'Quasi chiusa', m: 13 }
];
/** Arco sopra lo stadio (come a Wembley): regge la copertura con i cavi; va con tutte le coperture (anche senza). */
export const ARCHES = [
  { id: 'none',    label: 'Nessuno' },
  { id: 'lean',    label: 'Inclinato su una tribuna' },
  { id: 'upright', label: 'Dritto sopra il campo' }
];
/** Metri in più verso il campo (positivi) o verso fuori (negativi) del bordo interno della copertura. */
const reachOf_ = (st) => (ROOF_REACHES.find(r => r.id === st.roofReach) || ROOF_REACHES[2]).m;
export const LIGHTS = [
  { id: 'roof',   label: 'Sul bordo del tetto' },
  { id: 'towers', label: 'Quattro torri faro' },
  { id: 'none',   label: 'Nessuno' }
];
export const FACADES = [
  { id: 'wall',    label: 'Muro liscio' },
  { id: 'columns', label: 'Pilastri' },
  { id: 'struts',  label: 'Struttura a vista e basamento' },
  { id: 'stairs',  label: 'Scalinate e recinzione (Maradona)' },
  { id: 'arena',   label: 'Sbalzo a raggiera (Amsterdam)' },
  { id: 'bands',   label: 'Fasce orizzontali' },
  { id: 'esplanade', label: 'Spianata rialzata' },
  { id: 'glass',   label: 'Vetrate scure' },
  { id: 'panels',  label: 'Rivestimento a pannelli' },
  { id: 'cladding', label: 'Inglese con ingresso' },
  { id: 'brick',    label: 'Mattoni rossi e pannelli bianchi (Anfield)' },
  { id: 'curtain',  label: 'Vetrate e colonnato (Wembley)' }
];
/** Ingressi monumentali fuori dallo stadio (al centro dei lati scelti). */
export const ENTRANCES = [
  { id: 'none',   label: 'Nessuno' },
  { id: 'portal', label: 'Portale vetrato' },
  { id: 'arch',   label: 'Arco monumentale' },
  { id: 'canopy', label: 'Pensilina a sbalzo' },
  { id: 'towers', label: 'Torri gemelle' }
];
export const ENTRANCE_W = [14, 44], ENTRANCE_H = [8, 24]; // larghezza e altezza (m) dei cursori
export const ENTRANCE_LOGO = [60, 150];                      // grandezza del logo sopra l'ingresso (% della misura normale)
/** Tifo (solo nel live): bandiere e coreografie, salvate con lo stadio. */
export const FLAG_SIZES = [{ id: 'S', label: 'Piccola' }, { id: 'M', label: 'Media' }, { id: 'L', label: 'Bandierone' }];
export const FLAG_PATTERNS = [
  { id: 'plain', label: 'Tinta unita' }, { id: 'vstripes', label: 'Strisce verticali' }, { id: 'hstripes', label: 'Strisce orizzontali' },
  { id: 'diagonal', label: 'Diagonale' }, { id: 'image', label: 'La tua immagine' }
];
export const CHOREO_TYPES = [{ id: 'banner', label: 'Telone' }];
export const MAX_FLAGS = 40, MAX_CHOREOS = 8, CHOREO_SIZE = [10, 100];
const imgUrl = (v) => (/^(https?:|data:image\/)/.test(String(v || '')) ? String(v) : '');
export function normalizeFans(src) {
  const f = src && typeof src === 'object' ? src : {}, ringOk = (v) => [0, 1, 2].includes(Number(v)) ? Number(v) : 0;
  const bools = (v, n, def) => Array.from({ length: n }, (_, i) => (Array.isArray(v) ? !!v[i] : def[i]));
  const flags = (Array.isArray(f.flags) ? f.flags : Object.values(f.flags || {})).slice(0, MAX_FLAGS).map(x => ({
    side: [0, 1, 2, 3].includes(Number(x && x.side)) ? Number(x.side) : 1, ring: ringOk(x && x.ring),
    pos: Math.round(Math.min(100, Math.max(0, Number(x && x.pos) || 50))),
    size: oneOf(FLAG_SIZES, x && x.size, 'M'), pattern: oneOf(FLAG_PATTERNS, x && x.pattern, 'vstripes'),
    c1: validColor(x && x.c1, '#1e5bb8'), c2: validColor(x && x.c2, '#ffffff'), image: imgUrl(x && x.image)
  }));
  const choreos = (Array.isArray(f.choreos) ? f.choreos : Object.values(f.choreos || {})).slice(0, MAX_CHOREOS).map(x => ({
    type: 'banner', sides: bools(x && x.sides, 4, [false, true, false, false]),
    rings: bools(x && x.rings, 3, [true, true, true]),
    size: Math.round(Math.min(CHOREO_SIZE[1], Math.max(CHOREO_SIZE[0], Number(x && x.size) || 100))), image: imgUrl(x && x.image)
  }));
  return { flags, choreos };
}

/**
 * Scritte sugli spalti: [{ text, side (TEXT_SIDES), ring (0 = tutti), font, color, pos 0-100, size 20-100 }]. Gli stadi
 * salvati con una scritta sola (standText...) la ritrovano come prima della lista.
 */
const listOf = (v) => (Array.isArray(v) ? v : v && typeof v === 'object' ? Object.values(v) : []);
function normalizeStandTexts(src) {
  let list = listOf(src.standTexts);
  if (!list.length && String(src.standText || '').trim()) {
    list = [{ text: src.standText, side: src.standTextSide, ring: src.standTextRing, font: src.standTextFont, color: src.colors && src.colors.standText }];
  }
  return list.slice(0, MAX_STAND_TEXTS).map(t => ({
    text: String((t && t.text) || '').slice(0, MAX_STAND_TEXT),
    side: oneOf(TEXT_SIDES, t && t.side, 'far'),
    ring: [0, 1, 2, 3].includes(Number(t && t.ring)) ? Number(t.ring) : 1,
    font: oneOf(TEXT_FONTS, t && t.font, 'black'),
    color: validColor(t && t.color, '#ffffff'),
    pos: Math.round(Math.min(100, Math.max(0, t && t.pos !== undefined && t.pos !== '' ? Number(t.pos) || 0 : 50))),
    size: Math.round(Math.min(STAND_TEXT_SIZE[1], Math.max(STAND_TEXT_SIZE[0], Number(t && t.size) || 78)))
  }));
}

/** Maxischermi sugli spalti (tra i seggiolini, come al Maradona): quanti al massimo e misure (m) dei cursori. */
export const MAX_STAND_SCREENS = 8, STAND_SCREEN_W = [4, 30], STAND_SCREEN_H = [2, 12];
function normalizeStandScreens(v) {
  const num = (x, lo, hi, d) => Math.round(Math.min(hi, Math.max(lo, x === undefined || x === '' || Number.isNaN(Number(x)) ? d : Number(x))));
  return listOf(v).slice(0, MAX_STAND_SCREENS).map(t => ({
    side: oneOf(TEXT_SIDES, t && t.side, 'right'),
    ring: [1, 2, 3].includes(Number(t && t.ring)) ? Number(t.ring) : 1,
    pos: num(t && t.pos, 0, 100, 50), elev: num(t && t.elev, 0, 100, 60),
    w: num(t && t.w, STAND_SCREEN_W[0], STAND_SCREEN_W[1], 14), h: num(t && t.h, STAND_SCREEN_H[0], STAND_SCREEN_H[1], 6),
    show: t && t.show === 'image' ? 'image' : 'match', image: imgUrl(t && t.image)
  }));
}

/** Cosa c'è sul pannello del cubo (muro dell'Amsterdam ArenA). */
export const CUBE_PANELS = [
  { id: 'name',  label: 'Nome dello stadio' },
  { id: 'logo',  label: 'Logo della squadra' },
  { id: 'image', label: 'La tua immagine' }
];
export const ENTRANCE_FITS = [
  { id: 'fill', label: 'Riempie il pannello' },
  { id: 'fit',  label: 'Intera' }
];

/** Dove mettere il logo della squadra (anche più posti insieme). */
export const LOGO_PLACES = [
  { id: 'entrance', label: 'Sull\'ingresso' },
  { id: 'roof',     label: 'Sul tetto delle tribune' },
  { id: 'facade',   label: 'Fuori, sulle curve' },
  { id: 'pitch',    label: 'Al centro del campo' }
];
export const TEXT_PLACES = [
  { id: 'facade', label: 'Sulla facciata' },
  { id: 'roof',   label: 'Sul fronte del tetto' }
];

const DEFAULT = {
  name: '', rings: 2, ringsEnds: 0, ringsSides: [0, 0, 0, 0], horseshoe: false, vomitories: false, standGap: 0, endGap: 0, rake: 100, rakeEach: false, rakeSides: [100, 100, 100, 100], tierSpread: 0, cornerGap: 18, apronStyle: 'grass', groundStyle: 'concrete', adBoards: 'none', track: false, shape: 'rounded', corners: 'closed', mowing: 'stripes', seatMode: 'single',
  roof: 'none', roofCover: 'all', roofSectors: [true, false, false, false], roofReach: 'normal', lights: 'towers', facade: 'wall', ramps: false, boxes: false, shellPattern: 'rhombus', domeTeeth: true, arch: 'none', screen: 'none',
  roofSides: ['', '', '', ''], roofTexture: 'auto', roofWave: 0, roofWaves: 4, roofWaveShift: 0,
  seatMosaic: 'none', standTexts: [], standScreens: [],
  outerText: '', outerTextFont: 'black', outerTextStyle: 'outline', outerTextSize: 'M', outerTextPlace: 'facade', logoPlaces: [], wallTexture: 'concrete',
  entrance: 'none', entranceSides: [true, false, false, false], entranceWidth: 26, entranceHeight: 14, entranceLogo: 100, entranceImage: '', entranceImageFit: 'fill', cubePanel: 'name', cubeImage: '', cubeImageFit: 'fill', fans: { flags: [], choreos: [] },
  colors: {
    grass: '#3d8b37', track: '#b4452f', seatA: '#1e5bb8', seatB: '#ffffff', seatC: '#c62828', seatD: '#ffd400', parapet: '#e6e6e6', structure: '#a5a5a5',
    roof: '#cfd4da', steel: '#767d86', accent: '#1e5bb8', girder: '#c0392b', glow: '#e30613',
    net: '#f4f4f4', net2: '#d0122d', standText: '#ffffff', outerText: '#1d3f8f', outerPanel: '#ffffff', screen: '#152c78', trackLines: '#ffffff',
    mosaicB: '#ffffff', mosaicC: '#9e9e9e', aisle: '#c4c7cb', apron: '#b24f3c', wall: '', ground: '', ads: '#c8102e', mosaicD: '', roofLight: '', entrance: '#1e5bb8', entranceStone: '#e9e4da', cladding: '#e9ecef', podium: '#d8c7a0', arch: '#f2f4f6'
  }
};

/** Chiave del colore di un settore in seatGrid: lato (0-3) e anello (0-2). */
export const gridKey = (side, ring) => `${side}-${ring}`;

/**
 * Colori per settore e anello che riproducono la colorazione attuale (per partire da lì quando si sceglie
 * "Ogni settore e anello").
 */
export function seatGridFrom(st) {
  const c = st.colors, pal = [c.seatA, c.seatB, c.seatC, c.seatD], out = {};
  for (let side = 0; side < 4; side++) {
    for (let ring = 0; ring < 3; ring++) {
      const k = { sectors: side % 2, rings: ring, sides: side, grid: -1 }[st.seatMode] ?? 0; // tinta unita: colore A
      out[gridKey(side, ring)] = k < 0 ? (st.seatGrid || {})[gridKey(side, ring)] || pal[side] : pal[k];
    }
  }
  return out;
}

/** Stili rapidi: cambiano struttura, copertura e colori (il nome resta). */
export const PRESETS = [
  {
    id: 'maradona', label: 'Stile Maradona',
    desc: 'Ovale con la pista blu (anche dietro le porte), due anelli a mosaico azzurro, blu, bianco e giallo, cartelloni LED a bordo campo e tra gli anelli, tetto in lamiera con i tralicci e le batterie di fari, schermi sulle curve; fuori il cemento a vista con i puntoni e le scalinate, la recinzione gialla e i cancelli con le insegne dei settori.',
    st: {
      rings: 2, track: true, apronStyle: 'tartan', groundStyle: 'concrete', adBoards: 'both', screen: 'ends', shape: 'oval', corners: 'closed', mowing: 'stripes',
      seatMode: 'single', seatMosaic: 'mix', roof: 'truss', lights: 'roof', facade: 'stairs',
      colors: {
        grass: '#3f8a35', track: '#2a63c8', trackLines: '#eef3fb', seatA: '#2b9ae8', mosaicB: '#1b4fc0', mosaicC: '#f4f6f8', mosaicD: '#f2cc2c',
        parapet: '#e7eaee', structure: '#b3b1ab', roof: '#9da3a9', steel: '#6c7178', accent: '#1f6fd1', ads: '#d0122d', screen: '#0d2a7a'
      }
    }
  },
  {
    id: 'sansiro', label: 'Stile San Siro',
    desc: 'Tre anelli con angoli arrotondati e un colore per lato (blu, arancio, verde, rosso), tetto chiaro a botti sotto il reticolo di travi rosse che poggia sulle quattro torri d\'angolo, rampe a spirale, fasce orizzontali, cartelloni LED e schermi sulle curve.',
    st: {
      rings: 3, track: false, shape: 'rounded', corners: 'closed', mowing: 'stripes', seatMode: 'sides', seatMosaic: 'shades', roof: 'girders', lights: 'roof', facade: 'bands', ramps: true,
      adBoards: 'both', screen: 'ends', apronStyle: 'grass', groundStyle: 'concrete',
      colors: {
        grass: '#2f8a3a', seatA: '#1f4fa8', seatB: '#e4702a', seatC: '#1f7f4f', seatD: '#c81e32', parapet: '#ebe8e2', structure: '#bdb9b0', ads: '#1f4fa8',
        roof: '#dfe2e5', steel: '#2b2f34', girder: '#c0392b'
      }
    }
  },
  {
    id: 'allianz', label: 'Stile Allianz Arena',
    desc: 'Tre anelli ripidi di seggiolini rossi dentro un involucro bianco a cuscini che di notte si illumina, sopra una spianata rialzata.',
    st: {
      rings: 3, track: false, shape: 'rounded', corners: 'closed', mowing: 'stripes', seatMode: 'single', roof: 'shell', lights: 'roof', facade: 'esplanade', ramps: false,
      colors: {
        grass: '#2e8b3a', seatA: '#c8102e', parapet: '#9ea3a9', structure: '#8e939a', roof: '#f4f6f8', steel: '#8a9099', glow: '#e30613'
      }
    }
  },
  {
    id: 'wembley', label: 'Stile Wembley',
    desc: 'Tre anelli di seggiolini rossi con i palchi sotto il tetto di grandi pannelli chiari, uguale sulle due tribune e aperto un poco sopra le curve, con i pannelli scorrevoli e le travi bianche, retto dal grande arco bianco inclinato che di notte si accende; fuori il rivestimento argento, la fascia reticolare bianca sotto il tetto e l\'ingresso con lo schermo rosso.',
    st: {
      rings: 3, tierSpread: 100, track: false, shape: 'oval', corners: 'closed', mowing: 'stripes', seatMode: 'single', roof: 'sliding', roofReach: 'max', arch: 'lean',
      lights: 'roof', facade: 'curtain', ramps: false, boxes: true, screen: 'ends', adBoards: 'both', entrance: 'portal', entranceSides: [true, false, false, false],
      entranceWidth: 40, entranceHeight: 18,
      colors: {
        grass: '#2f8f3a', seatA: '#c8102e', parapet: '#e4e6e9', structure: '#7f868d', roof: '#d3d7dc', steel: '#3b4046', girder: '#f1f2f3',
        arch: '#f4f5f6', screen: '#101c3a', ads: '#c8102e', entrance: '#c8102e', accent: '#c5cad0'
      }
    }
  },
  {
    id: 'amsterdam', label: 'Stile Amsterdam ArenA',
    desc: 'Due anelli di seggiolini rossi con i palchi sotto il tetto a cupola bassa con la fascia di pannelli solari e l\'apertura rettangolare sopra il campo; le due grandi travi reticolari bianche ad arco, da una tribuna all\'altra su quattro piloni, reggono i pannelli apribili raccolti sopra le tribune. Fuori l\'anello di sopra a sbalzo sulle travi inclinate, la fascia bianca con le righe rosse, l\'ingresso principale con l\'edificio a strisce gialle e il disco del logo tra le torri e, su una curva, il cubo bianco coi cerchi tra le torri cilindriche.',
    st: {
      rings: 2, tierSpread: 30, track: false, shape: 'oval', corners: 'closed', mowing: 'stripes', seatMode: 'single', roof: 'retract', roofReach: 'normal',
      lights: 'roof', facade: 'arena', ramps: false, boxes: true, screen: 'ends', adBoards: 'both',
      colors: {
        grass: '#2f8a3a', seatA: '#d4202c', parapet: '#e6e4df', structure: '#c4bdb0', roof: '#bdbab3', steel: '#c3c7cb', girder: '#f2f3f4',
        accent: '#d2122e', cladding: '#f1f2f3', screen: '#151a2e', ads: '#d4202c'
      }
    }
  },
  {
    id: 'velodrome', label: 'Stile Vélodrome',
    desc: 'Due anelli di seggiolini bianchi con i vomitori scuri e le scalette grigie, cartelloni azzurri a bordo campo; copertura bianca quasi tonda a cuscini radiali, alta sopra le curve, con le travi d\'acciaio sotto; fuori la fascia bianca che sui lati scende quasi a terra, sulle curve i piani in cemento a vista e su una curva l\'ingresso principale con la vetrata a lamelle e gli schermi.',
    st: {
      rings: 2, track: false, shape: 'rounded', corners: 'closed', mowing: 'checks', seatMode: 'single', seatMosaic: 'shades', roof: 'wave', lights: 'roof', facade: 'glass', ramps: false, screen: 'ends',
      vomitories: true, adBoards: 'pitch',
      colors: {
        grass: '#3a9a3e', seatA: '#eef1f4', parapet: '#dfe3e8', structure: '#cdc8bd', roof: '#f5f7f9', steel: '#6f777f', screen: '#13285e',
        aisle: '#80878f', ads: '#2a8fd6'
      }
    }
  },
  {
    id: 'kaohsiung', label: 'Stile Kaohsiung (drago)',
    desc: 'Spalti a ferro di cavallo, pista azzurra con il fondo rosso; nastro largo di pannelli solari a scaglie retto da grandi tubi bianchi a spirale che salgono da terra, che alle estremità scende a terra e continua fuori con la coda del drago.',
    st: {
      rings: 2, ringsEnds: 0, horseshoe: true, track: true, apronStyle: 'color', shape: 'oval', corners: 'closed', mowing: 'stripes', seatMode: 'sectors', seatMosaic: 'shades',
      roof: 'dragon', roofCover: 'all', roofReach: 'normal', lights: 'roof', facade: 'wall', ramps: false, boxes: false, screen: 'ends',
      colors: {
        grass: '#3f8f3a', track: '#6fb3e6', trackLines: '#ffffff', apron: '#b24f3c', seatA: '#2f6fd1', seatB: '#2e9b5e', parapet: '#e8eaec',
        structure: '#d6ccb9', roof: '#3f5f96', steel: '#f2f4f6', screen: '#101b33'
      }
    }
  },
  {
    id: 'foshan', label: 'Stile Foshan (corona di vele)',
    desc: 'Ovale con pista rossa e fondo verde, anello basso rosso e alto grigio-blu; corona quasi tonda di vele bianche piegate a zig-zag tra due anelli di tubi bianchi, su colonne a lama inclinate, con la passerella sotto il tetto.',
    st: {
      rings: 2, ringsEnds: 0, track: true, apronStyle: 'color', shape: 'oval', corners: 'closed', mowing: 'stripes', seatMode: 'rings', seatMosaic: 'none',
      roof: 'crown', roofReach: 'more', lights: 'roof', facade: 'columns', ramps: false, boxes: false, screen: 'ends',
      colors: {
        grass: '#4a8f3c', track: '#9e4634', trackLines: '#ffffff', apron: '#2d6b4f', seatA: '#c63a2e', seatB: '#3c4757', parapet: '#eceef0',
        structure: '#dcd9d2', roof: '#f6f7f8', steel: '#f3f4f5', screen: '#14181f'
      }
    }
  },
  {
    id: 'anfield', label: 'Stile Anfield',
    desc: 'Quattro tribune squadrate attaccate al campo con gli angoli chiusi e seggiolini rossi; ogni tribuna ha il suo tetto bianco con davanti la larga fascia di lastre traslucide e sopra la grande trave reticolare triangolare. La Main Stand a tre anelli è la più alta: la sua trave enorme va oltre le curve e scende a terra con due gambe a traliccio, il muro è di mattoni rossi con i pilastri alti e il nastro vetrato in cima; la Kop è un anello solo, ripido, con la reticolare sopra il tetto; fuori le altre tribune hanno il basamento di mattoni e la parete bianca con le vetrate.',
    st: {
      rings: 2, ringsEnds: 0, ringsSides: [3, 2, 2, 1], rakeEach: true, rakeSides: [100, 105, 100, 125], track: false, shape: 'rect', corners: 'closed', mowing: 'stripes',
      seatMode: 'single', seatMosaic: 'none', roof: 'anfield', roofCover: 'all', roofReach: 'normal', lights: 'roof', facade: 'brick', ramps: false, boxes: true,
      screen: 'none', adBoards: 'both', standGap: 0, endGap: 0,
      colors: {
        grass: '#3a983f', seatA: '#c8102e', parapet: '#eef0f2', structure: '#b9bcc0', roof: '#f1f3f5', girder: '#e9ecef', steel: '#9ca3aa',
        accent: '#c8102e', cladding: '#f3f4f5', podium: '#b5532f', glow: '#ffffff', aisle: '#7d838a', ads: '#c8102e'
      }
    }
  },
  {
    id: 'bernabeu', label: 'Stile Bernabéu',
    desc: 'Tre anelli di seggiolini blu in una pianta quasi quadrata; facciata di grandi lame d\'acciaio orizzontali con il bordo ondulato sopra il basamento vetrato, tetto a lame concentriche, travi bianche sotto e maxischermo a 360°. Di notte la facciata si illumina.',
    st: {
      rings: 3, ringsEnds: 0, track: false, shape: 'soft', corners: 'closed', mowing: 'stripes', seatMode: 'single', seatMosaic: 'shades',
      roof: 'blades', roofReach: 'normal', lights: 'roof', facade: 'wall', ramps: false, boxes: true, screen: 'ring',
      colors: {
        grass: '#3f8f3c', seatA: '#24418f', parapet: '#1d2846', structure: '#5c6168', roof: '#cfd3d8', steel: '#eef0f2', screen: '#0d2a7a', aisle: '#2b3654'
      }
    }
  },
  {
    id: 'comunale', label: 'Comunale',
    desc: 'Un anello con curve staccate, pista d\'atletica e quattro torri faro.',
    st: {
      rings: 1, track: true, shape: 'oval', corners: 'open', mowing: 'plain', seatMode: 'sectors', roof: 'none', lights: 'towers', facade: 'wall',
      colors: { grass: '#4a8f3c', track: '#b4452f', seatA: '#1e5bb8', seatB: '#ffd400', parapet: '#e6e6e6', structure: '#a5a5a5', steel: '#8a9099' }
    }
  }
];

/** Stadio con lo stile rapido applicato: nome, capienza, scritte (e foto) restano quelli di `st`. */
export function applyPreset(st, id) {
  const p = PRESETS.find(x => x.id === id);
  if (!p) return normalizeStadium(st);
  const base = defaultStadium(), c = st.colors || {};
  return normalizeStadium({
    ...base, ...p.st, colors: { ...base.colors, ...p.st.colors, standText: c.standText, outerText: c.outerText, outerPanel: c.outerPanel },
    name: st.name, capacityCustom: st.capacityCustom, image: st.image, capacity: st.capacity,
    standTexts: st.standTexts, standScreens: st.standScreens, fans: st.fans, standText: st.standText, standTextSide: st.standTextSide, standTextRing: st.standTextRing, standTextFont: st.standTextFont,
    outerText: st.outerText, outerTextFont: st.outerTextFont, outerTextStyle: st.outerTextStyle, outerTextSize: st.outerTextSize, outerTextPlace: st.outerTextPlace, seatGrid: st.seatGrid,
    logoPlaces: st.logoPlaces
  });
}

export function defaultStadium() { return JSON.parse(JSON.stringify(DEFAULT)); }

const validColor = (c, def) => (/^#[0-9a-f]{6}$/i.test(String(c || '')) ? String(c).toLowerCase() : def);
const oneOf = (list, v, def) => (list.some(o => o.id === v) ? v : def);

/** Stadio con tutti i campi validi (quelli mancanti o sbagliati tornano ai valori predefiniti). */
export function normalizeStadium(s) {
  const src = s && typeof s === 'object' ? s : {};
  const c = { ...(src.colors || {}) };
  // stadi salvati prima: "Mosaico a 3 colori" era una colorazione, ora è tinta unita + effetto mosaico con due colori sparsi
  let seatMode = src.seatMode, seatMosaic = src.seatMosaic === true ? 'shades' : src.seatMosaic;
  if (seatMode === 'mosaic') {
    seatMode = 'single'; seatMosaic = 'mix';
    if (!c.mosaicB) c.mosaicB = c.seatB;
    if (!c.mosaicC) c.mosaicC = c.seatC;
  }
  const out = {
    name: String(src.name || '').slice(0, MAX_NAME),
    rings: oneOf(RINGS, Number(src.rings), DEFAULT.rings),
    ringsEnds: [1, 2, 3].includes(Number(src.ringsEnds)) ? Number(src.ringsEnds) : 0, // 0 = come le tribune
    // anelli di un solo settore (per lato, come SEAT_SIDES): 0 = come tribune o curve
    ringsSides: [0, 1, 2, 3].map(i => ([1, 2, 3].includes(Number((src.ringsSides || [])[i])) ? Number(src.ringsSides[i]) : 0)),
    horseshoe: !!src.horseshoe,
    vomitories: !!src.vomitories,
    // spalti: metri in più tra il campo e le tribune / le curve, pendenza (100 = normale) e apertura agli angoli
    standGap: Math.round(Math.min(STAND_GAP_MAX, Math.max(0, Number(src.standGap) || 0))),
    endGap: Math.round(Math.min(STAND_GAP_MAX, Math.max(0, Number(src.endGap) || 0))),
    rake: Math.round(Math.min(RAKE_MAX, Math.max(RAKE_MIN, Number(src.rake) || 100))),
    rakeEach: !!src.rakeEach,
    tierSpread: Math.round(Math.min(TIER_SPREAD_MAX, Math.max(0, Number(src.tierSpread) || 0))),
    rakeSides: [0, 1, 2, 3].map(i => Math.round(Math.min(RAKE_MAX, Math.max(RAKE_MIN, Number((src.rakeSides || [])[i]) || Number(src.rake) || 100)))),
    cornerGap: Math.round(Math.min(CORNER_GAP_MAX, Math.max(CORNER_GAP_MIN, Number(src.cornerGap) || 18))),
    // stadi salvati prima: "fondo colorato intorno alla pista" (trackApron) = resina colorata
    apronStyle: oneOf(APRON_STYLES, src.apronStyle, src.trackApron ? 'color' : DEFAULT.apronStyle),
    groundStyle: oneOf(GROUND_STYLES, src.groundStyle, DEFAULT.groundStyle),
    adBoards: oneOf(AD_BOARDS, src.adBoards, DEFAULT.adBoards),
    track: !!src.track,
    shape: oneOf(SHAPES, src.shape, DEFAULT.shape),
    corners: oneOf(CORNERS, src.corners, DEFAULT.corners),
    mowing: oneOf(MOWING, src.mowing, DEFAULT.mowing),
    seatMode: oneOf(SEAT_MODES, seatMode, DEFAULT.seatMode),
    roof: oneOf(ROOFS, src.roof, DEFAULT.roof),
    roofCover: oneOf(ROOF_COVERS, src.roofCover, DEFAULT.roofCover),
    // "Scegli i settori": quali lati hanno la copertura (per lato, come SEAT_SIDES)
    roofSectors: Array.isArray(src.roofSectors) || (src.roofSectors && typeof src.roofSectors === 'object')
      ? [0, 1, 2, 3].map(i => !!src.roofSectors[i]) : [...DEFAULT.roofSectors],
    roofReach: oneOf(ROOF_REACHES, src.roofReach, DEFAULT.roofReach),
    lights: oneOf(LIGHTS, src.lights, DEFAULT.lights),
    facade: oneOf(FACADES, src.facade, DEFAULT.facade),
    wallTexture: oneOf(WALL_TEXTURES, src.wallTexture, DEFAULT.wallTexture),
    entrance: oneOf(ENTRANCES, src.entrance, DEFAULT.entrance),
    entranceSides: Array.isArray(src.entranceSides) || (src.entranceSides && typeof src.entranceSides === 'object')
      ? [0, 1, 2, 3].map(i => !!src.entranceSides[i]) : [...DEFAULT.entranceSides],
    entranceWidth: Math.round(Math.min(ENTRANCE_W[1], Math.max(ENTRANCE_W[0], Number(src.entranceWidth) || DEFAULT.entranceWidth))),
    entranceHeight: Math.round(Math.min(ENTRANCE_H[1], Math.max(ENTRANCE_H[0], Number(src.entranceHeight) || DEFAULT.entranceHeight))),
    entranceLogo: Math.round(Math.min(ENTRANCE_LOGO[1], Math.max(ENTRANCE_LOGO[0], Number(src.entranceLogo) || DEFAULT.entranceLogo))),
    // immagine personale sui pannelli dell'ingresso (indirizzo dell'immagine caricata, o anteprima locale)
    entranceImage: /^(https?:|data:image\/)/.test(String(src.entranceImage || '')) ? String(src.entranceImage) : '',
    entranceImageFit: oneOf(ENTRANCE_FITS, src.entranceImageFit, DEFAULT.entranceImageFit),
    cubePanel: oneOf(CUBE_PANELS, src.cubePanel, DEFAULT.cubePanel),
    cubeImage: /^(https?:|data:image\/)/.test(String(src.cubeImage || '')) ? String(src.cubeImage) : '',
    cubeImageFit: oneOf(ENTRANCE_FITS, src.cubeImageFit, DEFAULT.cubeImageFit),
    fans: normalizeFans(src.fans),
    ramps: !!src.ramps,
    boxes: !!src.boxes,
    shellPattern: oneOf(SHELL_PATTERNS, src.shellPattern, DEFAULT.shellPattern),
    domeTeeth: src.domeTeeth === undefined ? DEFAULT.domeTeeth : !!src.domeTeeth,
    arch: oneOf(ARCHES, src.arch, DEFAULT.arch),
    // copertura settore per settore ('' = come la copertura scelta), texture e ondulazione
    roofSides: [0, 1, 2, 3].map(i => { const v = src.roofSides && typeof src.roofSides === 'object' ? src.roofSides[i] : ''; return MIX_ROOFS.includes(v) ? v : ''; }),
    roofTexture: oneOf(ROOF_TEXTURES, src.roofTexture, DEFAULT.roofTexture),
    roofWave: Math.round(Math.min(100, Math.max(0, Number(src.roofWave) || 0))),
    roofWaves: Math.round(Math.min(ROOF_WAVES[1], Math.max(ROOF_WAVES[0], Number(src.roofWaves) || DEFAULT.roofWaves))),
    roofWaveShift: Math.round(Math.min(100, Math.max(0, Number(src.roofWaveShift) || 0))),
    screen: oneOf(SCREENS, src.screen, DEFAULT.screen),
    seatMosaic: oneOf(MOSAICS, seatMosaic, DEFAULT.seatMosaic),
    standTexts: normalizeStandTexts(src),
    screenShow: src.screenShow === 'image' ? 'image' : 'match',
    screenImage: imgUrl(src.screenImage),
    netPattern: oneOf(NET_PATTERNS, src.netPattern, 'square'),
    standScreens: normalizeStandScreens(src.standScreens),
    outerText: String(src.outerText || '').slice(0, MAX_OUTER_TEXT),
    outerTextFont: oneOf(TEXT_FONTS, src.outerTextFont, DEFAULT.outerTextFont),
    outerTextStyle: oneOf(OUTER_STYLES, src.outerTextStyle, DEFAULT.outerTextStyle),
    outerTextSize: oneOf(TEXT_SIZES, src.outerTextSize, DEFAULT.outerTextSize),
    outerTextPlace: oneOf(TEXT_PLACES, src.outerTextPlace, DEFAULT.outerTextPlace),
    logoPlaces: Array.isArray(src.logoPlaces) ? LOGO_PLACES.map(o => o.id).filter(id => src.logoPlaces.includes(id)) : [],
    // capienza scelta dalla squadra (0 = calcolata dai seggiolini)
    capacityCustom: Math.min(MAX_CAPACITY, Math.max(0, Math.round(Number(src.capacityCustom) || 0))),
    colors: Object.fromEntries(Object.entries(DEFAULT.colors).map(([k, d]) => [k, validColor(c[k], d)]))
  };
  // un colore per ogni lato e anello (modalità "Ogni settore e anello")
  const grid = src.seatGrid && typeof src.seatGrid === 'object' ? src.seatGrid : {}, pal = [out.colors.seatA, out.colors.seatB, out.colors.seatC, out.colors.seatD];
  out.seatGrid = {};
  for (let side = 0; side < 4; side++) for (let ring = 0; ring < 3; ring++) out.seatGrid[gridKey(side, ring)] = validColor(grid[gridKey(side, ring)], pal[side]);
  if (src.image) out.image = String(src.image);
  if (src.capacity) out.capacity = Number(src.capacity) || 0;
  return out;
}

/** Anelli di ogni lato (indice come SEAT_SIDES: 0 tribuna vicina, 1 curva destra, 2 tribuna di fronte, 3 curva sinistra). */
export function ringsBySide(st) {
  const ends = st.ringsEnds || st.rings, sides = st.ringsSides || [];
  return [0, 1, 2, 3].map(i => sides[i] || (i % 2 ? ends : st.rings));
}

/** Pendenza di ogni lato (come ringsBySide): uguale per tutti o settore per settore. */
export function rakesBySide(st) {
  const base = st.rake || 100;
  return [0, 1, 2, 3].map(i => (st.rakeEach && st.rakeSides ? st.rakeSides[i] || base : base));
}

/** Anelli del settore più alto. */
export const maxRingsOf = (st) => Math.max(...ringsBySide(st));

/** Lato di un punto del bordo degli spalti (come SEAT_SIDES): sui lati lunghi le tribune, il resto alle curve. */
const sideOfPoint = (p) => (onLongSide(p) ? (p.z > 0 ? 0 : 2) : (p.x > 0 ? 1 : 3));

/* ------------------------------------------------------------- geometria */
const PITCH = { l: 105, w: 68 };
/** Misure del campo (m): lunghezza lungo x, larghezza lungo z, centro nell'origine. */
export const PITCH_SIZE = PITCH;
const TRACK = { straight: 84.39, r: 36.5, lanes: 8, lane: 1.22 }; // pista regolamentare da 400 m
const ROWS = { 1: [30], 2: [24, 20], 3: [22, 17, 14] };            // file di seggiolini per anello
const RISERS = [0.4, 0.5, 0.56];                                    // alzata dei gradoni: più ripidi in alto
const TREAD = 0.85;       // profondità di un gradone
const WALL = 0.4;         // spessore dei muri
const SLIDING_FACADE_OUT = 5.4; // copertura di Wembley: quanto la facciata sta fuori dagli spalti (m)
// facciata a vetrate e colonnato: altezza del colonnato, sporgenza delle solette, passo dei pilastri e delle torri delle scale
const CURTAIN_BASE = 7, CURTAIN_SLAB = 1.6, CURTAIN_COL = 9, CURTAIN_CORE = 46, CURTAIN_CORE_R = 3.6;
const SEAT_W = 0.5;       // larghezza di un posto
const AISLE_EVERY = 14;   // una scaletta ogni ~14 m di fronte del primo anello
const AISLE_HALF = 0.55;
const SOFT_R = 3, SOFT_N = 4; // angoli smussati: raggio vicino al campo ed esponente della superellisse verso fuori
// curve staccate: apertura intorno agli angoli (centesimi di radiante, in coordinate normalizzate; 18 di partenza)
export const CORNER_GAP_MIN = 6, CORNER_GAP_MAX = 40;
export const STAND_GAP_MAX = 20;            // metri in più al massimo tra il campo e gli spalti
export const RAKE_MIN = 50, RAKE_MAX = 130; // pendenza degli spalti in percentuale (100 = normale)
/** Differenza tra gli anelli (0-100): più alta, il primo anello più lungo e quasi piatto e l'ultimo ripidissimo (Wembley). */
export const TIER_SPREAD_MAX = 100;
const M_PARAPET = 0, M_STEPS = 1, M_STRUCT = 2, M_BOX = 3;

const seatKey = (st) => [ringsBySide(st).join(','), st.track ? 1 : 0, st.shape, st.corners, st.horseshoe ? 1 : 0, st.vomitories ? 1 : 0,
  st.standGap || 0, st.endGap || 0, rakesBySide(st).join(','), st.tierSpread || 0, st.corners === 'open' ? st.cornerGap || 18 : '',
  st.roof === 'wave' ? ['wave', st.facade, st.roofReach].join(',') : st.roof === 'sliding' ? 'sliding' : ''].join('|');
const geomKey = (st) => [seatKey(st), st.roof, st.roofCover, st.roofCover === 'pick' ? st.roofSectors.map(Number).join('') : '', st.roofReach, st.lights, st.facade, WALL_TEX_FACADES.includes(st.facade) ? st.wallTexture : '', st.adBoards,
  st.entrance, st.entrance !== 'none' || st.roof === 'wave' ? [st.entranceSides.map(Number).join(''), st.entranceWidth, st.entranceHeight, st.entranceLogo].join(',') : '', st.ramps ? 1 : 0, st.shellPattern, st.roof === 'dome' && !st.domeTeeth ? 'noteeth' : '', st.arch, st.screen,
  st.roofSides.join(','), st.roofTexture, st.roofWave ? [st.roofWave, st.roofWaves, st.roofWaveShift].join(',') : '', st.boxes ? 1 : 0, (st.logoPlaces || []).join(',')].join('|');

/** Punto del bordo su un lato lungo (tribune), non sulle curve: gli angoli smussati vanno con le tribune (come quelli squadrati). */
const onLongSide = (p) => !!p.corner || Math.abs(p.mz) > 0.995;

/**
 * Bordo interno degli spalti: rettangolo con angoli arrotondati (r = 0 squadrato, r = b curve a semicerchio),
 * percorso in senso antiorario. Ogni punto ha il vettore (mx, mz) per allontanarsi dal campo:
 * p + m * d è il punto a distanza d (sugli angoli vivi m è lungo la diagonale, così i lati restano dritti).
 * soft > 0 (angoli smussati): sugli archi m segue una superellisse di esponente soft, così l'angolo resta quasi vivo
 * vicino al campo e si arrotonda poco a poco verso fuori (muro e tetto); i punti dell'arco hanno corner = true.
 */
function buildPath(a, b, r, soft = 0) {
  const pts = [];
  const push = (x, z, mx, mz, corner = false) => {
    const p = pts[pts.length - 1];
    if (p && Math.abs(p.x - x) < 1e-6 && Math.abs(p.z - z) < 1e-6) return;
    pts.push(corner ? { x, z, mx, mz, corner } : { x, z, mx, mz });
  };
  const CORNER = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  const ARC = 32, STEP = 2.5;
  for (let q = 0; q < 4; q++) {
    const [sx, sz] = CORNER[q];
    const cx = sx * (a - r), cz = sz * (b - r);
    if (r > 0) {
      for (let k = 0; k <= ARC; k++) {
        const th = (q + k / ARC) * Math.PI / 2, c = Math.cos(th), s = Math.sin(th);
        const f = soft ? (Math.abs(c) ** soft + Math.abs(s) ** soft) ** (-1 / soft) : 1;
        push(cx + c * r, cz + s * r, c * f, s * f, soft > 0 && k > 0 && k < ARC);
      }
    } else push(cx, cz, sx, sz);
    // lato dritto fino all'angolo successivo
    const [tx, tz] = CORNER[(q + 1) % 4];
    const th = (q + 1) * Math.PI / 2;
    const nx = Math.round(Math.cos(th)), nz = Math.round(Math.sin(th));
    const x0 = cx + nx * r, z0 = cz + nz * r;
    const x1 = tx * (a - r) + nx * r, z1 = tz * (b - r) + nz * r;
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / STEP);
    for (let k = 1; k < n; k++) push(x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n, nx, nz);
  }
  const f = pts[0], l = pts[pts.length - 1];
  if (Math.abs(f.x - l.x) < 1e-6 && Math.abs(f.z - l.z) < 1e-6) pts.pop();
  return pts;
}

/** Tratti di spalti: uno solo chiuso (curve attaccate) o quattro aperti, tagliati vicino agli angoli (staccate). */
function buildRuns(path, a, b, corners, gap = 0.18) {
  if (corners !== 'open') return [{ pts: path, closed: true }];
  const keep = path.map(p => Math.abs(Math.atan2(Math.abs(p.z) / b, Math.abs(p.x) / a) - Math.PI / 4) > gap);
  const start = keep.findIndex(k => !k);
  const runs = [];
  let cur = null;
  for (let k = 1; k <= path.length; k++) {
    const i = (start + k) % path.length;
    if (keep[i]) (cur ||= []).push(path[i]);
    else if (cur) { runs.push({ pts: cur, closed: false }); cur = null; }
  }
  if (cur) runs.push({ pts: cur, closed: false });
  return runs.filter(r => r.pts.length > 1);
}

/** Forma dello stadio: bordo degli spalti, tratti e anelli (posizione, altezza, file). */
function shapeOf(st) {
  let a, b;
  if (st.track) {
    const outer = TRACK.r + TRACK.lanes * TRACK.lane;
    a = TRACK.straight / 2 + outer + 3; b = outer + 3;
  } else {
    a = PITCH.l / 2 + 9; b = PITCH.w / 2 + 7;
  }
  // spalti più lontani dal campo (tribune sui lati lunghi, curve in fondo)
  a += st.endGap || 0; b += st.standGap || 0;
  if (b > a) a = b; // la pianta resta più lunga che larga
  const r = st.shape === 'oval' ? b : st.shape === 'rounded' ? b * 0.42 : st.shape === 'soft' ? SOFT_R : 0;
  // senza pista le curve arrotondate (soprattutto a semicerchio) non devono tagliare gli angoli del campo: le curve si
  // allontanano finché l'angolo (con la bandierina e il bordo intorno) resta almeno a 1,5 m dal primo gradone
  if (!st.track && r > 0) {
    // tutto il prato intorno al campo (PITCH_PAD oltre le linee) più 1 m
    const cx = PITCH.l / 2 + PITCH_PAD, cz = PITCH.w / 2 + PITCH_PAD;
    const fits = () => Math.hypot(Math.max(0, cx - (a - r)), Math.max(0, cz - (b - r))) <= r - 1;
    for (let k = 0; k < 200 && !fits(); k++) a += 0.5;
  }
  // anelli delle tribune (lati lunghi) e delle curve: gli anelli in comune sono larghi uguali, quelli in più salgono
  // sopra; la pendenza (gradoni più bassi = spalti schiacciati, più larghi che alti) può cambiare da un settore all'altro
  const counts = ringsBySide(st), maxRings = Math.max(...counts), rakes = rakesBySide(st);
  // differenza tra gli anelli: dal primo (più file e gradoni bassi, quasi piatto) all'ultimo (gradoni altissimi, quasi
  // in verticale)
  const spread = (st.tierSpread || 0) / TIER_SPREAD_MAX, nR = ROWS[maxRings].length;
  const makeTiers = (rake) => {
    const out = [];
    let D = 0, H = 1.2;
    ROWS[maxRings].forEach((rows0, i) => {
      const u = nR > 1 ? i / (nR - 1) : 0.5, steep = 1 + spread * (-0.5 + 1.4 * u), rows = Math.round(rows0 * (1 + spread * 0.4 * (1 - u)));
      const R = RISERS[i] * rake / 100 * steep, depth = rows * TREAD;
      const t = { i, rows, R, Rx: R * 1.35, D, H, back: D + depth, top: H + (rows - 1) * R }; // Rx: file in più (sotto la copertura ondulata)
      t.soffit = (d) => t.H - 1.6 + (d - t.D) / TREAD * t.R; // sotto dell'anello (parallelo ai gradoni)
      // struttura a vista: anche il primo anello è sollevato da terra verso fuori (si vede il sotto)
      t.under = i === 0 ? (d) => Math.max(0, (d - t.D - 6) * t.R / TREAD) : t.soffit;
      out.push(t);
      D += depth * 0.55;           // l'anello sopra sporge sopra quello sotto
      H = t.top + R + 4.5;
    });
    return out;
  };
  const tierSets = new Map(), tiersFor = (rake) => { if (!tierSets.has(rake)) tierSets.set(rake, makeTiers(rake)); return tierSets.get(rake); };
  const tiers = tiersFor(Math.max(...rakes)); // quelli del settore più ripido (tetti e facciate stanno sopra a tutti)
  const last = tiers[tiers.length - 1];
  const path = buildPath(a, b, r, st.shape === 'soft' ? SOFT_N : 0);
  let runs = buildRuns(path, a, b, st.corners, (st.cornerGap || 18) / 100);
  // chiave di un settore: anelli e pendenza (più alto = più anelli, poi più ripido)
  const keyOf = (side) => counts[side] * 1000 + rakes[side];
  if (new Set([0, 1, 2, 3].map(keyOf)).size > 1) {
    // tratti separati dove cambiano anelli o pendenza (tribune, curve o un solo settore): quello più alto arriva fino al
    // primo punto del settore vicino (niente buchi)
    const split = [];
    for (const run of runs) {
      const P = run.pts, n = P.length, key = P.map(p => keyOf(sideOfPoint(p)));
      const at = (i) => (run.closed ? key[(i + n) % n] : i >= 0 && i < n ? key[i] : 0);
      for (const k of new Set(key)) {
        const mine = new Set(P.filter((p, i) => key[i] === k || key[i] < k && (at(i - 1) === k || at(i + 1) === k)));
        for (const sub of subRuns(run, p => mine.has(p))) split.push({ ...sub, tiers: tiersFor(k % 1000).slice(0, Math.floor(k / 1000)) });
      }
    }
    runs = split;
  } else runs.forEach(run => { run.tiers = tiersFor(rakes[0]).slice(0, counts[0]); });
  if (st.horseshoe) {
    // ferro di cavallo: niente spalti sulla curva verso -x
    // fino all'inizio della curva (lì parte la coda del drago); con gli angoli vivi resta l'angolo, via il lato in fondo
    const keep = (p) => p.x > -(a - r) - 1e-6 && !(p.mx < 0 && Math.abs(p.mz) < 1e-6);
    runs = runs.flatMap(run => subRuns(run, keep).map(sub => ({ ...sub, tiers: run.tiers })));
  }
  // sotto la copertura di Wembley la facciata sta fuori, fin quasi al bordo del tetto (tra gli spalti e la facciata
  // l'atrio, coperto dal tetto): i muri esterni di ogni tratto (runOuter) e tutto quello che ci sta attaccato si spostano
  const out = st.roof === 'sliding' ? SLIDING_FACADE_OUT : 0;
  for (const T of new Set([tiers, ...runs.map(r => r.tiers)])) T.facadeOut = out;
  const shape = { a, b, r, tiers, path, runs, outer: Math.max(...tiers.map(t => t.back)) + WALL + out, height: last.top + 2.2 };
  if (st.roof === 'wave') roofRows(shape, st);
  return shape;
}

/**
 * Sotto la copertura ondulata (Vélodrome) l'ultimo anello sale fino alla copertura: file in più (più ripide, Rx) dove
 * il tetto è alto, cioè sulle curve, e quasi niente dove è basso (sui lati); restano dentro la fascia e sotto la
 * copertura; sotto il tetto il soffitto scende e si appoggia sul muretto dietro l'ultima fila (standLine). Le
 * file in più cambiano poco a poco lungo il giro (anche a metà di una fila), così la cima degli spalti è una linea
 * morbida. run.ext[i] = file in più nel punto i del tratto (con la virgola), run.E = il massimo arrotondato in su.
 */
const EXT_MAX = 30, EXT_CLEAR = 2.4;
const extTop = (T, e) => T.top + e * T.Rx;            // quota dell'ultima fila (anche a metà)
const extWall = (T, e) => extTop(T, e) + 1.1;          // cima del muretto dietro l'ultima fila (ci poggia la copertura)
function roofRows(shape, st) {
  const V = waveOf(shape, st);
  for (const run of shape.runs) {
    const T = run.tiers[run.tiers.length - 1], P = run.pts, n = P.length;
    const under = (p, e) => { const d = T.back + e * TREAD + WALL; return V.roofAt(p.x + p.mx * d, p.z + p.mz * d, d) - 0.45; };
    const raw = P.map(p => {
      const l = Math.hypot(p.mx, p.mz) || 1, lim = V.beyond(p.x, p.z, p.mx / l, p.mz / l) - 2.4;
      const fits = (e) => extWall(T, e) + EXT_CLEAR <= under(p, e);
      let hi = Math.min(EXT_MAX, Math.max(0, (lim / l - WALL - T.back) / TREAD));
      if (fits(hi)) return hi;
      if (!fits(0)) return 0;
      let lo = 0;
      for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m; }
      return lo;
    });
    // morbida lungo il giro: prima il minimo dei vicini (non esce mai dai limiti), poi la media
    const at = (i) => raw[run.closed ? (i + n) % n : Math.min(n - 1, Math.max(0, i))], W = 3;
    const low = P.map((_, i) => { let m = Infinity; for (let k = -W; k <= W; k++) m = Math.min(m, at(i + k)); return m; });
    const lat = (i) => low[run.closed ? (i + n) % n : Math.min(n - 1, Math.max(0, i))];
    run.ext = P.map((_, i) => { let s = 0; for (let k = -W; k <= W; k++) s += lat(i + k); const e = s / (2 * W + 1); return e < 0.25 ? 0 : e; });
    run.E = Math.ceil(Math.max(0, ...run.ext));
  }
}

/** Quota delle file in più dell'ultimo anello (roofRows) sotto il punto (x, z); 0 se lì non ci sono. */
function extTopAt(shape, x, z) {
  let best = null, bp = Infinity;
  for (const run of shape.runs) {
    if (!run.E) continue;
    run.pts.forEach((p, i) => {
      const l = Math.hypot(p.mx, p.mz) || 1, ux = p.mx / l, uz = p.mz / l, t = (x - p.x) * ux + (z - p.z) * uz, perp = Math.abs((x - p.x) * uz - (z - p.z) * ux);
      if (t > 0 && perp < bp) { bp = perp; best = [run, i, t / l]; }
    });
  }
  if (!best) return 0;
  const [run, i, d] = best, e = run.ext[i], T = run.tiers[run.tiers.length - 1];
  if (!e || d < T.back - 0.5 || d > T.back + e * TREAD + WALL + 0.5) return 0;
  return extWall(T, Math.min(e, Math.max(0, (d - T.back) / TREAD + 1)));
}

/**
 * Profilo di un anello (d = distanza dal bordo, h = altezza): parapetto, gradoni, muro dietro, sotto. e = file in più
 * (sotto la copertura ondulata, più ripide; anche a metà: l'ultima fila è più corta), E = file in più del punto che ne
 * ha di più: le mancanti restano schiacciate sull'ultima fila, così tutti i profili del tratto hanno gli stessi punti.
 */
function tierProfile(t, next, exposed, boxes, e = 0, E = Math.ceil(e)) {
  const pts = [], whole = Math.floor(e + 1e-6), part = e - whole > 0.02 ? e - whole : 0;
  const rows = t.rows + whole + (part ? 1 : 0), back = t.D + (t.rows + whole + part) * TREAD, wave = E > 0;
  const rowH = (k) => (k < t.rows ? t.H + k * t.R : t.top + (k - t.rows + 1) * t.Rx), top = rowH(rows - 1);
  const tread = (k) => t.D + (k + 1) * TREAD - (part && k === rows - 1 ? (1 - part) * TREAD : 0);
  const add = (d, h, m) => pts.push({ d, h, m }); // m = materiale del lato che parte da questo punto
  const pad = (n) => { const q = pts[pts.length - 1]; for (let k = 0; k < n; k++) pts.push({ ...q }); };
  add(t.D, t.i === 0 ? 0 : t.H - 1.6, M_PARAPET);
  add(t.D, t.H + 1, M_PARAPET);
  add(t.D + 0.25, t.H + 1, M_PARAPET);
  add(t.D + 0.25, t.H, M_STEPS);
  for (let k = 0; k < rows; k++) {
    const last = k === rows - 1;
    // sopra l'ultima fila, fino all'anello di sopra: muro o fascia dei palchi vetrati
    add(tread(k), rowH(k), last ? (boxes && next && !exposed ? M_BOX : M_STRUCT) : M_STEPS);
    if (!last) add(t.D + (k + 1) * TREAD, rowH(k + 1), M_STEPS);
  }
  pad(2 * (t.rows + E) - 1 - (2 * rows - 1));
  // muro dietro: sale fino sotto l'anello di sopra (niente buchi tra un anello e l'altro) o fa da bordo in cima
  // (sotto la copertura ondulata un muretto che segue le file, sopra sale la fascia fino al tetto); con la struttura a
  // vista tra un anello e l'altro resta aperto (si vede il sotto a gradoni dell'anello sopra)
  const wallTop = next && !exposed ? next.soffit(back + WALL) : wave ? extWall(t, e) : top + (next ? 1.2 : 2.2);
  add(back, wallTop, M_STRUCT);
  add(back + WALL, wallTop, M_STRUCT);
  if (!exposed) {
    add(back + WALL, t.i > 0 ? t.soffit(back + WALL) : 0, M_STRUCT);
    return pts;
  }
  // struttura a vista: il sotto degli spalti segue i gradoni, così da fuori si vedono le "scale" inclinate
  const under = (R, b) => {
    const u = [], y = (k) => t.under(Math.min(b, t.D + (k + 1) * TREAD));
    u.push([b + WALL, y(R - 1)]);
    for (let k = R - 1; k >= 0; k--) {
      const dk = t.D + k * TREAD, yn = k > 0 ? y(k - 1) : null;
      u.push([dk, y(k)]);
      if (t.i === 0 && (yn === null || yn <= 0.3)) { u.push([dk, 0]); break; } // il primo anello poggia a terra
      if (yn !== null) u.push([dk, yn]);
    }
    return u;
  };
  const mine = under(rows, back), full = under(t.rows + E, t.D + (t.rows + E) * TREAD);
  add(...mine[0], M_STRUCT);
  pad(full.length - mine.length);
  for (const q of mine.slice(1)) add(...q, M_STRUCT);
  return pts;
}

/** Muro che regge da terra un anello superiore (dietro all'anello di sotto). */
function supportProfile(t) {
  return [
    { d: t.back, h: 0, m: M_STRUCT }, { d: t.back + WALL, h: 0, m: M_STRUCT },
    { d: t.back + WALL, h: t.soffit(t.back + WALL), m: M_STRUCT }, { d: t.back, h: t.soffit(t.back), m: M_STRUCT }
  ];
}

/** Fa scorrere il profilo lungo il tratto: un nastro di quadrilateri per ogni lato del profilo, tappi alle estremità. */
function extrude(THREE, run, profile, pos, idx) {
  const P = run.pts, n = P.length, segs = run.closed ? n : n - 1;
  const E = profile.length;
  for (let e = 0; e < E; e++) {
    const p0 = profile[e], p1 = profile[(e + 1) % E];
    if (p0.d === p1.d && p0.h === p1.h) continue;
    const base = pos.length / 3;
    for (const p of P) pos.push(p.x + p.mx * p0.d, p0.h, p.z + p.mz * p0.d, p.x + p.mx * p1.d, p1.h, p.z + p.mz * p1.d);
    const list = idx[p0.m];
    for (let i = 0; i < segs; i++) {
      const a0 = base + i * 2, b0 = base + ((i + 1) % n) * 2;
      list.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1);
    }
  }
  if (run.closed) return;
  const tris = THREE.ShapeUtils.triangulateShape(profile.map(q => new THREE.Vector2(q.d, q.h)), []);
  for (const p of [P[0], P[n - 1]]) {
    const base = pos.length / 3;
    for (const q of profile) pos.push(p.x + p.mx * q.d, q.h, p.z + p.mz * q.d);
    for (const [i, j, k] of tris) idx[M_STRUCT].push(base + i, base + j, base + k);
  }
}

/**
 * Come extrude, ma con un profilo per punto del tratto (stessi punti, posizioni diverse: le file in più dell'ultimo
 * anello); i materiali vengono dal profilo ref (quello con tutte le file).
 */
function extrudeVar(THREE, run, profiles, ref, pos, idx) {
  const P = run.pts, n = P.length, segs = run.closed ? n : n - 1, E = ref.length;
  for (let e = 0; e < E; e++) {
    const base = pos.length / 3;
    P.forEach((p, i) => { const a = profiles[i][e], b = profiles[i][(e + 1) % E]; pos.push(p.x + p.mx * a.d, a.h, p.z + p.mz * a.d, p.x + p.mx * b.d, b.h, p.z + p.mz * b.d); });
    const list = idx[ref[e].m];
    for (let i = 0; i < segs; i++) { const a0 = base + i * 2, b0 = base + ((i + 1) % n) * 2; list.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1); }
  }
  if (run.closed) return;
  for (const i of [0, n - 1]) {
    const p = P[i], prof = profiles[i].filter((q, k, arr) => !k || q.d !== arr[k - 1].d || q.h !== arr[k - 1].h);
    const tris = THREE.ShapeUtils.triangulateShape(prof.map(q => new THREE.Vector2(q.d, q.h)), []);
    const base = pos.length / 3;
    for (const q of prof) pos.push(p.x + p.mx * q.d, q.h, p.z + p.mz * q.d);
    for (const [a, b, c] of tris) idx[M_STRUCT].push(base + a, base + b, base + c);
  }
}

/** exposed = struttura a vista: niente muri pieni sotto gli anelli (li reggono travi e pilastri). */
function standsGeometry(THREE, shape, exposed, boxes) {
  const pos = [], idx = [[], [], [], []];
  for (const run of shape.runs) {
    run.tiers.forEach((t, i) => {
      if (run.E && i === run.tiers.length - 1) {
        // ultimo anello con le file in più sotto la copertura ondulata
        const profiles = run.ext.map(e => tierProfile(t, undefined, exposed, boxes, e, run.E));
        extrudeVar(THREE, run, profiles, tierProfile(t, undefined, exposed, boxes, run.E, run.E), pos, idx);
      } else extrude(THREE, run, tierProfile(t, run.tiers[i + 1], exposed, boxes), pos, idx);
      if (i > 0 && !exposed) extrude(THREE, run, supportProfile(t), pos, idx);
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const all = [];
  idx.forEach((list, m) => { g.addGroup(all.length, list.length, m); for (const v of list) all.push(v); });
  g.setIndex(all);
  g.computeVertexNormals();
  return g;
}

/**
 * Seggiolini: una matrice per posto (lungo ogni fila, rivolto verso il campo), la fila nell'anello e info = settore | anello << 1 | lato << 3
 * (settore 0 = tribune sui lati lunghi, 1 = curve; lato 0 = tribuna verso z+, 1 = curva destra, 2 = distinti, 3 = curva sinistra).
 * Le scalette sono allineate da una fila all'altra.
 */
/**
 * Vomitori (ingressi sugli spalti): a metà degli anelli con almeno 12 file, al centro di una campata ogni due tra le
 * scalette; occupano VOM_ROWS file e 2·VOM_HALF metri. Restituisce [u lungo il tratto] e le file [r0, r1).
 */
const VOM_HALF = 1.9, VOM_ROWS = 5;
function vomitoryUs(run, total, count) {
  const out = [];
  for (let k = 0; k < count; k++) if (k % 2 === (count > 2 ? 1 : 0)) out.push((k + 0.5) * total / count);
  return out;
}
const vomRows = (t) => (t.rows >= 12 ? [Math.round(t.rows * 0.42), Math.round(t.rows * 0.42) + VOM_ROWS] : null);

const seatCache = new Map();
function seatsOf(st) {
  const key = seatKey(st);
  if (seatCache.has(key)) return seatCache.get(key);
  const shape = shapeOf(st);
  const mats = [], info = [], rows = [];
  for (const run of shape.runs) {
    const P = run.pts, n = P.length, segs = run.closed ? n : n - 1;
    const Li = [], U = [0];
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % n;
      Li.push(Math.hypot(P[j].x - P[i].x, P[j].z - P[i].z));
      U.push(U[i] + Li[i]);
    }
    const total = U[segs];
    const count = Math.max(1, Math.round(total / AISLE_EVERY));
    // tratti aperti: scalette anche alle due estremità
    const aisles = Array.from({ length: run.closed ? count : count + 1 }, (_, k) => k * total / count);
    const voms = st.vomitories ? vomitoryUs(run, total, count) : [];
    for (const t of run.tiers) {
      const vr = voms.length ? vomRows(t) : null, extra = run.E && t === run.tiers[run.tiers.length - 1] ? run.E : 0;
      for (let row = 0; row < t.rows + extra; row++) {
        const inVom = vr && row >= vr[0] && row < vr[1], up = row - t.rows + 1; // up > 0: fila in più
        const d = t.D + row * TREAD + 0.55, h = up > 0 ? t.top + up * t.Rx : t.H + row * t.R;
        let carry = 0.25;
        for (let i = 0; i < segs; i++) {
          const j = (i + 1) % n;
          // fila in più: solo dove c'è tutta (le file finiscono a metà del tratto, seguendo la cima)
          let sLo = 0, sHi = Infinity;
          if (up > 0) {
            const ei = run.ext[i], ej = run.ext[j];
            if (ei < up && ej < up) { carry = 0.25; continue; }
            if (ei < up) sLo = (up - ei) / (ej - ei); else if (ej < up) sHi = (ei - up) / (ei - ej);
          }
          const x0 = P[i].x + P[i].mx * d, z0 = P[i].z + P[i].mz * d;
          const x1 = P[j].x + P[j].mx * d, z1 = P[j].z + P[j].mz * d;
          const l = Math.hypot(x1 - x0, z1 - z0);
          if (l < 1e-6) continue;
          const tx = (x1 - x0) / l, tz = (z1 - z0) / l, scale = l / Li[i];
          let s = carry;
          for (; s < l; s += SEAT_W) {
            if (s < sLo * l || s > sHi * l) continue;
            const u = U[i] + (s / l) * Li[i];
            if (aisles.some(au => Math.abs(u - au) * scale < AISLE_HALF)) continue;
            if (inVom && voms.some(vu => Math.abs(u - vu) * scale < VOM_HALF)) continue;
            const x = x0 + tx * s, z = z0 + tz * s;
            // assi: x lungo la fila, y in alto, z verso il campo
            mats.push(tx, 0, tz, 0, 0, 1, 0, 0, -tz, 0, tx, 0, x, h, z, 1);
            const sector = Math.abs(z) / (shape.b + d) > Math.abs(x) / (shape.a + d) ? 0 : 1;
            const side = sector === 0 ? (z > 0 ? 0 : 2) : (x > 0 ? 1 : 3);
            info.push(sector | (t.i << 1) | (side << 3));
            rows.push(row);
          }
          carry = s - l;
        }
      }
    }
  }
  const val = { count: info.length, matrices: new Float32Array(mats), info: Uint8Array.from(info), rows: Uint8Array.from(rows), tierRows: shape.tiers.map(t => t.rows) };
  if (seatCache.size >= 4) seatCache.delete(seatCache.keys().next().value);
  seatCache.set(key, val);
  return val;
}

/**
 * Scritta fatta con i seggiolini: per ogni posto 1 se fa parte delle lettere. Le lettere stanno nel lato e nell'anello
 * scelti (0 = tutti), centrate, alte quasi quanto le file e larghe al massimo il 78% del settore; si leggono dal campo.
 */
function standTextMask(seats, T) {
  const text = T.text.trim();
  if (!text) return null;
  const side = TEXT_SIDES.find(t => t.id === T.side).side;
  const ring = Math.min(T.ring, seats.tierRows.length); // 0 = tutti gli anelli
  const before = [0];
  seats.tierRows.forEach((r, i) => before.push(before[i] + r));
  const total = ring ? seats.tierRows[ring - 1] : before[before.length - 1];
  const M = seats.matrices, info = seats.info, sel = [];
  // coordinata lungo il lato, da sinistra a destra per chi guarda dal campo
  const along = (i) => { const x = M[i * 16 + 12], z = M[i * 16 + 14]; return side === 0 ? -x : side === 2 ? x : side === 1 ? z : -z; };
  let amin = Infinity, amax = -Infinity;
  for (let i = 0; i < seats.count; i++) {
    const tier = (info[i] >> 1) & 3;
    if (info[i] >> 3 !== side || (ring && tier !== ring - 1)) continue;
    const a = along(i);
    sel.push(i);
    if (a < amin) amin = a;
    if (a > amax) amax = a;
  }
  if (!sel.length || amax - amin < 4) return null;
  // disegno in pixel quadrati di 25 cm: un posto è largo 2 pixel, una fila (gradone in diagonale) circa 4
  const PX = 0.25, rowM = Math.hypot(TREAD, 0.5);
  const cw = Math.ceil((amax - amin) / PX), ch = Math.ceil(total * rowM / PX);
  const c = document.createElement('canvas');
  c.width = cw; c.height = ch;
  const ctx = c.getContext('2d');
  const ft = fontOf(T.font), font = (px) => fontCss(ft, px);
  ctx.font = font(100);
  const m = ctx.measureText(text), asc = m.actualBoundingBoxAscent || 72, desc = m.actualBoundingBoxDescent || 0;
  // larghezza vera delle lettere (i corsivi escono un po' dal riquadro del testo)
  const wide = Math.max(m.width, (m.actualBoundingBoxLeft || 0) + (m.actualBoundingBoxRight || 0)) || 1;
  let px = 100 * ch * 0.8 / (asc + desc);
  // larga al massimo size% del settore, centrata dove dice pos (senza uscire dal settore)
  px = Math.min(px, 100 * cw * (T.size / 100) / wide);
  ctx.font = font(px);
  const half = Math.min(cw / 2, wide * px / 200), cx = half + (cw - 2 * half) * T.pos / 100;
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, cx, ch / 2 + (asc - desc) * px / 200);
  const data = ctx.getImageData(0, 0, cw, ch).data, mask = new Uint8Array(seats.count);
  for (const i of sel) {
    const g = ring ? seats.rows[i] : before[(info[i] >> 1) & 3] + seats.rows[i];
    const x = Math.min(cw - 1, Math.floor((along(i) - amin) / PX)), y = Math.min(ch - 1, Math.floor((total - 1 - g + 0.5) / total * ch));
    if (data[(y * cw + x) * 4 + 3] > 110) mask[i] = 1;
  }
  return mask;
}

/** Capienza: numero di seggiolini dello stadio. */
export function stadiumCapacity(st) { return seatsOf(normalizeStadium(st)).count; }

/** Capienza mostrata nell'app: quella scelta dalla squadra, altrimenti quella calcolata dai seggiolini. */
export function shownCapacity(st) { return normalizeStadium(st).capacityCustom || stadiumCapacity(st); }

/** Seggiolino: seduta e schienale, 4 triangoli (con decine di migliaia di posti conta ogni triangolo). */
function seatGeometry(THREE) {
  const w = 0.21;
  const p = [
    -w, 0.42, -0.02, w, 0.42, -0.02, -w, 0.42, 0.36, w, 0.42, 0.36,  // seduta
    -w, 0.42, -0.02, w, 0.42, -0.02, -w, 0.86, -0.13, w, 0.86, -0.13 // schienale
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex([0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6]);
  g.computeVertexNormals();
  return g;
}

/**
 * Tifosi (solo nel live): figurine 2D su una tela, 8 tipi (braccia giù / su, sciarpa, bandiera) per due squadre:
 * riga 0 i colori di casa, riga 1 quelli degli ospiti. Ogni figurina è 64 x 128 px (testa, busto, braccia).
 */
function crowdAtlas(home, away) {
  const W = 64, H = 128, c = document.createElement('canvas');
  c.width = W * 8; c.height = H * 2;
  const ctx = c.getContext('2d'), skins = ['#f1d3b5', '#d9a77f', '#a8714e', '#7a4b2e'], hairs = ['#2b1d14', '#5a3b22', '#b38b56', '#151515'];
  [home, away].forEach((col, row) => {
    for (let k = 0; k < 8; k++) {
      const x0 = k * W, y0 = row * H, up = k % 2 === 1, shirt = k === 6 ? '#ffffff' : col, cx = x0 + W / 2;
      ctx.fillStyle = shirt;
      // busto (spalle arrotondate) e braccia
      ctx.beginPath(); ctx.moveTo(cx - 17, y0 + H); ctx.lineTo(cx - 17, y0 + 66); ctx.quadraticCurveTo(cx - 17, y0 + 54, cx - 6, y0 + 52);
      ctx.lineTo(cx + 6, y0 + 52); ctx.quadraticCurveTo(cx + 17, y0 + 54, cx + 17, y0 + 66); ctx.lineTo(cx + 17, y0 + H); ctx.closePath(); ctx.fill();
      ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.strokeStyle = shirt;
      ctx.beginPath();
      if (up) { ctx.moveTo(cx - 14, y0 + 60); ctx.lineTo(cx - 22, y0 + 18); ctx.moveTo(cx + 14, y0 + 60); ctx.lineTo(cx + 22, y0 + 18); }
      else { ctx.moveTo(cx - 15, y0 + 60); ctx.lineTo(cx - 21, y0 + 100); ctx.moveTo(cx + 15, y0 + 60); ctx.lineTo(cx + 21, y0 + 100); }
      ctx.stroke();
      ctx.fillStyle = skins[k % 4];
      for (const sx of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + sx * (up ? 22 : 21), y0 + (up ? 15 : 103), 4.5, 0, Math.PI * 2); ctx.fill(); }
      // testa e capelli
      ctx.beginPath(); ctx.arc(cx, y0 + 38, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = hairs[(k * 3) % 4]; ctx.beginPath(); ctx.arc(cx, y0 + 34, 11, Math.PI, Math.PI * 2); ctx.fill();
      // sciarpa (bianca con le righe del colore) o bandiera sopra la testa
      if (k === 2 || k === 3) { ctx.fillStyle = '#ffffff'; ctx.fillRect(cx - 12, y0 + 50, 24, 7); ctx.fillStyle = col; ctx.fillRect(cx - 4, y0 + 50, 8, 7); }
      if (k === 5) { ctx.strokeStyle = '#3a3a3a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx + 22, y0 + 18); ctx.lineTo(cx + 22, y0 + 1); ctx.stroke(); ctx.fillStyle = col; ctx.fillRect(cx + 22, y0 + 1, 18, 12); ctx.fillStyle = '#ffffff'; ctx.fillRect(cx + 22, y0 + 6, 18, 3); }
    }
  });
  return c;
}

/** Misure delle bandiere (m): telo, asta e quanto la si sventola. */
const FLAG_DIMS = {
  S: { w: 1.2, h: 0.8, pole: 1.7, r: 0.02, swing: 0.5, speed: 2.4 },
  M: { w: 2.4, h: 1.6, pole: 3.0, r: 0.03, swing: 0.55, speed: 1.7 },
  L: { w: 6.0, h: 4.0, pole: 6.6, r: 0.05, swing: 0.5, speed: 1.0 }
};

/** Coreografia senza immagine: strisce diagonali col colore di casa e bianche. */
function choreoFallback(col) {
  const c = document.createElement('canvas'), W = c.width = 256, H = c.height = 128, ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = col || '#1e5bb8';
  for (let x = -H; x < W; x += 64) { ctx.beginPath(); ctx.moveTo(x, H); ctx.lineTo(x + 32, H); ctx.lineTo(x + 32 + H, 0); ctx.lineTo(x + H, 0); ctx.closePath(); ctx.fill(); }
  return c;
}

/** Tela di una bandiera: disegno con i due colori o l'immagine personale (tela già caricata). */
function flagCanvas(f, img) {
  const c = document.createElement('canvas'), W = c.width = 192, H = c.height = 128, ctx = c.getContext('2d');
  ctx.fillStyle = f.c1; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = f.c2;
  if (f.pattern === 'image' && img) {
    const k = Math.max(W / img.width, H / img.height);
    ctx.drawImage(img, (W - img.width * k) / 2, (H - img.height * k) / 2, img.width * k, img.height * k);
  } else if (f.pattern === 'vstripes') for (let i = 1; i < 6; i += 2) ctx.fillRect(i * W / 6, 0, W / 6, H);
  else if (f.pattern === 'hstripes') for (let i = 1; i < 4; i += 2) ctx.fillRect(0, i * H / 4, W, H / 4);
  else if (f.pattern === 'diagonal') { ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(W, 0); ctx.lineTo(W, H); ctx.closePath(); ctx.fill(); }
  return c;
}

/* ------------------------------------------------------------- texture */
/** Colore schiarito (f > 1) o scurito (f < 1). */
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const m = v => Math.max(0, Math.min(255, Math.round(f >= 1 ? v + (255 - v) * (f - 1) : v * f)));
  return `rgb(${m(n >> 16)}, ${m((n >> 8) & 255)}, ${m(n & 255)})`;
}

const PITCH_PAD = 4;

/** Campo: erba tagliata (strisce, scacchi o uniforme) e linee regolamentari. */
function paintPitch(canvas, st) {
  const W = PITCH.l + PITCH_PAD * 2, H = PITCH.w + PITCH_PAD * 2;
  const s = canvas.width / W;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.setTransform(s, 0, 0, s, W / 2 * s, H / 2 * s);
  // con la pista il margine d'erba intorno al campo si ferma alla prima corsia, con un altro pavimento intorno al campo
  // a 2,5 m dalle linee (fuori resta trasparente)
  if (st.apronStyle !== 'grass') { ctx.beginPath(); ctx.rect(-PITCH.l / 2 - 2.5, -PITCH.w / 2 - 2.5, PITCH.l + 5, PITCH.w + 5); ctx.clip(); }
  else if (st.track) { ctx.beginPath(); ovalPath(ctx, TRACK.r - 0.3); ctx.clip(); }
  const g = st.colors.grass, light = shade(g, 1.1), dark = shade(g, 0.88);
  ctx.fillStyle = g;
  ctx.fillRect(-W / 2, -H / 2, W, H);
  if (st.mowing !== 'plain') {
    const bw = PITCH.l / 18, bh = PITCH.w / 10;
    for (let i = -2; i < 20; i++) {
      for (let j = st.mowing === 'checks' ? -2 : 0; j < (st.mowing === 'checks' ? 12 : 1); j++) {
        ctx.fillStyle = (i + (st.mowing === 'checks' ? j : 0)) % 2 ? light : dark;
        if (st.mowing === 'checks') ctx.fillRect(-PITCH.l / 2 + i * bw, -PITCH.w / 2 + j * bh, bw, bh);
        else ctx.fillRect(-PITCH.l / 2 + i * bw, -H / 2, bw, H);
      }
    }
  }
  const L2 = PITCH.l / 2, W2 = PITCH.w / 2;
  ctx.strokeStyle = 'rgba(255,255,255,.92)';
  ctx.fillStyle = 'rgba(255,255,255,.92)';
  ctx.lineWidth = 0.14;
  const stroke = (fn) => { ctx.beginPath(); fn(); ctx.stroke(); };
  const spot = (x) => { ctx.beginPath(); ctx.arc(x, 0, 0.22, 0, Math.PI * 2); ctx.fill(); };
  ctx.strokeRect(-L2, -W2, PITCH.l, PITCH.w);
  stroke(() => { ctx.moveTo(0, -W2); ctx.lineTo(0, W2); });
  stroke(() => ctx.arc(0, 0, 9.15, 0, Math.PI * 2));
  spot(0);
  const arcA = Math.acos(5.5 / 9.15);
  for (const sx of [-1, 1]) {
    const gx = sx * L2;
    for (const [depth, half] of [[16.5, 20.16], [5.5, 9.16]]) {
      stroke(() => { ctx.moveTo(gx, -half); ctx.lineTo(gx - sx * depth, -half); ctx.lineTo(gx - sx * depth, half); ctx.lineTo(gx, half); });
    }
    spot(gx - sx * 11);
    const mid = sx > 0 ? Math.PI : 0;
    stroke(() => ctx.arc(gx - sx * 11, 0, 9.15, mid - arcA, mid + arcA));
    for (const sz of [-1, 1]) {
      const a0 = Math.atan2(-sz, -sx);
      stroke(() => ctx.arc(gx, sz * W2, 1, a0 - Math.PI / 4, a0 + Math.PI / 4));
    }
  }
  ctx.restore();
}

/** Pista da 400 m: due rettilinei e due curve; r = raggio della linea interna della corsia. */
function ovalPath(ctx, r) {
  const hs = TRACK.straight / 2;
  ctx.moveTo(hs, -r);
  ctx.arc(hs, 0, r, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(-hs, r);
  ctx.arc(-hs, 0, r, Math.PI / 2, Math.PI * 1.5);
  ctx.closePath();
}

/** Punto della linea della pista a distanza r dal centro di una curva, alla posizione t (0..1 lungo il giro). */
function ovalPoint(t, r) {
  const hs = TRACK.straight / 2, L = TRACK.straight * 2 + Math.PI * 2 * r;
  let u = ((t % 1) + 1) % 1 * L;
  // dal punto (hs, -r) verso +x: curva destra, rettilineo in alto, curva sinistra, rettilineo in basso
  const arc = Math.PI * r;
  if (u < arc) { const a = -Math.PI / 2 + u / r; return [hs + Math.cos(a) * r, Math.sin(a) * r]; }
  u -= arc;
  if (u < TRACK.straight) return [hs - u, r];
  u -= TRACK.straight;
  if (u < arc) { const a = Math.PI / 2 + u / r; return [-hs + Math.cos(a) * r, Math.sin(a) * r]; }
  u -= arc;
  return [-hs + u, -r];
}

/** Anello della pista tra i raggi r0 e r1 (n punti lungo il giro), u = metri lungo la corda centrale / tile, v = metri / tile. */
function trackRing(THREE, r0, r1, n, y, tile = 1) {
  const pos = [], uv = [], idx = [], rm = (r0 + r1) / 2, L = TRACK.straight * 2 + Math.PI * 2 * rm;
  for (let i = 0; i <= n; i++) {
    const t = i / n, [x0, z0] = ovalPoint(t, r0), [x1, z1] = ovalPoint(t, r1);
    pos.push(x0, y, z0, x1, y, z1); uv.push(t * L / tile, 0, t * L / tile, (r1 - r0) / tile);
  }
  for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (g.getAttribute('normal').getY(0) < 0) { const ix = g.getIndex().array; for (let k = 0; k < ix.length; k += 3) { const q = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = q; } g.computeVertexNormals(); }
  return g;
}

/** Pavimento piano dentro il contorno pts ([x, z]) a quota y, con le coordinate per la texture in metri / tile. */
function floorGeometry(THREE, pts, y, tile) {
  const v2 = pts.map(([x, z]) => new THREE.Vector2(x, z));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap(([x, z]) => [x, y, z]), 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pts.flatMap(() => [0, 1, 0]), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(pts.flatMap(([x, z]) => [x / tile, -z / tile]), 2));
  // triangoli rivolti verso l'alto: se il primo guarda in basso si girano tutti
  const tris = THREE.ShapeUtils.triangulateShape(v2, []), P = (i) => pts[i];
  const up = tris.length && (() => { const [i, j, k] = tris[0], a = P(i), b = P(j), c = P(k); return (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]) > 0; })();
  g.setIndex(tris.flatMap(([i, j, k]) => (up ? [i, j, k] : [i, k, j])));
  return g;
}

/**
 * Grana dell'erba (grigio, ripetibile senza cuciture): fili corti in tante sfumature.
 * Si moltiplica sopra il colore del campo ripetuta ogni pochi metri: da vicino si vede l'erba, da lontano
 * (mipmap) torna un grigio medio che non cambia il colore scelto. Generata via codice: nessun file da scaricare.
 */
function grassDetailCanvas(size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgb(128,128,128)';
  ctx.fillRect(0, 0, size, size);
  let seed = 7;
  const rnd = () => ((seed = Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
  // chiazze morbide (si notano nella lettura a scala grande)
  for (let i = 0; i < 46; i++) {
    const x = rnd() * size, y = rnd() * size, r = size * (0.06 + rnd() * 0.16), v = rnd() < 0.5 ? 0 : 255;
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      const g = ctx.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      g.addColorStop(0, `rgba(${v},${v},${v},.16)`); g.addColorStop(1, `rgba(${v},${v},${v},0)`);
      ctx.fillStyle = g; ctx.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
    }
  }
  ctx.lineCap = 'round';
  for (let i = 0; i < size * 22; i++) {
    const x = rnd() * size, y = rnd() * size, len = 2 + rnd() * 5, a = -Math.PI / 2 + (rnd() - 0.5) * 1.1;
    const v = Math.round(70 + rnd() * 120);
    ctx.strokeStyle = `rgba(${v},${v},${v},.55)`;
    ctx.lineWidth = 0.6 + rnd() * 0.9;
    // disegno anche le copie oltre i bordi: la texture si ripete senza cuciture
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      ctx.beginPath(); ctx.moveTo(x + dx, y + dy); ctx.lineTo(x + dx + Math.cos(a) * len, y + dy + Math.sin(a) * len); ctx.stroke();
    }
  }
  return c;
}

/**
 * Aggiunge al materiale la grana ripetuta `repeat` volte, letta a due scale: fine (fili, da vicino)
 * e grande (ciuffi e chiazze, da metà distanza). strength = quanto si vede.
 */
function addDetail(THREE, mat, tex, repeat, strength) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.detailMap = { value: tex };
    sh.uniforms.detailRepeat = { value: repeat };
    sh.fragmentShader = 'uniform sampler2D detailMap;\nuniform vec2 detailRepeat;\n' + sh.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
  float detailFine = texture2D(detailMap, vMapUv * detailRepeat).r - 0.5;
  float detailWide = texture2D(detailMap, vMapUv * detailRepeat * 0.21 + 0.37).r - 0.5;
  diffuseColor.rgb *= 1.0 + ${strength.toFixed(2)} * (detailFine + detailWide * 1.4) * 2.0;`
    );
  };
  mat.customProgramCacheKey = () => 'detail' + strength;
}

/* ------------------------------------------------------------- esterno */
const TRUSS_EVERY = 7, SUPPORT_EVERY = 14, LAMP_EVERY = 16, PILASTER_EVERY = 8, PYLON_EVERY = 24, RIB_EVERY = 15;
const ROOF_PANEL = 5;     // m: passo dei pannelli del tetto
const CORNER_R = 5.5;     // torri d'angolo delle travi rosse (raggio)
const RAMP_R = 5.2, RAMP_EVERY = 40;   // torri delle rampe a spirale: raggio, passo lungo il bordo
const RAMP_PITCH = 4.2, RAMP_BAND = 2.9; // rampe: salita a ogni giro e spessore della fascia bianca (la riga scura è la differenza)
const GIRDER_H = 7.5, GIRDER_W = 2.6, GIRDER_L = 14, GIRDER_PANEL = 5; // travi rosse: altezza, mezza larghezza, sbalzo, campata
const TOWER_OVER = 5;   // le torri d'angolo salgono sopra le travi rosse (in cima il piccolo traliccio rosso)
const ESPLANADE_H = 5, ESPLANADE_W = 24;     // spianata rialzata: altezza e larghezza dal muro
const SHELL_CELL_U = 7, SHELL_CELL_V = 4.4;  // involucro: un cuscino a rombo ogni 7 m in orizzontale e 4,4 m lungo il profilo
const PLATFORM_H = 5.9, PLATFORM_OUT = 10; // piattaforma intorno allo stadio (struttura a vista): altezza e sporgenza dal muro
// scalinate (Maradona): campata tra un puntone e l'altro, alzata e pedata dei gradini, recinzione (distanza, metà del cancello)
const STAIR_BAY = 18, STAIR_RISE = 0.3, STAIR_TREAD = 0.5, FENCE_OUT = 7, GATE_HALF = 8;
/**
 * Cubo bianco con i cerchi (Amsterdam ArenA) al centro della curva −x (+x con il ferro di cavallo): da d0 (sotto lo
 * sbalzo) a d1 (fuori), largo W e alto H (sotto l'anello di sopra); base = vetrata d'ingresso; red = altezze del
 * pannello (largo panelW: nome, logo o immagine); banner = dove va il logo "Fuori, sulle curve".
 */
function arenaCubeOf(shape, st) {
  const T = shape.tiers, lo = T.length > 1 ? T[T.length - 2] : T[0], up = T.length > 1 ? T[T.length - 1] : null;
  const d0 = lo.back + WALL - 1.2, d1 = shape.outer + 7, W = 28;
  const H = Math.max(10, Math.min(20, (up ? up.under(d0) : lo.top + 2.2) - 0.6)), base = 4.8;
  return { sgn: st.horseshoe ? 1 : -1, d0, d1, W, H, base, red: [base + 0.4, base + (H - base) * 0.42], banner: [base + (H - base) * 0.48, H - 1], panelW: W * 0.34 };
}

/** Distanza della recinzione gialla (Maradona) dal bordo degli spalti per un tratto: oltre le scalinate. */
const stairFence = (shape, run) => {
  const o = runOuter(run), rt = run.tiers, inner = rt.length > 1 ? rt[rt.length - 2].back + WALL + 0.4 : o;
  return (o - inner > 5.5 ? o : o + 6.4) + FENCE_OUT;
};

/** Fari effettivi: senza tetto quelli "sul tetto" diventano torri. */
const lightsOf = (st) => (st.lights === 'roof' && st.roof === 'none' && !st._anyRoof ? 'towers' : st.lights);

/** Si mescolano le coperture settore per settore? (copertura principale che non avvolge tutto e almeno un settore diverso) */
export const roofMixed = (st) => !WRAP_ROOFS.includes(st.roof) && st.roof !== 'girders' && st.roof !== 'retract' && (st.roofSides || []).some(Boolean);
/**
 * Coperture da costruire: una per tipo. Senza mescolare è lo stadio stesso; mescolando, la prima è quella principale
 * (costruisce anche facciata, fari, rampe, ingressi...) e le altre solo la loro copertura, ognuna sui suoi settori
 * (_mix: settori di quel tipo, _force: settori scelti a mano, coperti anche se "Dove mettere la copertura" li esclude).
 */
function roofParts(st) {
  if (!roofMixed(st)) return [st];
  const eff = [0, 1, 2, 3].map(i => st.roofSides[i] || st.roof), force = st.roofSides.map(Boolean);
  const types = [...new Set(eff)].filter(t => t !== 'none'), main = types.includes(st.roof) ? st.roof : 'none';
  const mk = (t, extra = {}) => ({ ...st, roof: t, _mix: eff.map(e => e === t), _force: force, _anyRoof: types.length > 0, ...extra });
  const head = mk(main), lights = lightsOf(head) === 'roof' ? 'roof' : 'none';
  return [head, ...types.filter(t => t !== main).map(t => mk(t, { _extra: true, facade: '_', ramps: false, entrance: 'none', screen: 'none', lights }))];
}
/** Tipi di copertura presenti (uno per parte). */
const roofTypesOf = (st) => roofParts(st).map(p => p.roof);

/**
 * Ondulazione della copertura: onde sul giro (sale e scende, giù meno che su), che spostano in verticale tutto quello
 * che sta sopra la cima degli spalti (y0, la copertura: ramp = quanti metri ci mette ad arrivare piena). Anche l'anello
 * più alto degli spalti segue l'onda (gradoni più ripidi dove sale, più bassi dove scende), quanto la copertura che ha
 * sopra (k: 1 sotto i tetti, meno sotto gli involucri che salgono da terra, 0 dove è scoperto), così la copertura resta
 * appoggiata sugli spalti: lo spostamento cresce dal davanti (ya) alla cima (yb) dell'anello.
 * at(x, y, z, ramp) → [spostamento, gradiente x, y, z].
 */
function roofWarpOf(shape, st) {
  if (!st.roofWave) return null;
  const A = ROOF_WAVE_MAX * st.roofWave / 100, n = st.roofWaves, ph = st.roofWaveShift / 100 * 2 * Math.PI, y0 = shape.height + 0.3;
  const smooth = (u) => { const c = Math.min(1, Math.max(0, u)); return [c * c * (3 - 2 * c), c > 0 && c < 1 ? 6 * c * (1 - c) : 0]; };
  // spalti per direzione (720 spicchi del giro): quanto seguono l'onda e fra che quote
  const K = 720, bin = (x, z) => ((Math.atan2(z / shape.b, x / shape.a) / (2 * Math.PI)) % 1 + 1) % 1 * K;
  const kt = new Array(K).fill(null), ya = new Array(K).fill(null), yb = new Array(K).fill(null), cover = new Map();
  const ptKey = (p) => `${p.x.toFixed(2)},${p.z.toFixed(2)}`, wideK = smooth((shape.height + 7 - y0) / 10)[0];
  for (const P of roofParts(st)) if (P.roof !== 'none') for (const r of coveredRuns(shape, P)) for (const p of r.pts) cover.set(ptKey(p), WARP_WIDE.includes(P.roof) ? wideK : 1);
  for (const run of shape.runs) {
    const T = run.tiers[run.tiers.length - 1];
    for (const p of run.pts) {
      const i = Math.round(bin(p.x, p.z)) % K;
      kt[i] = Math.max(kt[i] ?? 0, cover.get(ptKey(p)) ?? 0); ya[i] = T.H; yb[i] = T.top + 2.2;
    }
  }
  // buchi riempiti dai vicini (k a zero dove non ci sono spalti), poi k sfumato su ±6°
  const fill = (tab, def) => {
    const known = tab.map((v, i) => (v === null ? -1 : i)).filter(i => i >= 0), out = tab.slice();
    if (!known.length) return out.fill(def);
    for (let i = 0; i < K; i++) {
      if (tab[i] !== null) continue;
      let lo = known[known.length - 1] - K, hi = known[0] + K;
      for (const j of known) { if (j < i) lo = j; else { hi = j; break; } }
      const a = tab[(lo + K) % K], b = tab[hi % K], gap = hi - lo;
      out[i] = def !== null && gap > 24 ? def : a + (b - a) * (i - lo) / (gap || 1);
    }
    return out;
  };
  const kf = fill(kt, 0), yaf = fill(ya, null), ybf = fill(yb, null), W2 = 12;
  const ks = kf.map((_, i) => { let t = 0; for (let j = -W2; j <= W2; j++) t += kf[(i + j + K) % K]; return t / (2 * W2 + 1); });
  const tab = (arr, f) => { const i = Math.floor(f) % K, t = f - Math.floor(f); return arr[i] * (1 - t) + arr[(i + 1) % K] * t; };
  const at = (x, y, z, ramp) => {
    const X = x / shape.a, Z = z / shape.b, q = X * X + Z * Z + 1e-6, th = Math.atan2(Z, X);
    const sn = Math.sin(n * th + ph), c = sn >= 0 ? 1 : 0.45, sv = A * c * sn, ds = A * c * n * Math.cos(n * th + ph);
    const f = ((th / (2 * Math.PI)) % 1 + 1) % 1 * K, k = tab(ks, f), dk = (tab(ks, f + 0.5) - tab(ks, f - 0.5 + K)) * K / (2 * Math.PI);
    const yA = tab(yaf, f), yB = tab(ybf, f), [rS, drS] = smooth((y - yA) / ((yB - yA) || 1)), [rR, drR] = smooth((y - y0) / ramp);
    // la copertura (rR) o gli spalti (k · rS), quale sale di più
    const stands = k * rS >= rR, g = stands ? k * rS : rR, gy = stands ? k * drS / ((yB - yA) || 1) : drR / ramp, gth = stands ? dk * rS : 0;
    const dth = ds * g + sv * gth;
    return [sv * g, dth * (-Z / q) / shape.a, sv * gy, dth * (X / q) / shape.b];
  };
  return { A, y0, at };
}
/** Coperture con la parete che sale da terra (involucri, drago): l'onda arriva piano, su 10 m; le altre su 1,6 m. */
const WARP_WIDE = ['shell', 'wave', 'dome', 'tent', 'petals', 'crown', 'blades', 'dragon'];
/**
 * Applica l'ondulazione a un gruppo (pezzi nelle coordinate del mondo): sposta i vertici e corregge le normali; i pezzi
 * ripetuti (travi, tubi...) si spostano e si inclinano seguendo la pendenza dell'onda nel loro centro.
 */
function warpGroup(root, W, ramp, fixed = []) {
  const done = new WeakSet(), keep = (x, z) => fixed.some(([fx, fz]) => Math.hypot(x - fx, z - fz) < 9);
  root.traverse(o => {
    if (o.isInstancedMesh) {
      const a = o.instanceMatrix.array;
      for (let i = 0; i < o.count; i++) {
        const b = i * 16, [dy, gx, gy, gz] = W.at(a[b + 12], a[b + 13], a[b + 14], ramp);
        if ((!dy && !gx && !gy && !gz) || keep(a[b + 12], a[b + 14])) continue;
        // asse più lungo del pezzo: le sue due estremità si spostano esattamente (travi e cavi lunghi restano attaccati)
        let L = -1, m = 0;
        for (let c = 0; c < 3; c++) { const l = Math.hypot(a[b + c * 4], a[b + c * 4 + 1], a[b + c * 4 + 2]); if (l > L) { L = l; m = c; } }
        const cx = a[b + 12], cy = a[b + 13], cz = a[b + 14], vx = a[b + m * 4] / 2, vy = a[b + m * 4 + 1] / 2, vz = a[b + m * 4 + 2] / 2;
        const d1 = W.at(cx - vx, cy - vy, cz - vz, ramp)[0], d2 = W.at(cx + vx, cy + vy, cz + vz, ramp)[0];
        for (let c = 0; c < 3; c++) if (c !== m) a[b + c * 4 + 1] += gx * a[b + c * 4] + gy * a[b + c * 4 + 1] + gz * a[b + c * 4 + 2];
        a[b + m * 4 + 1] += d2 - d1;
        a[b + 13] += (d1 + d2) / 2;
      }
      o.instanceMatrix.needsUpdate = true;
    } else if (o.isMesh && o.geometry && !done.has(o.geometry)) {
      done.add(o.geometry);
      const P = o.geometry.getAttribute('position'), Nn = o.geometry.getAttribute('normal');
      if (!P) return;
      for (let i = 0; i < P.count; i++) {
        const [dy, gx, gy, gz] = W.at(P.getX(i), P.getY(i), P.getZ(i), ramp);
        if ((!dy && !gx && !gy && !gz) || keep(P.getX(i), P.getZ(i))) continue;
        P.setY(i, P.getY(i) + dy);
        if (Nn) {
          const ny = Nn.getY(i) / (1 + gy), x = Nn.getX(i) - gx * ny, y = Nn.getY(i) - gy * ny, z = Nn.getZ(i) - gz * ny, l = Math.hypot(x, y, z) || 1;
          Nn.setXYZ(i, x / l, y / l, z / l);
        }
      }
      P.needsUpdate = true;
      if (Nn) Nn.needsUpdate = true;
      o.geometry.computeBoundingSphere();
      o.geometry.computeBoundingBox();
    }
  });
}

/**
 * Copertura: dal davanti dell'anello più alto (con le travi rosse quasi dal bordo del campo, come a San Siro)
 * fino oltre il muro esterno, appena inclinata verso fuori.
 */
function roofOf(shape, roof, shift = 0) {
  const top = shape.tiers[shape.tiers.length - 1];
  // shift: metri verso il campo (positivi) o verso fuori (negativi) del bordo davanti
  const clampIn = (d, dOut) => Math.min(dOut - 5, Math.max(-14, d - shift));
  if (roof === 'dragon') {
    // per schermo e scritta sul fronte: il bordo davanti della copertura drago
    const D = dragonOf(shape, { roofReach: 'normal', ...(shift ? { roofReach: ROOF_REACHES.find(r => r.m === shift)?.id || 'normal' } : {}) });
    return { dIn: D.dF, dOut: D.out - 1, h: () => D.hF, depth: () => 1.2 };
  }
  if (isStands(roof)) {
    // tetti piatti per tribuna: dal davanti dell'anello più alto fino appena oltre il muro, salgono un poco verso il campo
    const dOut = shape.outer + 1.2, dIn = clampIn(Math.max(top.D - 3, 2), dOut), hIn = top.top + 6.5;
    return { dIn, dOut, h: (d) => hIn - (d - dIn) * 0.06, depth: () => 1.2 };
  }
  if (roof === 'retract') {
    // Amsterdam: cupola bassa dal bordo fuori (appena oltre la facciata) all'apertura rettangolare sopra il campo, un
    // po' più piccola del campo (con "Quanto copre" fino a 24 m dentro il bordo degli spalti)
    const dOut = shape.outer + 5, dIn = Math.min(dOut - 5, Math.max(-24, -11 - shift)), hOut = top.top + 4, hIn = hOut + RETRACT_RISE;
    const f = (d) => Math.min(1, Math.max(0, (d - dIn) / (dOut - dIn)));
    return { dIn, dOut, hOut, hIn, h: (d) => hOut + (hIn - hOut) * (1 - f(d) ** 1.8), depth: (d) => 1.6 + 3.4 * f(d) };
  }
  if (roof === 'sliding') {
    // Wembley: alto e quasi piano, copre tutti i posti e sporge appena oltre la facciata (che sta fuori, vedi
    // SLIDING_FACADE_OUT): sotto il bordo gira la fascia reticolare bianca
    const dOut = shape.outer + 7 - (shape.tiers.facadeOut || 0), dIn = clampIn(Math.max(top.D - 6, 2), dOut), hIn = top.top + 14.5;
    return { dIn, dOut, h: (d) => hIn - (d - dIn) * 0.05, depth: (d) => 2.2 + 3.8 * (d - dIn) / (dOut - dIn) };
  }
  // travi rosse (San Siro): il tetto sporge molto verso fuori e copre del tutto le torri delle rampe sui lati
  const dOut = shape.outer + (roof === 'girders' ? 12.5 : 4), dIn = clampIn(roof === 'girders' ? 4 : Math.max(top.D - 2, 3), dOut), hIn = top.top + 9;
  return { dIn, dOut, h: (d) => hIn - (d - dIn) * 0.04, depth: (d) => 1.4 + 3.6 * (d - dIn) / (dOut - dIn) };
}

/**
 * Apertura della copertura di Wembley: il tetto c'è solo sulle due tribune, uguale su tutte e due e a mezzaluna; sopra le
 * curve niente. Il bordo dell'apertura è quasi un'ellisse larga quanto lo stadio (X, fino al bordo fuori sopra le curve)
 * con i lati lunghi al bordo davanti delle tribune (Z). edge(x) = metà larghezza dell'apertura a x; toward(x, z) = punto
 * del bordo dell'apertura nella direzione di (x, z) vista dal centro (mai oltre (x, z): lì il tetto non c'è).
 */
const SLIDING_ROUND = 2.4; // esponente del bordo dell'apertura: 2 = ellisse, più alto = più dritto sui lati
function slidingOpening(shape, R) {
  const n = SLIDING_ROUND;
  const X = Math.max(...shape.path.map(p => Math.abs(p.x + p.mx * R.dOut))) + 2, Z = Math.max(...shape.path.map(p => Math.abs(p.z + p.mz * R.dIn)));
  const edge = (x) => Z * Math.max(0, 1 - Math.abs(x / X) ** n) ** (1 / n);
  const toward = (x, z) => { const k = Math.min(1, (Math.abs(x / X) ** n + Math.abs(z / Z) ** n) ** (-1 / n)); return [x * k, z * k]; };
  return { X, Z, edge, toward };
}

/**
 * Tetto apribile (stile Amsterdam ArenA): cupola bassa dal bordo fuori all'apertura quasi rettangolare sopra il campo
 * (X, Z: metà lunghezza e larghezza; toward(x, z) = punto del bordo nella direzione di (x, z) vista dal centro); ai due
 * capi dell'apertura (x = ±xc) le due grandi travi reticolari ad arco che attraversano lo stadio da una tribuna all'altra
 * (correnti sotto yb(z), sopra yt(z)), da un pilone all'altro fuori dalle tribune (z = ±Zt); reggono i due pannelli
 * apribili (aperti: raccolti sopra le tribune, da z = p0 a p1). at(p, t) = punto del tetto sopra il punto p del bordo
 * degli spalti (t = 0 sull'apertura, 1 fuori).
 */
const RETRACT_RISE = 13, RETRACT_ROUND = 8; // quanto sale la cupola (m), esponente dell'apertura (alto = quasi rettangolo)
function retractOf(shape, st) {
  const R = roofOf(roofShapeOf(shape, st, shape.runs), 'retract', reachOf_(st)), n = RETRACT_ROUND;
  const X = Math.max(...shape.path.map(p => Math.abs(p.x + p.mx * R.dIn))), Z = Math.max(...shape.path.map(p => Math.abs(p.z + p.mz * R.dIn)));
  const toward = (x, z) => { const k = Math.min(1, (Math.abs(x / X) ** n + Math.abs(z / Z) ** n) ** (-1 / n)); return [x * k, z * k]; };
  const prof = (t) => R.hOut + (R.hIn - R.hOut) * (1 - t ** 1.8);
  // punto del tetto verso il punto (ox, oz) del bordo fuori; at(p, t): verso il punto p del bordo degli spalti
  const atO = (ox, oz, t) => { const [ix, iz] = toward(ox, oz); return [ix + (ox - ix) * t, prof(t), iz + (oz - iz) * t]; };
  const at = (p, t) => atO(p.x + p.mx * R.dOut, p.z + p.mz * R.dOut, t);
  // fin dove arriva il tetto lungo z alla x data (sul bordo fuori)
  const ring = shape.path.map(p => [p.x + p.mx * R.dOut, p.z + p.mz * R.dOut]);
  const zAt = (x) => {
    let best = 0;
    for (let i = 0; i < ring.length; i++) {
      const [x1, z1] = ring[i], [x2, z2] = ring[(i + 1) % ring.length];
      if ((x1 - x) * (x2 - x) <= 0 && x1 !== x2) best = Math.max(best, Math.abs(z1 + (z2 - z1) * (x - x1) / (x2 - x1)));
    }
    return best;
  };
  const xc = X + 1.4, Zt = zAt(xc) + 6, ybZ = R.hIn + 7, ybT = R.hOut + 7, k = (ybZ - ybT) / (Zt * Zt - Z * Z);
  const yb = (z) => ybZ + k * (Z * Z - z * z), yt = (z) => yb(z) + 5 + 4 * (1 - (z / Zt) ** 2);
  // pannelli apribili: ognuno copre metà dell'apertura (aperti, raccolti sopra la tribuna)
  return { R, X, Z, toward, at, atO, prof, xc, Zt, yb, yt, top: yt(0), p0: Z + 1, p1: Z + 1 + Math.max(8, Math.min(Z * 0.95, zAt(0) - 5 - Z)) };
}

/**
 * Lamiera del tetto apribile (Amsterdam): fogli aggraffati larghi 0,6 m che corrono dal bordo fuori all'apertura
 * (aggraffature in rilievo, il foglio appena incavato tra l'una e l'altra), giunti di testa ogni 12 m, fogli di tinta
 * appena diversa e striature leggere lungo i fogli. Ripetizione 6 x 12 m (u lungo il bordo, v verso l'apertura).
 */
let arenaTexCache = null;
function arenaRoofTexture() {
  if (arenaTexCache) return arenaTexCache;
  const sm = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  const W = 512, H = 512, TU = 6, TV = 12, SEAM = 0.6;
  arenaTexCache = bakeTexture(W, H, TU, TV, 0.035, (x, y) => {
    const mx = x / W * TU, my = (1 - y / H) * TV, k = Math.floor(mx / SEAM), px = mx - k * SEAM, e = Math.min(px, SEAM - px);
    const seam = 1 - sm(0.012, 0.045, e), head = 1 - sm(0.008, 0.035, Math.min(my, TV - my));
    const tone = 0.08 * (cellRnd(k, 0, 71) - 0.5) + 0.04 * (cellRnd(k, Math.floor(my / 3), 73) - 0.5);
    // sporco: colature lungo la pendenza (più forti accanto alle aggraffature), macchie larghe e polvere fine
    const drip = 0.05 * Math.max(0, Math.sin(mx * 29.7 + 3.1 * Math.sin(my * 0.45 + k * 1.7))) ** 3 * (0.6 + 0.4 * sm(0.03, 0.12, e));
    const blot = 0.04 * Math.sin(mx * 1.05 + 0.6) * Math.sin(my * 0.52 + 1.1), dust = 0.025 * (cellRnd(Math.floor(mx * 40), Math.floor(my * 40), 77) - 0.5);
    const pan = 0.06 * (1 - (2 * px / SEAM - 1) ** 2); // il foglio appena incavato
    const v = 200 * (0.96 + tone - drip + blot + dust - pan * 0.4) * (1 - 0.22 * head) * (1 - 0.12 * seam) + 18 * seam;
    return [v + 4, v + 2, v - 1, 0.25 + 0.75 * seam - 0.25 * head - pan];
  });
  return arenaTexCache;
}
/**
 * Pannelli solari del tetto apribile: moduli da 1 x 1,7 m blu scuro a celle (righe sottili tra le celle, riflesso appena
 * diverso da un modulo all'altro) con il telaio d'alluminio chiaro; ripetizione 6 x 3,4 m (sei moduli per due file).
 */
let arenaSolarCache = null;
function arenaSolarTexture() {
  if (arenaSolarCache) return arenaSolarCache;
  const sm = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  arenaSolarCache = bakeTexture(384, 216, 6, 3.4, 0.02, (x, y) => {
    const mx = x / 384 * 6, my = (1 - y / 216) * 3.4, i = Math.floor(mx), j = Math.floor(my / 1.7), px = mx - i, py = my - j * 1.7;
    const frame = 1 - sm(0.025, 0.05, Math.min(px, 1 - px, py, 1.7 - py));
    const cx = (px / (1 / 6)) % 1, cy = (py / (1.7 / 10)) % 1, cell = Math.min(cx, 1 - cx, cy, 1 - cy) < 0.04 ? 1 : 0;
    const sheen = 0.9 + 0.2 * cellRnd(i, j, 83) + 0.12 * (py / 1.7);
    const r = (22 + 10 * cell) * sheen, g = (29 + 11 * cell) * sheen, b = (45 + 13 * cell) * sheen;
    return frame > 0.5 ? [176, 180, 184, 1] : [r, g, b, 0.15 * cell];
  });
  return arenaSolarCache;
}

/** Pannelli apribili (Amsterdam): lastre chiare di policarbonato con le nervature fitte lungo lo scorrimento e i telai. */
let arenaPanelCache = null;
function arenaPanelTexture() {
  if (arenaPanelCache) return arenaPanelCache;
  const sm = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  arenaPanelCache = bakeTexture(256, 256, 3, 6, 0.03, (x, y) => {
    const mx = x / 256 * 3, my = (1 - y / 256) * 6, rib = Math.abs(Math.sin(mx / 0.25 * Math.PI)) ** 6;
    const frame = 1 - sm(0.02, 0.06, Math.min(mx, 3 - mx, my, 6 - my)), tone = 0.04 * (cellRnd(0, Math.floor(my / 6), 79) - 0.5);
    const v = 226 * (0.97 + tone - 0.06 * rib) * (1 - 0.18 * frame) + 18 * frame;
    return [v, v + 2, v + 5, Math.max(rib * 0.6, frame)];
  });
  return arenaPanelCache;
}

/** Pannelli chiari del tetto di Wembley: lastre lisce larghe 6 m e lunghe 12 m con le giunture incassate. */
let wembleyTexCache = null;
function wembleyRoofTexture() {
  if (!wembleyTexCache) {
    const sm = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
    wembleyTexCache = bakeTexture(256, 256, 12, 12, 0.05, (x, y) => {
      const px = x % 128, edge = Math.min(px, 128 - px, y, 256 - y), seam = 1 - sm(1, 3.5, edge);
      const shadeV = 226 + 10 * cellRnd(Math.floor(x / 128), 0, 41) - 6 * (y / 256);
      return [shadeV * (1 - 0.32 * seam), 1 - seam];
    });
  }
  return wembleyTexCache;
}

const LAWN = [4, 14], ARCH_X = 19; // curva aperta: prato con il nome (da, a metri oltre il bordo) e archi a onda
const STANDS_FASCIA = 2.6;                       // tetto per tribuna: altezza della fascia davanti
const STANDS_MAST_R = 0.75, STANDS_MAST_OUT = 3;  // piloni agli angoli: raggio e distanza dal bordo esterno del tetto

/** Lo stesso tratto spostato a distanza d dal bordo (per misurare le lunghezze lungo la facciata). */
const offsetRun = (run, d) => ({ ...run, pts: run.pts.map(p => ({ x: p.x + p.mx * d, z: p.z + p.mz * d, mx: p.mx, mz: p.mz })) });

/** Punto del bordo sull'angolo (sx, sz): quello che guarda più in diagonale. */
function diagonalPoint(shape, sx, sz) {
  return shape.path.filter(q => Math.sign(q.x) === sx && Math.sign(q.z) === sz)
    .reduce((m, q) => (Math.abs(q.mx * q.mz) > Math.abs(m.mx * m.mz) ? q : m));
}

/**
 * Tetto di una tribuna (coperture "una per tribuna"): alla sua altezza e, con Anfield, fino al suo muro (non a quello
 * della tribuna più alta); la Main Stand di Anfield (la più alta, su un lato lungo) sporge di più verso fuori.
 */
function standsRoofOf(shape, st, run) {
  if (st.roof !== 'anfield') return roofOf({ ...shape, tiers: run.tiers }, 'stands', reachOf_(st));
  const most = Math.max(...shape.runs.map(r => r.tiers.length)), main = run.tiers.length === most && run.pts.some(p => onLongSide(p) && Math.abs(p.x) < 3);
  const R = roofOf({ ...shape, tiers: run.tiers, outer: runOuter(run) + (main ? ANF_OVER - 1.2 : 0) }, 'stands', reachOf_(st));
  if (!main) return R;
  // Main Stand: il tetto sale verso fuori e sporge molto oltre il muro (sotto si vede il soffitto con le travi)
  const hIn = R.h(R.dIn);
  return { ...R, main: true, h: (d) => hIn + Math.max(0, d - R.dIn) * ANF_RISE };
}
const ANF_OVER = 9, ANF_RISE = 0.17, ANF_CHAMFER = 13, ANF_END = 9; // ANF_END: il tetto della Main Stand va oltre le sue estremità // Main Stand di Anfield: sporgenza del tetto oltre il muro (m) e salita verso fuori

/** Piloni del tetto per tribuna: uno per angolo, fuori dagli spalti sulla diagonale, più alti del tetto più alto. */
function mastsOf(shape, st) {
  const R = roofOf(shape, 'stands', reachOf_(st)), top = R.h(R.dIn) + 13, d = R.dOut + STANDS_MAST_OUT;
  return [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([sx, sz]) => {
    const p = diagonalPoint(shape, sx, sz);
    return { sx, sz, x: p.x + p.mx * d, z: p.z + p.mz * d, top, long: sz > 0 ? 0 : 2, end: sx > 0 ? 1 : 3 };
  });
}

/** Lamiera e moderna stanno all'altezza dei settori coperti più alti: se sono più bassi degli altri il tetto non resta in aria. */
function roofShapeOf(shape, st, roofRuns) {
  if ((st.roof === 'truss' || st.roof === 'membrane' || st.roof === 'sliding' || st.roof === 'retract') && roofRuns.length) {
    const tall = roofRuns.reduce((m, r) => (r.tiers.length > m.tiers.length ? r : m));
    return { ...shape, tiers: tall.tiers, outer: Math.max(...roofRuns.map(runOuter)) };
  }
  return shape;
}

/** Ingresso principale della facciata inglese: al centro del lato lungo verso z+ (fronte del basamento z0, vetrata fino a top). */
function entranceOf(shape, st = null) {
  const run = shape.runs.find(r => r.pts.some(p => onLongSide(p) && p.z > 0 && Math.abs(p.x) < 3));
  if (!run) return null;
  const o = runOuter(run), PH = cladPodium(wallTopOf(run), st);
  return { run, o, PH, z0: shape.b + o + CLAD_PODIUM_W, top: PH + 1 };
}

/**
 * Misure di un tipo di ingresso largo W e alto H (logo grande k volte il normale), in coordinate locali (u verso destra
 * guardando da fuori, v in alto, w verso fuori dal muro): profondità, dove va il logo (centro v, w, lato s e base
 * dell'insegna che lo regge, se c'è), i pannelli con l'immagine personale e la sagoma (sil: tratti [w0, w1, quota in
 * cima]) per non sbattere contro la copertura che sporge sopra. wallLogo: l'insegna appoggiata al muro dietro (quando
 * davanti la copertura è troppo bassa).
 */
function entranceGeom(type, W, H, k = 1, wallLogo = false) {
  // insegna: lastra larga 1,2 volte il logo, su due montanti alti 0,5 m appoggiati su base
  const plate = (s, w, base) => ({ v: base + 0.5 + s * 0.6, w, s, base });
  const sign = (L) => [L.w - 0.5, L.w - 0.1, L.v + L.s * 0.6];
  if (type === 'arch') {
    const Wa = Math.min(W * 0.56, 2 * (H * 0.86 - H * 0.52)), hs = H * 0.52, s = Math.min(7, W * 0.3) * k, At = s + 1.6;
    const bw = (W - Wa) / 2 * 0.6, bu = Wa / 2 + (W - Wa) / 4;
    return { depth: 5, Wa, hs, At, logo: { v: H + 0.5 + At / 2, w: 4.25, s },
      panels: [-1, 1].map(k => ({ u0: k * bu - bw / 2, u1: k * bu + bw / 2, v0: H * 0.14, v1: H * 0.84, w: 4.06 })),
      sil: [[-0.4, 4.4, H + 0.9 + At], [6.8, 7.2, 5.5]] };
  }
  if (type === 'canopy') {
    const s = Math.min(8, W * 0.3) * k, sw = W * 0.6, top = H * 0.92, bot = top - Math.min(H * 0.4, sw / 2), rise = 3.5, lw = 14.2;
    const logo = wallLogo ? plate(s, 0.55, H + 0.65) : plate(s, lw, H + 0.6 + rise * lw / 16);
    return { depth: 16, rise, logo,
      panels: [{ u0: -sw / 2, u1: sw / 2, v0: bot, v1: top, w: 8.15 }],
      sil: [[0, 2, H], ...Array.from({ length: 16 }, (_, i) => [i, i + 1, H + 0.9 + rise * (i + 1) / 16]), sign(logo)] };
  }
  if (type === 'towers') {
    const s = Math.min(8, W * 0.34) * k, bw = W * 0.3, TW = 6, TH = H + 9;
    const logo = plate(s, wallLogo ? 0.55 : 5.6, H + 3.2);
    return { depth: 7, TW, TH, logo,
      panels: [-1, 1].map(k => ({ u0: k * W / 4 - bw / 2, u1: k * W / 4 + bw / 2, v0: H * 0.3, v1: H - 0.3, w: 5.7 })),
      sil: [[-0.4, 6.4, TH + 3.45 + TW * 0.38], [2.7, 3.3, TH + 10], [0, 6, H + 3.2], sign(logo)] };
  }
  // portale vetrato
  const s = Math.min(10, W * 0.4) * k, logo = plate(s, wallLogo ? 0.55 : 4.9, H);
  return { depth: 12, logo,
    panels: [{ u0: -W * 0.32, u1: W * 0.32, v0: H * 0.42 + 0.7, v1: H - 2.9, w: 0.8 }],
    sil: [[0, 5.6, H], [1.5, 10.6, H * 0.42 + 0.6], [12.2, 12.8, H + 7], sign(logo)] };
}

/**
 * Quota libera sotto la copertura che sporge fuori dal muro (involucro a cuscini, petali, corona di vele): funzione
 * della distanza dal bordo degli spalti lungo la normale (Infinity dove sopra non c'è niente), o null.
 */
function overheadOf(shape, st) {
  if (st.roof === 'shell' || st.roof === 'petals') {
    // la parte che sale e si gonfia verso fuori, fino al punto più largo
    // (la distanza vera: l'involucro a cuscini fuori è più tondo e sporge di più al centro delle curve, axis 0, e dei
    // lati lunghi, axis 1; senza asse il più basso dei due)
    const S = shellOf(shape, st), P = S.pts, top = P.reduce((m, p, i) => (p.d > P[m].d ? i : m), 0);
    const ups = [0, 1, 2].map(a => P.slice(0, top + 1).map(p => ({ d: p.d + (a < 2 ? S.shiftXZ(p.d)[a] : S.shift(p.d)), h: p.h })));
    return (dd, axis = 2) => {
      const up = ups[axis];
      if (dd <= up[0].d) return up[0].h - 0.4;
      for (let i = 1; i < up.length; i++) {
        const a = up[i - 1], b = up[i];
        if (dd <= b.d && b.d > a.d) return a.h + (b.h - a.h) * (dd - a.d) / (b.d - a.d) - 0.4;
      }
      return Infinity;
    };
  }
  if (st.roof === 'crown') {
    // verso il muro la valle delle vele (che sale verso gli spalti), poi il bordo fuori delle vele fino all'anello in cima
    const C = crownOf(shape, st);
    return (dd) => dd <= C.dV ? C.hAt(C.valley, dd) - 0.9
      : dd < C.dR + 1.2 ? C.hV + (C.hR - C.hV) * (dd - C.dV) / (C.dR - C.dV) - 0.7 : Infinity;
  }
  return null;
}

/**
 * Ingressi monumentali: uno al centro di ogni lato scelto, attaccato al muro (sulla spianata, se c'è) o fuori
 * dall'involucro, dalla fascia, dalle lame... Sotto le coperture che sporgono sopra l'ingresso (cuscini, petali,
 * vele) resta attaccato: se serve l'insegna del logo va sul muro e l'ingresso si abbassa, se no si allontana quanto
 * basta. Ognuno con il punto del bordo degli spalti (px, pz), il centro del retro (x, z) e la quota del piano (base),
 * la normale verso fuori (nx, nz), la destra vista da fuori (rx, rz), le misure (W, H, g), quanto può essere profonda
 * la piazzetta (pdMax) e at(u, v, w) → punto nel mondo.
 */
const entranceCache = new WeakMap();
function entrancesOf(shape, st) {
  if (!st.entrance || st.entrance === 'none') return [];
  const key = [st.entrance, st.entranceSides.map(Number).join(''), st.entranceWidth, st.entranceHeight, st.entranceLogo, st.facade, st.roof, st.roofReach, st.horseshoe ? 1 : 0].join('|');
  const memo = entranceCache.get(shape) || new Map();
  entranceCache.set(shape, memo);
  if (!memo.has(key)) memo.set(key, entrancesBuild(shape, st));
  return memo.get(key);
}
/** Lati dove non può andare un ingresso monumentale (e perché): ci sono già quelli della facciata inglese e del Vélodrome. */
export function entranceSkips(st) {
  const out = {};
  if (isClad(st.facade)) out[0] = 'c\'è già l\'ingresso della facciata inglese';
  if (st.roof === 'wave') {
    out[1] = 'c\'è già l\'ingresso del Vélodrome (lo personalizzi qui sotto)';
    out[0] = out[2] = 'la fascia del Vélodrome scende quasi a terra';
  }
  if (st.horseshoe) out[3] = 'la curva è aperta';
  return out;
}
function entrancesBuild(shape, st) {
  const out = [], skip = entranceSkips(st), clear = overheadOf(shape, st);
  const env = clear ? null : envelopeRow(shape, st), esp = st.facade === 'esplanade', deck = shape.outer + esplanadeW(st);
  [[0, 0, 1], [1, 1, 0], [2, 0, -1], [3, -1, 0]].forEach(([side, nx, nz]) => {
    if (!st.entranceSides[side] || skip[side]) return;
    const tx = nx * shape.a, tz = nz * shape.b;
    let best = null, bd = Infinity, run = null;
    for (const r of shape.runs) for (const q of r.pts) { const dd = (q.x - tx) ** 2 + (q.z - tz) ** 2; if (dd < bd) { bd = dd; best = q; run = r; } }
    if (!best || bd > 4) return; // lì non ci sono spalti (ferro di cavallo, curve staccate...)
    // la spianata tonda sotto l'involucro a cuscini arriva più in là al centro dei lati
    const deckHere = st.roof === 'shell' && esp ? deck + shellOf(shape, st).shiftXZ(deck)[nz ? 1 : 0] : deck;
    // attaccato al muro: sulla spianata appena fuori dal muro, se no davanti al basamento, alle colonne...
    let d = esp ? runOuter(run) + 0.3 : footOf({ ...shape, outer: runOuter(run) }, st) + 0.3;
    if (env) d = Math.max(d, beyondRow(env, best.x, best.z, nx, nz) + 0.5);
    if (st.roof === 'wave') d = Math.max(d, waveOf(shape, st).beyond(best.x, best.z, nx, nz) + 0.5);
    if (st.roof === 'blades') d = Math.max(d, bladesOf(shape, st).out + 0.5);
    if (st.roof === 'dragon') d = Math.max(d, dragonOf(shape, st).out + 0.5);
    if (isStands(st.roof) && st.facade === 'wall') d = Math.max(d, shape.outer + 1.4);
    const W = st.entranceWidth, k = st.entranceLogo / 100, base = esp ? ESPLANADE_H : 0;
    let H = st.entranceHeight, g = entranceGeom(st.entrance, W, H, k);
    if (clear) {
      // la sagoma sta sotto la copertura? (con mezzo metro di margine); prima l'altezza scelta con il logo davanti o
      // sul muro, poi il logo un po' più piccolo, poi l'ingresso più basso finché resta attaccato al muro; se no il più
      // vicino con l'altezza scelta
      const fits = (G, d) => G.sil.every(([w0, w1, v]) => {
        for (let w = w0; w <= w1 + 1e-6; w += Math.max(0.3, (w1 - w0) / 6)) if (base + v + 0.5 > clear(d + w, nz ? 1 : 0)) return false;
        return true;
      });
      const push = (G) => { let dd = d; while (!fits(G, dd) && dd < d + 90) dd += 0.5; return dd; };
      const tries = [[H, false, 1], [H, true, 1]];
      for (let h = H; h >= ENTRANCE_H[0]; h--) for (const f of [0.85, 0.7]) tries.push([h, true, f]);
      let pick = null;
      for (const [h, wl, f] of tries) {
        const G = entranceGeom(st.entrance, W, h, k * f, wl), dd = push(G);
        if (dd - d <= 1) { pick = [G, h, dd]; break; }
        if (h === H && f === 1 && (!pick || dd < pick[2])) pick = [G, h, dd, true];
      }
      [g, H, d] = pick;
    }
    const x = best.x + nx * d, z = best.z + nz * d, rx = nz, rz = -nx, onDeck = esp && d < deckHere - 2;
    const b0 = onDeck ? base : 0, pdMax = onDeck ? deckHere - 0.8 - d : Infinity;
    out.push({ side, px: best.x, pz: best.z, d, x, z, nx, nz, rx, rz, W, H, g, base: b0, pdMax,
      at: (u, v, w) => [x + rx * u + nx * w, v + b0, z + rz * u + nz * w] });
  });
  return out;
}

/** Il punto (x, z) sta nella fascia davanti a un ingresso (larga quanto l'ingresso più margin)? (colonne, piloni...) */
const inEntranceBand = (shape, st, x, z, margin) => entrancesOf(shape, st).some(e =>
  Math.abs((x - e.px) * e.rx + (z - e.pz) * e.rz) < e.W / 2 + (e.g.TW || 0) + margin && (x - e.px) * e.nx + (z - e.pz) * e.nz > 0);

/** C'è un ingresso vicino al punto del bordo (x, z)? (per non mettere torri, piloni e pilastri davanti all'ingresso) */
const nearEntrance = (shape, st, x, z, margin) => entrancesOf(shape, st).some(e => Math.hypot(x - e.px, z - e.pz) < e.W / 2 + margin);

const entranceImageCache = new Map();
/** Tela con l'immagine personale dell'ingresso (al massimo 1024 px); null se manca o non si può usare in WebGL. */
function entranceImageCanvas(url) {
  if (!url) return Promise.resolve(null);
  if (!entranceImageCache.has(url)) {
    entranceImageCache.set(url, new Promise(resolve => {
      const img = new Image();
      if (!/^data:/i.test(url)) img.crossOrigin = 'anonymous';
      img.onload = () => {
        const k = Math.min(1, 1024 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, c.width, c.height);
        try { ctx.getImageData(0, 0, 1, 1); resolve(c); } catch (e) { resolve(null); }
      };
      img.onerror = () => resolve(null);
      img.src = url;
    }));
  }
  return entranceImageCache.get(url);
}

/** Immagini personali dei maxischermi dello stadio, caricate: Map indirizzo → tela (null se non si può usare). */
async function screenImagesOf(n) {
  const urls = [...new Set([n.screenShow === 'image' ? n.screenImage : '', ...n.standScreens.map(t => (t.show === 'image' ? t.image : ''))].filter(Boolean))];
  const cvs = await Promise.all(urls.map(u => entranceImageCanvas(u)));
  return new Map(urls.map((u, i) => [u, cvs[i]]));
}

/** Serve il logo della squadra? (posti scelti o muro dell'Amsterdam ArenA) */
const needsLogo = (n) => n.logoPlaces.length > 0 || n.facade === 'arena'; // Amsterdam: pannello del cubo e dischi del logo
/** Tela dell'immagine personale del cubo (solo se il pannello la usa). */
const cubeImageOf = (n) => (n.facade === 'arena' && n.cubePanel === 'image' ? entranceImageCanvas(n.cubeImage) : Promise.resolve(null));

/** Pannello di partenza dell'ingresso (senza immagine personale): colore dell'ingresso, nome dello stadio e la scritta. */
function paintEntranceDefault(canvas, name, color, aspect) {
  const W = canvas.width = 512, H = canvas.height = Math.max(64, Math.round(512 / aspect)), ctx = canvas.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, shade(color, 1.25)); g.addColorStop(1, shade(color, 0.7));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = Math.max(3, Math.min(W, H) * 0.025);
  ctx.strokeRect(ctx.lineWidth, ctx.lineWidth, W - ctx.lineWidth * 2, H - ctx.lineWidth * 2);
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const font = (px) => `900 ${px}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
  const lines = aspect >= 1 ? [name] : name.split(/\s+/).filter(Boolean).slice(0, 4);
  const px = Math.min(H / (lines.length + 1.5), W * 0.2);
  lines.forEach((t, i) => {
    ctx.font = font(px);
    const w = ctx.measureText(t).width;
    if (w > W * 0.86) ctx.font = font(px * W * 0.86 / w);
    ctx.fillText(t, W / 2, H / 2 + (i - (lines.length - 1) / 2) * px * 1.15);
  });
}

/** Pannello con l'immagine personale intera (senza tagli) al centro, sul fondo sfumato del colore dell'ingresso. */
function paintEntranceFit(canvas, img, color, aspect) {
  const W = canvas.width = aspect >= 1 ? 1024 : Math.max(64, Math.round(1024 * aspect)), H = canvas.height = aspect >= 1 ? Math.max(64, Math.round(1024 / aspect)) : 1024;
  const ctx = canvas.getContext('2d'), g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, shade(color, 1.2)); g.addColorStop(1, shade(color, 0.65));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const k = Math.min(W * 0.92 / img.width, H * 0.92 / img.height), w = img.width * k, h = img.height * k;
  ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
}

/** Posti del logo possibili con questa struttura (l'ingresso c'è solo con la facciata inglese, il tetto deve essere piatto). */
export function logoPlacesFor(st) {
  const wrapped = WRAP_ROOFS.includes(st.roof) || st.roof === 'dragon';
  // sul tetto: ci vuole un tetto piatto (con le coperture mescolate basta che ce ne sia uno)
  const flat = roofTypesOf(st).some(t => t !== 'none' && t !== 'dragon' && !WRAP_ROOFS.includes(t));
  const ok = { entrance: isClad(st.facade) || st.entrance !== 'none' || st.roof === 'wave', roof: flat, facade: !wrapped, pitch: true };
  return LOGO_PLACES.map(o => o.id).filter(id => ok[id]);
}

const LOGO_ENTRANCE = 12, LOGO_MAX = 15, LOGO_PITCH = 12; // lato del logo in metri: sull'ingresso, al massimo, sul campo

/**
 * Logo della squadra: un quadrato per posto scelto, con i vertici [in basso a sinistra, in basso a destra, in alto a destra,
 * in alto a sinistra] come lo si guarda (da fuori; dall'alto con l'alto verso -z), più place, lato (side) e misura (s).
 */
/**
 * Anfield: blocchi di mattoni sui due spigoli della Main Stand, che smussano l'angolo del muro a 45° (come un esagono).
 * Pianta (poligono in x, z), altezza HB, e la faccia smussata (centro, normale verso fuori, larghezza).
 */
function anfCornersOf(shape, st) {
  if (st.facade !== 'brick') return [];
  const Hm = Math.max(...shape.runs.map(wallTopOf));
  const run = shape.runs.find(r => wallTopOf(r) > Hm - 0.5 && r.pts.some(p => onLongSide(p) && Math.abs(p.x) < 3));
  if (!run) return [];
  const o = runOuter(run), H = wallTopOf(run), PH = cladPodium(H, st), HB = Math.max(PH + 8, H - 9);
  const sz = Math.sign(run.pts.find(p => onLongSide(p) && Math.abs(p.x) < 3).z) || 1;
  const T = CLAD_PODIUM_W, C = 9, L = 16, L2 = 10;
  return [-1, 1].map(sx => {
    const X0 = sx * (shape.a + o), Z0 = sz * (shape.b + o), P2 = [X0 + sx * (T - C), Z0 + sz * T], P3 = [X0 + sx * T, Z0 + sz * (T - C)];
    const poly = [[X0 - sx * L, Z0], [X0 - sx * L, Z0 + sz * T], P2, P3, [X0 + sx * T, Z0 - sz * L2], [X0, Z0 - sz * L2], [X0, Z0]];
    const nl = Math.SQRT1_2, n = [sx * nl, sz * nl];
    return { sx, sz, poly, HB, PH, c: [(P2[0] + P3[0]) / 2, (P2[1] + P3[1]) / 2], n, w: C * Math.SQRT2 };
  });
}

function logoSpots(shape, st) {
  const places = logoPlacesFor(st).filter(id => (st.logoPlaces || []).includes(id)), out = [];
  const sq = (c, r, u, s) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => c.map((v, k) => v + (r[k] * i + u[k] * j) * s / 2));
  if (places.includes('entrance')) {
    // sopra il portale, appoggiato a metà dell'architrave
    const E = isClad(st.facade) ? entranceOf(shape, st) : null;
    if (E) out.push({ place: 'entrance', s: LOGO_ENTRANCE, pts: sq([0, E.top + 0.6 + LOGO_ENTRANCE / 2, E.z0 + 4.45], [1, 0, 0], [0, 1, 0], LOGO_ENTRANCE) });
    // sulla fascia del Vélodrome, sopra il suo ingresso
    const VE = veloEntryOf(shape, st);
    if (VE && VE.ent.length > 1) {
      const [fx, fz] = VE.face, room = VE.hi - VE.lo, s = Math.min(room * 0.9, Math.min(16, room * 0.72) * (st.entranceLogo || 100) / 100);
      if (s > 3) out.push({ place: 'entrance', s, pts: sq([fx + 0.35, (VE.lo + VE.hi) / 2, fz], [0, 0, -1], [0, 1, 0], s) });
    }
    // sopra ogni ingresso monumentale
    for (const e of entrancesOf(shape, st)) {
      const L = e.g.logo, c = e.at(0, L.v, L.w);
      out.push({ place: 'entrance', s: L.s, pts: sq(c, [e.rx, 0, e.rz], [0, 1, 0], L.s) });
    }
  }
  if (places.includes('roof')) {
    // dipinto sul tetto dei due lati lunghi, a metà profondità (con le coperture mescolate su quella di quel lato)
    const reach = reachOf_(st), flat = roofParts(st).filter(P => P.roof !== 'none' && P.roof !== 'dragon' && !WRAP_ROOFS.includes(P.roof));
    for (const sgn of [1, -1]) {
      let run = null, P = null, runs = null;
      for (const Q of flat) {
        const rs = coveredRuns(shape, Q), r = rs.find(r => r.pts.some(p => onLongSide(p) && Math.sign(p.z) === sgn && Math.abs(p.x) < 3));
        if (r) { run = r; P = Q; runs = rs; break; }
      }
      if (!run) continue;
      const R = isStands(P.roof) ? standsRoofOf(shape, st, run) : roofOf(roofShapeOf(shape, P, runs), P.roof, reach);
      const s = Math.min(LOGO_MAX, R.dOut - R.dIn - 3), dm = (R.dIn + R.dOut) / 2, lift = isStands(st.roof) ? 0.45 : 0.08;
      if (s < 4) continue;
      const at = (x, d) => [x, R.h(d) + lift, sgn * (shape.b + d)], dB = dm + sgn * s / 2, dT = dm - sgn * s / 2;
      out.push({ place: 'roof', side: sgn, s, pts: [at(-s / 2, dB), at(s / 2, dB), at(s / 2, dT), at(-s / 2, dT)] });
    }
  }
  if (places.includes('facade')) {
    // sul muro esterno al centro delle due curve, nella fascia libera
    for (const sgn of [1, -1]) {
      if (st.facade === 'arena') {
        // Amsterdam: sul banner del cubo (solo su quella curva)
        const C = arenaCubeOf(shape, st), s = Math.min(LOGO_MAX, C.W * 0.3, C.banner[1] - C.banner[0]);
        if (sgn === C.sgn && s > 3) out.push({ place: 'facade', side: sgn, s, pts: sq([sgn * (shape.a + C.d1 + 0.08), (C.banner[0] + C.banner[1]) / 2, 0], [0, 0, -sgn], [0, 1, 0], s) });
        continue;
      }
      const run = shape.runs.find(r => r.pts.some(p => !onLongSide(p) && Math.sign(p.x) === sgn && Math.abs(p.z) < 3));
      if (!run) continue;
      const o = runOuter(run), H = wallTopOf(run), clad = isClad(st.facade);
      const lo = clad ? cladPodium(H, st) + 1.6 : { esplanade: ESPLANADE_H + 1, struts: PLATFORM_H + 1.15 }[st.facade] ?? 1.5;
      const hi = clad ? H - cladCornice(H) - 0.8 : H - 0.5, s = Math.min(LOGO_MAX, hi - lo);
      const d = o + (clad ? 0.95 : { struts: PLATFORM_OUT + 0.35, bands: 2, columns: 1.2 }[st.facade] ?? 0.5);
      if (s < 4) continue;
      // da fuori la destra è verso -z sulla curva x+ e verso +z sulla curva x-
      out.push({ place: 'facade', side: sgn, s, pts: sq([sgn * (shape.a + d), (lo + hi) / 2, 0], [0, 0, -sgn], [0, 1, 0], s) });
      // Anfield: anche sulle facce smussate degli spigoli della Main Stand (lo stemma)
      for (const K of anfCornersOf(shape, st).filter(K => K.sx === sgn)) {
        const s2 = Math.min(LOGO_MAX, K.w * 0.7, K.HB - K.PH - 2);
        out.push({ place: 'facade', side: sgn, s: s2, pts: sq([K.c[0] + K.n[0] * 0.1, (K.PH + K.HB) / 2 + 1, K.c[1] + K.n[1] * 0.1], [K.n[1], 0, -K.n[0]], [0, 1, 0], s2) });
      }
    }
  }
  if (places.includes('pitch')) out.push({ place: 'pitch', s: LOGO_PITCH, pts: sq([0, 0.09, 0], [1, 0, 0], [0, 0, -1], LOGO_PITCH) });
  return out;
}

const logoCache = new Map();
/** Tela quadrata con il logo scontornato al centro; null se manca o non si può usare in WebGL (immagine senza CORS). */
function stadiumLogo(url) {
  if (!url) return Promise.resolve(null);
  if (!logoCache.has(url)) {
    logoCache.set(url, getCutout(url).then(src => new Promise(resolve => {
      const img = new Image();
      if (!/^data:/i.test(src)) img.crossOrigin = 'anonymous';
      img.onload = () => {
        const S = 512, c = document.createElement('canvas'), ctx = c.getContext('2d');
        c.width = c.height = S;
        const k = Math.min(S / img.naturalWidth, S / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k;
        ctx.drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
        try { ctx.getImageData(0, 0, 1, 1); resolve(c); } catch (e) { resolve(null); }
      };
      img.onerror = () => resolve(null);
      img.src = src;
    })));
  }
  return logoCache.get(url);
}

/**
 * Copertura "drago" (stile Kaohsiung): nastro che parte da terra fuori dagli spalti (traliccio di tubi a spirale), sale,
 * gira sopra gli spalti e arriva al bordo davanti (pannelli solari). Profilo (d, h); split = fine del traliccio.
 */
function dragonOf(shape, st) {
  const T = shape.tiers[shape.tiers.length - 1], o = shape.outer;
  const hC = T.top + 12, hF = T.top + 7.5; // cresta e bordo verso il campo
  const dF = Math.min(o - 8, Math.max(-14, 2 - reachOf_(st))); // il nastro è largo: copre quasi tutti gli spalti
  // da terra (fuori) il traliccio sale quasi dritto e si gonfia, gira arrotondato in cima e il tetto scende piano verso il campo
  const prof = [{ d: o + 8, h: 0 }, { d: o + 9.6, h: hC * 0.22 }, { d: o + 9.9, h: hC * 0.42 }, { d: o + 9.3, h: hC * 0.6 },
    { d: o + 7.8, h: hC * 0.78 }, { d: o + 5.4, h: hC * 0.92 }, { d: o + 2.2, h: hC * 0.99 }, { d: o - 1, h: hC }];
  const d0 = o - 1, n = Math.max(3, Math.round((d0 - dF) / 3));
  for (let i = 1; i <= n; i++) { const f = i / n; prof.push({ d: d0 + (dF - d0) * f, h: hC - (hC - hF) * f ** 1.4 }); }
  prof.push({ d: dF - 0.6, h: hF - 1 });
  // lo stesso profilo spostato verso l'interno (sotto i pannelli): lì corrono i tubi
  const inner = prof.map((p, j) => {
    const a = prof[Math.max(0, j - 1)], b = prof[Math.min(prof.length - 1, j + 1)], l = Math.hypot(b.d - a.d, b.h - a.h) || 1;
    return { d: p.d - (b.h - a.h) / l * 0.7, h: Math.max(0, p.h + (b.d - a.d) / l * 0.7) };
  });
  return { prof, inner, split: 3, dF, hF, hC, out: o + 10.5 };
}

/**
 * Coda del drago: dall'estremità del braccio verso +z del ferro di cavallo il nastro continua quasi dritto, girando
 * appena verso fuori, e scende fino a terra (come a Kaohsiung, dove la tribuna finisce). Tratto aperto con i punti del
 * bordo interno, la normale verso fuori e la scala del profilo (1 → 0).
 */
function dragonTail(shape) {
  const K = 18, STEP = 3.2, pts = [];
  let x = -(shape.a - shape.r), z = shape.b, phi = Math.PI;
  for (let k = 0; k <= K; k++) {
    const dx = Math.cos(phi), dz = Math.sin(phi), f = k / K;
    pts.push({ x, z, mx: dz, mz: -dx, scale: Math.cos(Math.PI / 2 * f) ** 0.9 });
    phi = Math.PI - 0.3 * ((k + 1) / K) ** 1.2;
    x += Math.cos(phi) * STEP; z += Math.sin(phi) * STEP;
  }
  return { pts, closed: false };
}

/** La coda c'è con il ferro di cavallo, se la copertura arriva fino all'estremità del braccio da cui parte. */
const hasDragonTail = (shape, st, runs = coveredRuns(shape, st)) => st.horseshoe && runs.some(run => !run.closed &&
  [run.pts[0], run.pts[run.pts.length - 1]].some(p => Math.hypot(p.x + shape.a - shape.r, p.z - shape.b) < 0.5));

/**
 * Estremità del nastro (dove la copertura finisce: ferro di cavallo, settori scelti...): continua per qualche metro
 * girando un poco verso fuori e scende fino a terra. Stesso verso del tratto, la scala va a 0 lontano dal tratto.
 */
function dragonCaps(shape, runs, withTail) {
  const caps = [], K = 6, STEP = 2.6;
  const isTail = (p) => withTail && Math.hypot(p.x + shape.a - shape.r, p.z - shape.b) < 0.5;
  for (const run of runs) {
    if (run.closed || run.pts.length < 2) continue;
    const P = run.pts, n = P.length;
    for (const atEnd of [true, false]) {
      const p = atEnd ? P[n - 1] : P[0], q = atEnd ? P[n - 2] : P[1];
      if (isTail(p)) continue;
      let dx = p.x - q.x, dz = p.z - q.z, l = Math.hypot(dx, dz) || 1, x = p.x, z = p.z;
      dx /= l; dz /= l;
      const pts = [];
      for (let k = 0; k <= K; k++) {
        // normale verso fuori dalla stessa parte di quella degli spalti
        let mx = dz, mz = -dx;
        if (mx * p.mx + mz * p.mz < 0) { mx = -mx; mz = -mz; }
        pts.push({ x, z, mx, mz, scale: Math.cos(Math.PI / 2 * k / K) ** 0.8 });
        dx += mx * 0.05; dz += mz * 0.05; l = Math.hypot(dx, dz); dx /= l; dz /= l;
        x += dx * STEP; z += dz * STEP;
      }
      caps.push({ pts: atEnd ? pts : pts.reverse(), closed: false });
    }
  }
  return caps;
}

/** Tubo (cilindro di raggio r) da (x1, y1, z1) a (x2, y2, z2), per i pezzi ripetuti con un cilindro alto 1 e di raggio 1. */
function tubeAt(out, x1, y1, z1, x2, y2, z2, r) {
  let dx = x2 - x1, dy = y2 - y1, dz = z2 - z1;
  const len = Math.hypot(dx, dy, dz) || 1;
  dx /= len; dy /= len; dz /= len;
  let ax = -dz, ay = 0, az = dx, al = Math.hypot(ax, az);   // perpendicolare orizzontale
  if (al < 1e-4) { ax = 1; az = 0; al = 1; }
  ax /= al; az /= al;
  const cx = ay * dz - az * dy, cy = az * dx - ax * dz, cz = ax * dy - ay * dx; // a × d: terna destra (a, d, c)
  boxAt(out, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2, [ax * r, ay * r, az * r], [dx * len, dy * len, dz * len], [cx * r, cy * r, cz * r]);
}

/** Punto del nastro lungo un tratto: posizione u (metri lungo il tratto) e punto (d, h) del profilo, con la scala del tratto. */
function ribbonSampler(run, dc) {
  const P = run.closed ? [...run.pts, run.pts[0]] : run.pts, cum = [0];
  for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z));
  const total = cum[cum.length - 1];
  let i = 0;
  const at = (u, pd, ph) => {
    if (run.closed) u = ((u % total) + total) % total;
    else if (u < -1e-6 || u > total + 1e-6) return null;
    if (cum[i] > u) i = 0;
    while (i < P.length - 2 && cum[i + 1] < u) i++;
    const a = P[i], b = P[i + 1], f = Math.min(1, Math.max(0, (u - cum[i]) / ((cum[i + 1] - cum[i]) || 1)));
    const lerp = (k, def) => (a[k] ?? def) + ((b[k] ?? def) - (a[k] ?? def)) * f;
    const sc = lerp('scale', 1), d = dc + (pd - dc) * (0.35 + 0.65 * sc);
    return [lerp('x') + lerp('mx') * d, ph * sc, lerp('z') + lerp('mz') * d];
  };
  return { total, at };
}

/**
 * Pannelli solari come texture vera (colore + rilievo): file di pannelli lungo il nastro, ognuno inclinato come una scaglia,
 * vetro chiaro da tingere col colore della copertura, cornici e fughe chiare (si vedono i tubi sotto).
 * Una ripetizione = 4 pannelli (5 m) x 4 file (3,2 m).
 */
let solarCache = null;
function solarTexture() {
  if (solarCache) return solarCache;
  const W = 256, H = 128, make = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const map = make(), nrm = make(), mctx = map.getContext('2d'), nctx = nrm.getContext('2d');
  const mi = mctx.createImageData(W, H), ni = nctx.createImageData(W, H), hgt = new Float32Array(W * H), inside = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      // pannelli in file dritte lungo il nastro (4 x 4 per ripetizione), ognuno inclinato come una scaglia
      const yy = y % 32, xx = x % 64, k = y * W + x;
      const inn = xx >= 2 && xx <= 61 && yy >= 2 && yy <= 29;
      inside[k] = inn ? 1 : 0;
      hgt[k] = inn ? 0.2 + 0.8 * (yy - 2) / 27 : 0;
      let r, g, b;
      if (!inn) { r = 205; g = 211; b = 218; } // fughe e cornici chiare
      else {
        const t = (yy - 2) / 27, cell = (xx % 15 < 1 || yy === 16) ? 0.9 : 1;
        r = (232 - 62 * t) * cell; g = (236 - 58 * t) * cell; b = (243 - 48 * t) * cell;
      }
      mi.data[k * 4] = r; mi.data[k * 4 + 1] = g; mi.data[k * 4 + 2] = b; mi.data[k * 4 + 3] = 255;
    }
  }
  const su = 0.12 / (5 / W), sv = 0.12 / (3.2 / H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const k = y * W + x;
      const gx = (hgt[y * W + (x + 1) % W] - hgt[y * W + (x - 1 + W) % W]) * su * 0.5;
      const gy = (hgt[((y + 1) % H) * W + x] - hgt[((y - 1 + H) % H) * W + x]) * sv * 0.5;
      const nx = -gx, ny = gy, l = Math.hypot(nx, ny, 1);
      ni.data[k * 4] = (nx / l * 0.5 + 0.5) * 255; ni.data[k * 4 + 1] = (ny / l * 0.5 + 0.5) * 255; ni.data[k * 4 + 2] = (1 / l * 0.5 + 0.5) * 255; ni.data[k * 4 + 3] = 255;
    }
  }
  mctx.putImageData(mi, 0, 0); nctx.putImageData(ni, 0, 0);
  return (solarCache = { canvas: map, normal: nrm, tileU: 5, tileV: 3.2 });
}

/** Superficie lungo un tratto con il profilo prof[j0..j1] (scala per punto se c'è), con le coordinate per la texture. */
function sweepRun(THREE, run, prof, j0, j1, uScale, vScale) {
  const P = run.closed ? [...run.pts, run.pts[0]] : run.pts, pos = [], uv = [], idx = [];
  const dc = prof[0].d - 5;
  let u = 0;
  P.forEach((p, i) => {
    if (i) u += Math.hypot(p.x - P[i - 1].x, p.z - P[i - 1].z) / uScale;
    const sc = p.scale ?? 1;
    let v = 0;
    for (let j = j0; j <= j1; j++) {
      if (j > j0) v += Math.hypot(prof[j].d - prof[j - 1].d, prof[j].h - prof[j - 1].h) * sc / vScale;
      const d = dc + (prof[j].d - dc) * (0.35 + 0.65 * sc);
      pos.push(p.x + p.mx * d, prof[j].h * sc, p.z + p.mz * d);
      uv.push(u, v);
    }
  });
  const R = j1 - j0 + 1;
  for (let i = 0; i < P.length - 1; i++) for (let j = 0; j < R - 1; j++) { const a = i * R + j, b = a + R; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const towerHeight = (shape, st) => {
  const top = { wave: () => waveOf(shape, st).top, blades: () => bladesOf(shape, st).top, dome: () => domeOf(shape, st).top, crown: () => crownOf(shape, st).hR,
    dragon: () => dragonOf(shape, st).hC, shell: () => shellOf(shape, st).top, petals: () => shellOf(shape, st).top, tent: () => shellOf(shape, st).top - 50 }[st.roof];
  return (top ? top() : st.roof !== 'none' ? roofOf(shape, st.roof, reachOf_(st)).h(0) : shape.height) + 18;
};
const towerDist = (shape, st) => Math.max(shape.outer, st.roof === 'crown' ? crownOf(shape, st).out : st.roof === 'wave' ? waveOf(shape, st).out : st.roof === 'blades' ? bladesOf(shape, st).out : st.roof !== 'none' ? roofOf(shape, st.roof, reachOf_(st)).dOut : 0) + 6;

/**
 * Dove stanno le torri delle rampe lungo un tratto (u, metri lungo il bordo): a passo regolare tutto intorno; con le
 * travi rosse (San Siro) solo tre al centro di ogni lato lungo (agli angoli ci sono le torri d'angolo).
 */
function rampUs(shape, st, run, cum) {
  const free = (u) => { const [x, z] = pointAt(run, cum, u, 0); return !nearEntrance(shape, st, x, z, RAMP_R + 2); };
  if (st.roof !== 'girders') return stations(run, cum, RAMP_EVERY, footOf({ ...shape, outer: runOuter(run) }, st) + RAMP_R).filter(free);
  const P = run.pts, n = P.length, segs = run.closed ? n : n - 1, out = new Set(), k = shape.a * 0.5;
  for (let i = 0; i < segs; i++) {
    const p = P[i], q = P[(i + 1) % n];
    if (!onLongSide(p) || !onLongSide(q) || p.x === q.x) continue;
    for (const tx of [-k, 0, k]) if ((p.x - tx) * (q.x - tx) <= 0) out.add(+(cum[i] + (cum[i + 1] - cum[i]) * (tx - p.x) / (q.x - p.x)).toFixed(4));
  }
  return [...out].sort((a, b) => a - b).filter(free);
}

/** Centro di una torre delle rampe: appena fuori dal muro (con la copertura ondulata fuori dalla sua fascia). */
function rampTowerAt(shape, st, run, cum, u, foot) {
  const [x0, z0] = pointAt(run, cum, u, 0), [x1, z1] = pointAt(run, cum, u, 10), l = Math.hypot(x1 - x0, z1 - z0) || 1;
  const ux = (x1 - x0) / l, uz = (z1 - z0) / l, s = l / 10; // s: metri per unità di d (sugli angoli vivi più di 1)
  let d = (foot + RAMP_R - 0.4) * s;
  if (st.roof === 'wave') d = Math.max(d, waveOf(shape, st).beyond(x0, z0, ux, uz) + RAMP_R + 0.8);
  if (st.roof === 'blades') d = Math.max(d, (bladesOf(shape, st).out + RAMP_R + 0.5) * s); // fuori dalla facciata a lame
  // coperture che avvolgono lo stadio: la torre sta fuori dalla pianta più larga dell'involucro
  const env = envelopeRow(shape, st);
  if (env) d = Math.max(d, beyondRow(env, x0, z0, ux, uz) + RAMP_R + 0.8);
  return [x0 + ux * d, z0 + uz * d];
}

/** Pianta più larga ([x, z]) delle coperture che avvolgono lo stadio (cuscini, tenda, petali, cupola, corona), o null. */
function envelopeRow(shape, st) {
  if (SHELLISH.includes(st.roof)) { const S = shellOf(shape, st); return S.rowAt(S.pts.reduce((m, p) => (p.d > m.d ? p : m), S.pts[0]).d); }
  if (st.roof === 'dome') { const D = domeOf(shape, st); return D.rowAt(D.dOut + 2.6); }
  if (st.roof === 'crown') { const C = crownOf(shape, st); return C.rowAt(C.dR + 1); }
  return null;
}

/** Distanza lungo la direzione (ux, uz), da (px, pz), fino alla pianta row. */
function beyondRow(row, px, pz, ux, uz) {
  let best = 0, bp = Infinity;
  for (const [x, z] of row) {
    const t = (x - px) * ux + (z - pz) * uz, perp = Math.abs((x - px) * uz - (z - pz) * ux);
    if (t > 0 && perp < bp) { bp = perp; best = t; }
  }
  return best;
}

/** Piloni a traliccio del tetto reticolare: appena fuori dal bordo del tetto, più alti di lui. */
const pylonDist = (R) => R.dOut + 1.5;
const pylonHeight = (R) => R.h(R.dOut) + 7;

/** Distanza dal bordo occupata dal muro esterno (con basamento o fasce). */
const CLAD_PODIUM_W = 6, CLAD_MODULE = 12, CLAD_ENTRANCE = 30, CLAD_DRUM_R = 6.5; // facciata inglese: basamento, moduli, ingresso, torri
const footOf = (shape, st) => shape.outer + ({ struts: PLATFORM_OUT + 0.2, stairs: FENCE_OUT + 0.4, arena: 1, bands: 1.8, columns: 0.8, curtain: CURTAIN_SLAB + 0.3, cladding: CLAD_PODIUM_W + 0.2, brick: CLAD_PODIUM_W + 0.2, esplanade: esplanadeW(st) + 0.2 + (st.roof === 'shell' ? SHELL_PLAZA_OUT : 0) }[st.facade] || 0);
/** Facciata inglese: altezza del basamento e del cornicione colorato per una parete alta H. */
// (Anfield: il basamento è una terrazza rialzata più bassa, a circa 6 m)
const cladPodium = (H, st = null) => (st && st.facade === 'brick' ? Math.min(6.2, H * 0.3) : Math.min(10.5, H * 0.42)), cladCornice = (H) => Math.min(3, H * 0.12);
/** Facciata inglese: nastri di vetrate [da, a] all'altezza del corridoio sotto ogni anello superiore. */
const cladBands = (tiers) => tiers.slice(1).map(t => [t.H - 4.2, t.H - 1.6]);

/** Larghezza della spianata: sotto l'involucro a cuscini (molto gonfio verso fuori) è più larga (e segue la sua pianta tonda). */
const esplanadeW = (st) => (st.roof === 'shell' ? ESPLANADE_W + 14 : ESPLANADE_W);

/** Muro esterno e altezza di un tratto: i settori possono avere anelli diversi, la facciata segue ognuno. */
const runOuter = (run) => Math.max(...run.tiers.map(t => t.back)) + WALL + (run.tiers.facadeOut || 0);
const runTop = (run) => run.tiers[run.tiers.length - 1];
/** Altezza del muro esterno di un tratto: sotto le file in più dell'ultimo anello (copertura ondulata), se ci sono. */
const wallTopOf = (run) => { const T = runTop(run); return run.E ? Math.min(T.top + 2.2, T.soffit(runOuter(run)) - 0.3) : T.top + 2.2; };

/**
 * Lame d'acciaio (stile Bernabéu): pianta quasi quadrata, basamento vetrato scuro, facciata di grandi lame orizzontali
 * che si gonfia verso fuori con il bordo alto ondulato (alto al centro dei lati, basso agli angoli), camminamento scuro
 * e sopra il tetto a lame concentriche che sale piano fino all'apertura. edge(x, z) = quota del bordo della facciata;
 * rowAt(d) = pianta a distanza d (a passi uguali).
 */
const BLADES_ROW = 240, BLADES_BASE = 7;
const bladesCache = new WeakMap();
function bladesOf(shape, st) {
  const key = st.roofReach, memo = bladesCache.get(shape) || new Map();
  bladesCache.set(shape, memo);
  if (memo.has(key)) return memo.get(key);
  const T = shape.tiers[shape.tiers.length - 1], o = shape.outer;
  const H0 = T.top + 3, A = 4.5, hIn = T.top + 14, dIn = Math.min(o - 12, Math.max(-12, 1 - reachOf_(st)));
  const edge = (x, z) => H0 + A * Math.cos(4 * Math.atan2(Math.abs(z) / shape.b, Math.abs(x) / shape.a));
  const rows = new Map(), rowAt = (d) => {
    const k = d.toFixed(3);
    if (!rows.has(k)) rows.set(k, evenOutline(shellOutline(shape, d, BLADES_ROW * 4), BLADES_ROW));
    return rows.get(k);
  };
  const B = BLADES_BASE, out = { o, T, H0, A, hIn, dIn, edge, rowAt, base: B, top: hIn + 1.5 };
  // facciata (dal basamento al bordo ondulato), poi il tetto: [d, quota come funzione di (x, z)]
  out.facade = [[o + 7.4, () => B], [o + 8.8, (x, z) => B + (edge(x, z) - B) * 0.35], [o + 9.3, (x, z) => B + (edge(x, z) - B) * 0.68],
    [o + 8.9, (x, z) => edge(x, z) - 0.7], [o + 8.3, edge]];
  out.roof = [[o + 8.6, (x, z) => edge(x, z) + 2.2], [o + 9, (x, z) => edge(x, z) + 2.9], [o + 8.4, (x, z) => edge(x, z) + 3.6], [o + 6.6, (x, z) => edge(x, z) + 4.1]];
  const n = 12;
  for (let i = 1; i <= n; i++) {
    const f = i / n, d = o + 6.6 + (dIn - o - 6.6) * f, w = f * f * (3 - 2 * f);
    out.roof.push([d, (x, z) => edge(x, z) + 4.1 + (hIn - edge(x, z) - 4.1) * w]);
  }
  out.roof.push([dIn - 0.6, () => hIn - 1.3]);
  out.out = o + 10.5;
  memo.set(key, out);
  return out;
}

/**
 * Profilo dell'involucro a cuscini (stile Allianz Arena), come punti (d, h): parte poco sopra la base, si gonfia
 * verso fuori, gira sopra gli spalti e continua come tetto trasparente fino all'apertura sopra il campo.
 * `split` = indice del primo punto della parte trasparente.
 */
const SHELL_ROUND = 2.25, SHELL_SIDES = 0.075; // involucro a cuscini fuori: esponente della pianta tonda (2 = ellisse), quanto più largo sui lati
const SHELL_PLAZA_OUT = 18; // quanto la spianata tonda sotto l'involucro sporge al massimo oltre la distanza (m)
function shellOf(shape, st) {
  const T = shape.tiers[shape.tiers.length - 1], o = shape.outer;
  const base = st.facade === 'esplanade' ? ESPLANADE_H : 0, h0 = base + 3, crest = T.top + (st.roof === 'petals' ? 12 : 9);
  // involucro a cuscini (Allianz Arena): molto gonfio verso fuori e tetto largo e quasi piano che arriva fin sopra il
  // bordo del campo (dall'alto l'apertura è poco più grande del campo); tenda e petali più raccolti
  const shell = st.roof === 'shell', tent = st.roof === 'tent', petals = st.roof === 'petals';
  const drop = Math.min(shell ? 7 : 12, (crest - h0) * (shell ? 0.2 : 0.32));
  // petali (Al Janoub): conchiglia bassa sopra il piano terra vetrato, che si gonfia appena e poi gira sopra gli spalti
  const hP = base + 6, kp = (f) => hP + (crest - hP) * f;
  const dIn = Math.min(o - 16, Math.max(petals ? -18 : -14, (shell ? -5 : petals ? -6 : 2) - reachOf_(st))); // il tetto scende verso l'apertura
  const k = (f) => h0 + (crest - h0) * f;
  // muro gonfio verso fuori e cresta larga e arrotondata
  const kt = (f) => base + (crest - base) * f;
  const key = shell
    ? [[o + 0.6, h0], [o + 14, k(0.16)], [o + 23, k(0.4)], [o + 24, k(0.62)], [o + 19, k(0.84)], [o + 9, crest - 0.5], [o - 3, crest]]
    : tent
      // tenda: la membrana scende larga fino a terra come la falda di una tenda (concava), poi copre gli spalti
      ? [[o + 38, base], [o + 27, kt(0.13)], [o + 17, kt(0.36)], [o + 9, kt(0.66)], [o + 3, kt(0.92)], [o - 3, crest], [o - 10, crest - 0.8]]
      : petals
        ? [[o + 2.2, hP], [o + 4.2, kp(0.16)], [o + 4.8, kp(0.34)], [o + 3.8, kp(0.52)], [o + 1, kp(0.68)], [o - 5, kp(0.82)], [o - 13, kp(0.91)]]
        : [[o + 0.6, h0], [o + 5.2, k(0.22)], [o + 7, k(0.48)], [o + 5.6, k(0.74)], [o + 2.2, k(0.92)], [o - 3, crest], [o - 10, crest - 0.8]];
  // poi il tetto scende curvo (convesso) fino all'apertura e si arrotonda verso il basso sul bordo
  const d0 = key[key.length - 1][0], n = Math.max(3, Math.round((d0 - dIn) / 4));
  // (i petali invece salgono ancora piano fino all'apertura, il punto più alto)
  const hd = key[key.length - 1][1];
  for (let i = 1; i <= n; i++) { const f = i / n; key.push([d0 + (dIn - d0) * f, petals ? hd + (crest - hd) * (1 - (1 - f) ** 2) : crest - 0.8 - (drop - 0.8) * Math.pow(f, 1.5)]); }
  key.push(petals ? [dIn - 1, crest - 1.4] : [dIn - 1.2, crest - drop - 1.6]);
  const P = [key[0], ...key, key[key.length - 1]], pts = [];
  // curva liscia (Catmull-Rom) attraverso i punti chiave
  for (let i = 1; i < P.length - 2; i++) {
    for (let j = 0; j < 6; j++) {
      const t = j / 6, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, e) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - e) * t2 + (-a + 3 * b - 3 * c + e) * t3);
      pts.push({ d: f(P[i - 1][0], P[i][0], P[i + 1][0], P[i + 2][0]), h: f(P[i - 1][1], P[i][1], P[i + 1][1], P[i + 2][1]) });
    }
  }
  pts.push({ d: key[key.length - 1][0], h: key[key.length - 1][1] });
  // la parte verso l'apertura è di cuscini trasparenti, più grigi (gli ultimi due terzi del tetto; sull'Allianz una fascia)
  const dSplit = d0 - (d0 - dIn) * (shell ? 0.7 : 0.35), split = Math.max(1, pts.findIndex(p => p.d < dSplit));
  // sull'involucro a cuscini la pianta è ripresa a passi uguali: i rombi restano dritti tutto intorno
  // petali: tonda fuori e a rettangolo arrotondato verso l'apertura (stessi punti per tutte le file: le pieghe restano
  // allineate)
  const nAt = (d) => 2.05 + 0.5 * Math.min(1, Math.max(0, (o - d) / (o - dIn))) ** 2;
  // fuori l'ovale finisce a punta sulle curve (a limone), verso l'apertura torna tondo
  const tipAt = (d) => 0.24 * Math.min(1, Math.max(0, (d - (o - 8)) / 10)) ** 0.8;
  // involucro a cuscini (Allianz Arena): fuori la pianta è molto più tonda degli spalti (quasi un ovale) e più larga,
  // soprattutto sui lati lunghi; sopra gli spalti torna pian piano a seguirli fino all'apertura
  const sstep = (t) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
  const shellPlan = (d) => {
    const rect = shellOutline(shape, d, 960), f = sstep((d - (o - 14)) / 14);
    if (!shell || f <= 0) return rect;
    const round = shellOutline(shape, d, 960, SHELL_ROUND, true), zw = 1 + SHELL_SIDES * f;
    return rect.map(([x, z], i) => [x + (round[i][0] - x) * f, (z + (round[i][1] - z) * f) * zw]);
  };
  // quanto la pianta tonda sporge in più rispetto alla distanza d al centro delle curve e dei lati lunghi (dove stanno
  // gli ingressi): [x, z]; shift = il più grande dei due
  const shiftXZ = (d) => {
    if (!shell || d <= o - 14) return [0, 0];
    const P = shellPlan(d), R = shellOutline(shape, d, 960);
    return [Math.max(0, P[0][0] - R[0][0]), Math.max(0, P[240][1] - R[240][1])];
  };
  const shift = (d) => Math.max(...shiftXZ(d));
  // involucro a cuscini: punti a passi uguali sulla pianta più larga e, su tutte le altre (che stanno dentro), il punto
  // più vicino a ognuno di quelli: le file di cuscini vanno dritte da una pianta all'altra anche dove la pianta passa da
  // tonda a rettangolo arrotondato
  let ref = null;
  const planRow = (P) => {
    if (!ref) ref = evenOutline(shellPlan(Math.max(...pts.map(p => p.d))), 240);
    const n = P.length - 1;
    let j = 0;
    return ref.map(([qx, qz], k) => {
      if (k === ref.length - 1) return null;
      // il punto più vicino avanza col giro: si cerca vicino al precedente (al primo giro dappertutto)
      let best = Infinity, out = null, bi = j;
      const span = k === 0 ? n : 60;
      for (let s = -4; s < span; s++) {
        const i = ((j + s) % n + n) % n, [ax, az] = P[i], [bx, bz] = P[i + 1];
        const ex = bx - ax, ez = bz - az, t = Math.min(1, Math.max(0, ((qx - ax) * ex + (qz - az) * ez) / (ex * ex + ez * ez || 1)));
        const x = ax + ex * t, z = az + ez * t, dd = (x - qx) ** 2 + (z - qz) ** 2;
        if (dd < best) { best = dd; out = [x, z]; bi = i; }
      }
      j = bi;
      return out;
    }).map((p, k, a) => p || a[0]);
  };
  const outline = (d) => (petals ? shellOutline(shape, d, PETAL_COLS, nAt(d), true, tipAt(d))
    : shell ? planRow(shellPlan(d)) : tent ? evenOutline(shellPlan(d), 240) : shellOutline(shape, d));
  const rows = new Map(), rowAt = (d) => { const key = d.toFixed(3); if (!rows.has(key)) rows.set(key, outline(d)); return rows.get(key); };
  // tenda: la membrana è tirata su dai pennoni; petali: quattro lobi separati da valli sulle diagonali
  let yFn = null, masts = [], extra = 0, arches = 0, archQ = 0;
  if (tent) {
    // tenda: tre pennoni altissimi (uno su una curva, due verso gli angoli dell'altra) tirano su la membrana a punta;
    // in basso la membrana tocca terra solo nei piedi tra un arco e l'altro
    const ring = rowAt(o + 1), N = ring.length - 1;
    masts = [0.5, 0.17, 0.83].map(f => ring[Math.round(f * N) % N]);
    // la membrana sale un poco intorno ai pennoni; poi la avvolge la "tromba" (tentTrumpet) fin quasi in cima
    const P = 14, w = 11, jCrest = Math.max(1, pts.findIndex(p => p.h >= crest - 1));
    yFn = (x, z, j) => {
      const wj = Math.min(1, j / jCrest) * (j > jCrest ? Math.max(0.25, 1 - (j - jCrest) / (pts.length - jCrest)) : 1);
      let up = 0;
      for (const [mx, mz] of masts) up += P * Math.exp(-Math.hypot(x - mx, z - mz) / w);
      return up * wj;
    };
    extra = 58; // pennoni (fin dove arriva l'inquadratura)
    arches = 32;
    archQ = Math.max(1, pts.findIndex(p => p.h >= base + 10)); // archi alti circa 10 m
  }
  return { pts, nAt, split: tent ? pts.length - 1 : split, base, dIn, hIn: petals ? crest : crest - drop, top: crest + extra + (petals ? 14 : 0), out: Math.max(o + 12, ...pts.map(p => p.d + 1)) + (shell ? 16 : 0), rowAt, shift, shiftXZ, yFn, masts, arches, archQ };
}

const WAVE_ROW = 240; // punti della pianta della copertura ondulata
const PETAL_COLS = 480; // punti della pianta dei petali

/**
 * Copertura ondulata (stile Vélodrome): pianta molto più tonda degli spalti fuori (quasi un cerchio) e che segue il
 * campo verso l'apertura; alta sopra le curve e bassa sui lati lunghi. Fuori una fascia bianca verticale: sui lati
 * lunghi scende quasi a terra, sulle curve resta alta e lascia vedere i piani in cemento sotto (e al centro della curva
 * verso +x sale sopra l'ingresso principale). Sopra la fascia il bordo arrotondato e il tetto che sale verso l'apertura.
 * hAt(x, z, f) = quota del tetto (f = 0 sul bordo fuori, 1 sull'apertura); rowAt(d) = pianta a distanza d.
 */
const waveCache = new WeakMap(); // una volta per forma e scelte (la pianta costa un po')
function waveOf(shape, st) {
  const key = [st.facade, st.roofReach].join('|'), memo = waveCache.get(shape) || new Map();
  waveCache.set(shape, memo);
  if (!memo.has(key)) memo.set(key, waveBuild(shape, st));
  return memo.get(key);
}
/**
 * Linea della cima degli spalti sotto la copertura ondulata, per la direzione del punto (x, z) vista dal centro: quota
 * del muretto dietro l'ultima fila (h, le file in più comprese), distanza dal centro (r) e quanto ci sono spalti (w: 1
 * dove ci sono, 0 dove no, sfumato tra un tratto e l'altro). Il soffitto della copertura ci si appoggia sopra.
 */
function standLine(shape) {
  const K = 720, H = new Array(K).fill(null), Rr = new Array(K).fill(null), bin = (x, z) => ((Math.atan2(z, x) / (2 * Math.PI)) % 1 + 1) % 1 * K;
  for (const run of shape.runs) {
    const T = run.tiers[run.tiers.length - 1];
    run.pts.forEach((p, i) => {
      const e = run.ext ? run.ext[i] : 0, d = T.back + e * TREAD + WALL, x = p.x + p.mx * d, z = p.z + p.mz * d, k = Math.round(bin(x, z)) % K;
      const h = extWall(T, e) + 0.1;
      if (H[k] === null || h > H[k]) { H[k] = h; Rr[k] = Math.hypot(x, z); }
    });
  }
  const W = H.map(h => (h === null ? 0 : 1));
  // riempie i buchi (tra un punto e l'altro, o dove non ci sono spalti) passando dolcemente dai vicini
  const fill = (tab) => {
    const known = tab.map((v, k) => (v === null ? -1 : k)).filter(k => k >= 0), out = tab.slice();
    if (!known.length) return out.fill(0);
    for (let k = 0; k < K; k++) {
      if (tab[k] !== null) continue;
      let a = known[known.length - 1] - K, b = known[0] + K;
      for (const j of known) { if (j < k) a = j; else { b = j; break; } }
      const va = tab[(a + K) % K], vb = tab[b % K];
      out[k] = va + (vb - va) * (k - a) / ((b - a) || 1);
    }
    return out;
  };
  const h = fill(H), r = fill(Rr);
  // spalti: 1 vicino ai punti, 0 nei buchi larghi (curve staccate, ferro di cavallo)
  const w = W.map((_, k) => { let near = Infinity; for (let j = -24; j <= 24; j++) if (W[(k + j + K) % K]) near = Math.min(near, Math.abs(j)); return near <= 6 ? 1 : near >= 24 ? 0 : 1 - (near - 6) / 18; });
  const at = (tab) => (x, z) => { const f = bin(x, z), k = Math.floor(f) % K, t = f - Math.floor(f); return tab[k] * (1 - t) + tab[(k + 1) % K] * t; };
  return { h: at(h), r: at(r), w: at(w) };
}
function waveBuild(shape, st) {
  const T = shape.tiers[shape.tiers.length - 1], o = shape.outer;
  const base = st.facade === 'esplanade' ? ESPLANADE_H : 0;
  const hS = T.top + 4, hE = T.top + 15, dE = o + 3, dIn = Math.min(o - 8, Math.max(-14, 1 - reachOf_(st)));
  const endF = (x, z) => Math.cos(Math.atan2(Math.abs(z) / shape.b, Math.abs(x) / shape.a)) ** 2; // 1 sulle curve, 0 sui lati
  // bordo fuori della copertura: alto sulle curve, basso sui lati
  const hSide = hS, hEnd = hE, edge = (x, z) => hSide + (hEnd - hSide) * endF(x, z);
  const rise = (x, z) => 3.5 + 5.5 * endF(x, z);
  const hAt = (x, z, f) => edge(x, z) + rise(x, z) * (1 - (1 - f) ** 2);
  // ingresso principale al centro della curva verso +x: lì la fascia sale ancora e lascia il portale più alto
  const ENTRY_W = 26, entryF = (x, z) => (x > 0 ? Math.cos(Math.min(1, Math.abs(z) / (ENTRY_W * 1.2)) * Math.PI / 2) ** 2 : 0);
  const inEntry = (x, z) => x > 0 && Math.abs(z) < ENTRY_W / 2 && Math.abs(z) < Math.abs(x) * 0.6;
  // fascia: sui lati lunghi scende quasi a terra, sulle curve resta alta e sotto si vedono i piani in cemento
  const bandBottom = (x, z) => {
    const e = endF(x, z) ** 1.5;
    return (base + 2.2) * (1 - e) + (base + (hEnd - base) * 0.42) * e + 4 * entryF(x, z);
  };
  // pianta: rettangolare verso l'apertura, molto più tonda verso fuori; ripresa a passi uguali (spicchi regolari)
  // sulle curve la parte fuori della copertura (sopra il retro degli spalti e la fascia) si allarga verso fuori:
  // lì gli spalti salgono fino alla copertura (roofRows)
  const ROOM = 8, d0 = o - 6, push = (d, x, z) => ROOM * Math.min(1, Math.max(0, (d - d0) / (dE - d0))) ** 1.5 * endF(x, z) ** 2;
  const rows = new Map(), rowAt = (d) => {
    const key = d.toFixed(3);
    if (!rows.has(key)) {
      const w = Math.min(1, Math.max(0, (d - dIn) / (dE - dIn))) ** 1.3;
      const a = shellOutline(shape, d, WAVE_ROW * 4), b = roundOutline(shape, d, WAVE_ROW * 4);
      rows.set(key, evenOutline(a.map((p, i) => {
        const x = p[0] + (b[i][0] - p[0]) * w, z = p[1] + (b[i][1] - p[1]) * w, l = Math.hypot(x, z) || 1, k = push(d, x, z);
        return [x + x / l * k, z + z / l * k];
      }), WAVE_ROW));
    }
    return rows.get(key);
  };
  // quota del tetto nel punto (x, z) a distanza dWorld dal bordo degli spalti (tiene conto dell'allargamento)
  const roofAt = (x, z, dWorld) => {
    let d = dWorld;
    for (let k = 0; k < 5; k++) d = dWorld - push(d, x, z);
    return hAt(x, z, (d - dE + 1.2) / (dIn - dE + 1.2));
  };
  // quanto la pianta esterna esce oltre il bordo degli spalti spostato (per il pavimento e l'inquadratura)
  let out = dE;
  for (const [x, z] of rowAt(dE)) {
    let best = null, bd = Infinity;
    for (const q of shape.path) { const dd = (x - q.x) ** 2 + (z - q.z) ** 2; if (dd < bd) { bd = dd; best = q; } }
    out = Math.max(out, (x - best.x) * best.mx + (z - best.z) * best.mz);
  }
  const rimSide = hAt(0, shape.b, 1), rimEnd = hAt(shape.a, 0, 1);
  // distanza lungo la direzione (ux, uz), da (px, pz), fino alla fascia esterna
  const beyond = (px, pz, ux, uz) => {
    let best = 0, bp = Infinity;
    for (const [x, z] of rowAt(dE)) {
      const t = (x - px) * ux + (z - pz) * uz, perp = Math.abs((x - px) * uz - (z - pz) * ux);
      if (t > 0 && perp < bp) { bp = perp; best = t; }
    }
    return best;
  };
  return { dIn, dE, hSide, hEnd, base, edge, hAt, roofAt, rowAt, bandBottom, entryF, inEntry, ENTRY_W, rimSide, rimEnd, beyond, out: out + 1, top: rimEnd + 1 };
}

/**
 * Ingresso principale del Vélodrome, al centro della curva verso +x sotto la fascia che sale: indici in fila dei punti
 * del portale (ent), retro (back, la vetrata), fuori (outer, sotto la fascia) e quota sotto la fascia (bb) per ogni
 * punto, normale verso fuori di ogni punto (nrm); sulla fascia sopra il portale il posto del logo (face, lo, hi).
 */
const veloCache = new WeakMap();
function veloEntryOf(shape, st) {
  if (st.roof !== 'wave') return null;
  const key = [st.facade, st.roofReach].join('|'), memo = veloCache.get(shape) || new Map();
  veloCache.set(shape, memo);
  if (!memo.has(key)) {
    const V = waveOf(shape, st), N = WAVE_ROW;
    const outer = V.rowAt(V.dE - 0.7), bb = outer.map(([x, z]) => V.bandBottom(x, z)), entry = outer.map(([x, z]) => V.inEntry(x, z));
    const back = evenOutline(shellOutline(shape, shape.outer + 1.2, N * 4), N);
    // punti del portale in fila (il portale può stare a cavallo dell'inizio della pianta)
    const ent = [], s0 = entry.findIndex((on, i) => on && !entry[(i - 1 + N) % N]);
    if (s0 >= 0) for (let k = 0; k < N && entry[(s0 + k) % N]; k++) ent.push((s0 + k) % N);
    const nrm = back.map(([x, z], i) => { const l = Math.hypot(outer[i][0] - x, outer[i][1] - z) || 1; return [(outer[i][0] - x) / l, (outer[i][1] - z) / l]; });
    // fascia sopra il portale: il punto più vicino all'asse x+
    const F = V.rowAt(V.dE);
    let fi = 0;
    F.forEach(([x, z], i) => { if (x > 0 && Math.abs(z) < Math.abs(F[fi][1])) fi = i; });
    const face = F[fi];
    memo.set(key, ent.length > 1 ? { V, outer, bb, entry, back, ent, nrm, face, lo: V.bandBottom(...face), hi: V.edge(...face) - 1.2 } : { V, outer, bb, entry, back, ent: [] });
  }
  const E = memo.get(key);
  return E;
}

/**
 * Pianta tonda (superellisse vicina al cerchio) che contiene gli spalti a distanza d. pull: quanto il lato corto si
 * avvicina a quello lungo (1 = cerchio); n: esponente (2 = ellisse). Punti chiusi [x, z].
 */
function roundOutline(shape, d, N = 240, pull = 0.3, n = 2.3) {
  const pts = shape.path.map(p => [p.x + p.mx * d, p.z + p.mz * d]);
  const A = Math.max(...pts.map(p => Math.abs(p[0]))), B0 = Math.max(...pts.map(p => Math.abs(p[1])));
  const B = B0 + (A - B0) * pull;
  const k = Math.max(1, ...pts.map(([x, z]) => Math.abs(x / A) ** n + Math.abs(z / B) ** n)) ** (1 / n);
  const out = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N * Math.PI * 2, c = Math.cos(t), sn = Math.sin(t);
    out.push([k * A * Math.sign(c) * Math.abs(c) ** (2 / n), k * B * Math.sign(sn) * Math.abs(sn) ** (2 / n)]);
  }
  return out;
}

/**
 * Superficie tra file di punti [x, y, z] (tutte con lo stesso numero di punti): u = posizione lungo la fila (cells
 * ripetizioni sul giro), v = metri lungo ogni colonna / vScale. La faccia di sopra guarda in alto.
 */
function sweepRows(THREE, rows, cells, vScale) {
  const pos = [], uv = [], idx = [], C = rows[0].length, vs = new Array(C).fill(0);
  rows.forEach((row, j) => {
    const us = [0];
    for (let i = 1; i < C; i++) us.push(us[i - 1] + Math.hypot(row[i][0] - row[i - 1][0], row[i][2] - row[i - 1][2]));
    const len = us[C - 1] || 1;
    row.forEach((p, i) => {
      if (j) vs[i] += Math.hypot(p[0] - rows[j - 1][i][0], p[1] - rows[j - 1][i][1], p[2] - rows[j - 1][i][2]) / vScale;
      pos.push(...p); uv.push(us[i] / len * cells, vs[i]);
    });
  });
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < C - 1; i++) { const a = j * C + i, b = a + C; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // a metà della superficie la normale deve puntare in alto: se no gira i triangoli
  if (rows.length > 2 && g.getAttribute('normal').getY(Math.floor(rows.length / 2) * C + Math.floor(C / 4)) < 0) {
    const ix = g.getIndex().array;
    for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; }
    g.computeVertexNormals();
  }
  return g;
}

/** Fascia esterna della copertura ondulata: bianca liscia, con le giunture verticali appena visibili. */
function waveBandCanvas() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 8;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f5f7f9'; ctx.fillRect(0, 0, 64, 8);
  ctx.fillStyle = '#d5dade'; ctx.fillRect(0, 0, 1.5, 8);
  return c;
}

/** Quota degli spalti (con il muro in cima) alla distanza d dal bordo: le travi sotto le coperture restano sopra. */
function standTopAt(shape, d) {
  let h = 0;
  for (const t of shape.tiers) if (d >= t.D - 0.5 && d <= t.back + WALL + 0.5) h = Math.max(h, Math.min(t.top + 2.2, t.H + Math.max(0, d - t.D) / TREAD * t.R + 1.2));
  return h;
}

/**
 * Cupola a raggiera (stile Samara): pianta ellittica più rotonda e molto più larga degli spalti, superficie liscia e
 * bassa che sale fino a una piccola apertura con l'anello in rilievo; alla base una corona di grandi denti triangolari.
 * Profilo (d, h) assoluto; rowAt(d) dà l'ellisse a quella distanza dal bordo degli spalti.
 */
function domeOf(shape, st) {
  const T = shape.tiers[shape.tiers.length - 1], o = shape.outer;
  const hb = 15, top = T.top + 15, dOut = o + 24, dIn = Math.min(o - 10, Math.max(-20, -10 - reachOf_(st)));
  // cupola: ripida al bordo e piatta in cima (passa sopra il muro in cima agli spalti)
  const pts = [], n = 22;
  for (let i = 0; i <= n; i++) { const f = i / n; pts.push({ d: dOut + (dIn - dOut) * f, h: hb + (top - hb) * Math.sqrt(1 - (1 - f) ** 2) }); }
  const rows = new Map(), rowAt = (d) => { const key = d.toFixed(3); if (!rows.has(key)) rows.set(key, domeOutline(shape, d)); return rows.get(key); };
  return { pts, dIn, dOut, hb, top, rowAt, out: dOut + 3, hIn: top };
}

/**
 * Corona di vele piegate: membrana bianca a zig-zag tutto intorno. Le creste vanno dall'anello in cima (fuori, il punto
 * più alto) al bordo verso il campo; le valli partono basse fuori, in cima alle colonne inclinate, salgono sopra il muro
 * e finiscono sul bordo verso il campo più indietro e più in basso (i denti). Da fuori le vele sono triangoli con la
 * punta in giù sulle colonne. Linee (d, h) dall'esterno verso il campo; rowAt(d) dà la pianta (superellisse).
 */
/** Pianta chiusa (punti [x, z], l'ultimo uguale al primo) ripresa in N tratti uguali lungo il giro. */
function evenOutline(dense, N) {
  const cum = [0];
  for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const out = [], total = cum[cum.length - 1];
  let j = 1;
  for (let i = 0; i <= N; i++) {
    const L = i / N * total;
    while (j < dense.length - 1 && cum[j] < L) j++;
    const f = (L - cum[j - 1]) / ((cum[j] - cum[j - 1]) || 1), a = dense[j - 1], b = dense[j];
    out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  return out;
}

const CROWN_FOLDS = 44, CROWN_ROW = 264; // pieghe e punti della pianta: sei punti per piega
function crownOf(shape, st) {
  const T = shape.tiers[shape.tiers.length - 1], o = shape.outer;
  // colonne: a terra fuori dal muro (sulla spianata, se c'è, appena fuori dal muro)
  const esp = st.facade === 'esplanade', base = esp ? ESPLANADE_H : 0, dFoot = esp ? o + 1.2 : footOf(shape, st) + 0.5;
  const hR = T.top + 11, dV = dFoot + 4, dR = dV + 6, hV = base + (hR - base) * 0.46;
  const dIn = Math.min(o - 12, Math.max(-14, T.D - 2 - reachOf_(st))), hIn = hR - 3.5;
  const ridge = [{ d: dR, h: hR }, { d: o - 1, h: hR - 0.6 }, { d: dIn, h: hIn }];
  const valley = [{ d: dV, h: hV }, { d: o + 0.6, h: T.top + 4.2 }, { d: o - 3, h: T.top + 6 }, { d: Math.min(dIn + 6, o - 4), h: hIn - 4 }];
  for (const line of [ridge, valley]) {
    line.len = [0];
    for (let j = 1; j < line.length; j++) line.len.push(line.len[j - 1] + Math.hypot(line[j].d - line[j - 1].d, line[j].h - line[j - 1].h));
  }
  // punto a frazione t (0 fuori, 1 verso il campo) lungo una linea
  const at = (line, t) => {
    const L = t * line.len[line.length - 1];
    let j = 1;
    while (j < line.length - 1 && line.len[j] < L) j++;
    const f = (L - line.len[j - 1]) / ((line.len[j] - line.len[j - 1]) || 1);
    return { d: line[j - 1].d + (line[j].d - line[j - 1].d) * f, h: line[j - 1].h + (line[j].h - line[j - 1].h) * f };
  };
  // quota di una linea alla distanza d (le linee vanno verso il campo: d scende)
  const hAt = (line, d) => {
    if (d >= line[0].d) return line[0].h;
    for (let j = 1; j < line.length; j++) if (line[j].d <= d) { const a = line[j - 1], b = line[j]; return a.h + (b.h - a.h) * (a.d - d) / (a.d - b.d); }
    return line[line.length - 1].h;
  };
  // pianta: verso il campo segue gli spalti, da sopra il muro in fuori è quasi un cerchio; ripresa a passi uguali
  // lungo il giro (tutte le vele larghe uguali)
  const rows = new Map(), rowAt = (d) => {
    const key = d.toFixed(3);
    if (!rows.has(key)) {
      const w = Math.min(1, Math.max(0, (d - dIn) / (o - dIn))) ** 1.2;
      const a = shellOutline(shape, d, CROWN_ROW * 4), b = roundOutline(shape, d, CROWN_ROW * 4, 0.5, 2.1);
      rows.set(key, evenOutline(a.map((p, i) => [p[0] + (b[i][0] - p[0]) * w, p[1] + (b[i][1] - p[1]) * w]), CROWN_ROW));
    }
    return rows.get(key);
  };
  // quanto la pianta esterna esce oltre il bordo degli spalti spostato (per il pavimento e l'inquadratura)
  let out = dR + 2;
  for (const [x, z] of rowAt(dR)) {
    let best = null, bd = Infinity;
    for (const q of shape.path) { const dd = (x - q.x) ** 2 + (z - q.z) ** 2; if (dd < bd) { bd = dd; best = q; } }
    out = Math.max(out, (x - best.x) * best.mx + (z - best.z) * best.mz + 2);
  }
  return { ridge, valley, at, hAt, rowAt, o, base, dFoot, dV, hV, dR, hR, dIn, hIn, out };
}

/** Telo della corona: chiaro al centro di ogni falda, più scuro verso le pieghe, con due cuciture. */
function crownMembraneCanvas() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 16;
  const ctx = c.getContext('2d'), g = ctx.createLinearGradient(0, 0, 256, 0);
  g.addColorStop(0, '#c2c9d0'); g.addColorStop(0.15, '#eceff2'); g.addColorStop(0.5, '#ffffff'); g.addColorStop(0.85, '#eceff2'); g.addColorStop(1, '#c2c9d0');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 16);
  for (const x of [85, 170]) {
    const sg = ctx.createLinearGradient(x - 3, 0, x + 3, 0);
    sg.addColorStop(0, 'rgba(120,130,140,0)'); sg.addColorStop(0.5, 'rgba(120,130,140,0.3)'); sg.addColorStop(1, 'rgba(120,130,140,0)');
    ctx.fillStyle = sg; ctx.fillRect(x - 3, 0, 6, 16);
  }
  return c;
}

/** Ellisse (pianta della cupola) a distanza d dal bordo degli spalti: più rotonda degli spalti, li contiene tutti. */
function domeOutline(shape, d, N = 240) {
  const pts = shape.path.map(p => [p.x + p.mx * d, p.z + p.mz * d]);
  const A = Math.max(...pts.map(p => Math.abs(p[0]))), B0 = Math.max(...pts.map(p => Math.abs(p[1])));
  const B = B0 + (A - B0) * 0.4;
  const k = Math.sqrt(Math.max(1, ...pts.map(([x, z]) => (x / A) ** 2 + (z / B) ** 2)));
  const out = [];
  for (let i = 0; i <= N; i++) { const t = i / N * Math.PI * 2; out.push([k * A * Math.cos(t), k * B * Math.sin(t)]); }
  return out;
}

/**
 * Superficie che gira intorno con il profilo `prof`, con le coordinate per la texture allineate per colonna
 * (u = colonna / colonne * K): le linee a raggiera restano dritte da una riga all'altra.
 */
function sweepGrid(THREE, rowAt, prof, K, vScale) {
  const pos = [], uv = [], idx = [];
  let v = 0, cols = 0;
  prof.forEach((p, j) => {
    if (j) v += Math.hypot(p.d - prof[j - 1].d, p.h - prof[j - 1].h) / vScale;
    const row = rowAt(p.d);
    cols = row.length;
    row.forEach(([x, z], i) => { pos.push(x, p.h, z); uv.push(i / (cols - 1) * K, v); });
  });
  for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < cols - 1; i++) { const a = j * cols + i, b = a + cols; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * Lamiera della cupola (un settore della raggiera per ripetizione, 9 m lungo il profilo): lastre aggraffate con le
 * nervature in rilievo che convergono verso l'apertura, il costolone più largo tra un settore e l'altro, i giunti di
 * testa delle lastre, toni appena diversi da una lastra all'altra e qualche colatura chiara.
 */
let domeMetalCache = null;
function domeMetalTexture() {
  if (domeMetalCache) return domeMetalCache;
  const sm = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  const W = 512, H = 128, SEAMS = 16;
  domeMetalCache = bakeTexture(W, H, 24, 9, 0.05, (x, y) => {
    const f = x / W, s = f * SEAMS, k = Math.floor(s), q = s - k, row = Math.floor(y / H * 3);
    // costolone tra i settori (bordo della ripetizione) e nervature delle lastre
    const rib = 1 - sm(0.006, 0.018, Math.min(f, 1 - f)), seam = 1 - sm(0.012, 0.05, Math.min(q, 1 - q));
    const lap = 1 - sm(0.004, 0.012, Math.min((y / H * 3) % 1, 1 - (y / H * 3) % 1));
    const tone = 0.95 + 0.04 * cellRnd(k, row, 91) + 0.025 * (grain(x, y, 32, W, H, 92) - 0.5);
    // la nervatura prende la luce da un lato e fa ombra dall'altro
    const side = seam > 0 ? (q < 0.5 ? 1.05 : 0.9) : 1;
    const v = 244 * tone * side * (1 - 0.1 * lap) * (rib > 0 ? 0.88 + 0.12 * (1 - rib) : 1);
    return [Math.min(255, v), Math.max(seam * 0.6, rib)];
  });
  return domeMetalCache;
}

/**
 * Soffitto sotto la cupola: pannelli chiari 3 x 1,5 m con le fughe scure e i fori delle bocchette (una ripetizione =
 * 12 x 6 m); il traliccio d'acciaio sotto è fatto di travi vere.
 */
let domeSoffitCache = null;
function domeSoffitTexture() {
  if (domeSoffitCache) return domeSoffitCache;
  const sm = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  domeSoffitCache = bakeTexture(256, 128, 12, 6, 0.01, (x, y) => {
    const mx = x / 256 * 12, my = y / 128 * 6, px = mx % 3, py = my % 1.5, edge = Math.min(px, 3 - px, py, 1.5 - py);
    const joint = 1 - sm(0.02, 0.05, edge), v = cellRnd(Math.floor(mx / 3), Math.floor(my / 1.5), 93);
    const vent = Math.hypot(px - 1.5, py - 0.75) < 0.12 ? 0.55 : 1;
    return [Math.min(255, (196 + 22 * v) * vent * (1 - 0.45 * joint)), 1 - joint];
  });
  return domeSoffitCache;
}

/**
 * Petali (stile Al Janoub). Coordinate sul guscio: tau = giro (0 al centro della curva verso +x, 0.25 al centro del lato
 * verso +z...), t = da 0 in basso a 1 sull'apertura. In basso (t < PB) le fasce di pieghe orizzontali tutto intorno;
 * sopra, in ogni quarto, un grande petalo con le pieghe a ventaglio che partono dal centro della curva (a metà
 * altezza, PF) e si aprono verso il lato lungo; al centro dei lati lunghi, sotto l'apertura, la "lingua" a V (punta a
 * PV, larga PVW quarti sull'apertura) con le pieghe che partono dalla punta. Giunture scure tra un petalo e l'altro.
 */
const PB = 0.1, PF = 0.24, PV = 0.2, PVW = 0.36, PLQ = 1.6;
/**
 * Quanto il guscio vicino all'apertura rientra verso il centro (m): molto al centro dei lati lunghi (le lingue chiudono
 * l'apertura), poco sulle curve.
 */
const PULL = 19;
const petalPull = (tau, t) => PULL * Math.min(1, Math.max(0, (t - 0.5) / 0.5)) ** 1.6 * (0.18 + 0.82 * Math.sin(2 * Math.PI * tau) ** 2);
/** Punto (x, z) del guscio spostato verso il centro di petalPull. */
const pulled = (x, z, tau, t) => { const l = Math.hypot(x, z) || 1, k = Math.max(0.2, 1 - petalPull(tau, t) / l); return [x * k, z * k]; };
/** Quanto si gonfia il guscio verso fuori (m): zero sulle giunture, di più al centro di ogni petalo (lobi). */
function petalBulge(tau, t) {
  if (t < PB) return 0.5 * Math.sin(Math.PI * t / PB) ** 2;
  const a = tau * 4, f = a - Math.floor(a), phi = Math.floor(a) % 2 ? 1 - f : f;
  const up = Math.sin(Math.PI * Math.min(1, (t - PB) / (1 - PB))) ** 0.5, vw = t > PV ? (t - PV) / (1 - PV) * PVW : 0;
  if (1 - phi < vw) return 1.3 * Math.sin(Math.PI * (1 - phi) / vw) ** 0.6 * up;
  return 2.4 * Math.sin(Math.PI * Math.min(1, phi / (1 - vw))) ** 0.55 * up;
}
/** Onda del guscio verso l'apertura (m): sale sulle curve e scende al centro dei lati lunghi (dove cade la lingua). */
const PRISE = 4.5;
const petalRise = (tau, t) => PRISE * Math.cos(4 * Math.PI * tau) * Math.min(1, Math.max(0, (t - 0.3) / 0.7)) ** 1.5;
/** Disegno delle pieghe dei petali nel materiale (attributo aPetal = [tau, t]): fuori il guscio, sotto le nervature. */
function petalShader(mat, under) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute vec2 aPetal;\nvarying vec2 vPetal;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vPetal = aPetal;');
    const body = under ? `
  // sotto: pannelli bruno scuri (le centine bianche sono geometria) con le giunture appena più chiare, e la fascia bianca
  // lungo il bordo dell'apertura
  float rf = abs(fract(vPetal.x * 216.0) - 0.5) * 2.0, rw = fwidth(vPetal.x * 216.0);
  float joint = smoothstep(1.0 - max(0.06, rw * 1.5), 1.0, rf) * (1.0 - clamp(rw - 0.4, 0.0, 1.0)) * 0.25;
  float rim = smoothstep(0.955, 0.975, vPetal.y);
  float pShade = 1.0 + 1.5 * joint + 3.0 * rim;
  diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(0.6, 0.56, 0.52), joint), vec3(0.88), rim);` : `
  float tau = vPetal.x, t = vPetal.y, seam = 0.0, r;
  if (t < ${PB.toFixed(3)}) r = t / ${PB.toFixed(3)} * 6.0;
  else {
    float a = tau * 4.0, f = fract(a), phi = mod(floor(a), 2.0) > 0.5 ? 1.0 - f : f, dl = 1.0 - phi;
    float vw = t > ${PV.toFixed(3)} ? (t - ${PV.toFixed(3)}) / ${(1 - PV).toFixed(3)} * ${PVW.toFixed(3)} : 0.0;
    if (dl < vw) {
      seam = 1.0 - smoothstep(0.0, 0.01, vw - dl);
      r = atan(dl * ${PLQ.toFixed(2)}, t - ${PV.toFixed(3)}) * 9.5;
    } else {
      seam = max(1.0 - smoothstep(0.0, 0.006, phi), t < ${PV.toFixed(3)} ? 1.0 - smoothstep(0.0, 0.006, dl) : 1.0 - smoothstep(0.0, 0.01, dl - vw));
      r = atan(t - ${PF.toFixed(3)}, phi * ${PLQ.toFixed(2)}) * 9.0;
    }
  }
  // piega: una faccia che prende la luce, l'altra in ombra, il solco tra le due
  float sp = fract(r), w = fwidth(r);
  // lamiera a pieghe opaca: faccia bianca larga, faccia in ombra stretta e un filo scuro sullo spigolo
  float lit = 1.0 - smoothstep(0.5, 0.68, sp), shadow = smoothstep(0.5, 0.68, sp) * (1.0 - smoothstep(0.9, 1.0, sp));
  float pleat = lit * mix(0.95, 1.04, sp / 0.6) + shadow * mix(0.74, 0.86, (sp - 0.6) / 0.4);
  float groove = 1.0 - smoothstep(0.0, 0.04, min(sp, 1.0 - sp));
  float pShade = mix(pleat * (1.0 - 0.05 * groove), 0.97, clamp((w - 0.35) * 1.6, 0.0, 1.0)) * (1.0 - 0.12 * seam);
  pShade = mix(1.0, pShade, 0.5); // il chiaroscuro vero lo fa soprattutto il rilievo (sotto): niente righe nere disegnate
  diffuseColor.rgb *= pShade;`;
    // rilievo: ogni piega è un dente (sale piano, scende ripida) alto PA metri; la normale segue la pendenza
    const relief = under ? '' : `
  {
    vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), nN = normal;
    vec3 R1 = cross(sy, nN), R2 = cross(nN, sx);
    float fDet = dot(sx, R1), fade = 1.0 - clamp((w - 0.6) * 1.3, 0.0, 1.0);
    // piega a spigolo vivo (come la carta piegata): faccia dritta che sale fino al colmo a punta (a 0,55), faccia dritta
    // che scende nel solco a punta; alta 1 m, così una faccia prende la luce e l'altra resta in ombra
    float slope = (sp < 0.55 ? 1.0 / 0.55 : -1.0 / 0.45) * 1.8 * fade * (1.0 - seam);
    vec2 dH = slope * vec2(dFdx(r), dFdy(r));
    normal = normalize(abs(fDet) * nN - sign(fDet) * (dH.x * R1 + dH.y * R2));
  }`;
    sh.fragmentShader = 'varying vec2 vPetal;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>' + body)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + relief)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= pShade;');
  };
  mat.customProgramCacheKey = () => (under ? 'petals-under' : 'petals');
}

/**
 * Guscio dei petali sulle file del profilo (S.pts, S.rowAt): gonfio al centro dei petali, con le coordinate aPetal per
 * il disegno delle pieghe; le giunture scure (travi sottili) vanno in seamsOut.
 */
function petalsGeometry(THREE, S, seamsOut, ribsOut) {
  const rows = S.pts.length, pos = [], ap = [], idx = [], L = [0];
  // t misurata lungo il profilo (da terra all'apertura): la V e i ventagli cadono sul fianco come nella realtà
  for (let j = 1; j < rows; j++) L.push(L[j - 1] + Math.hypot(S.pts[j].d - S.pts[j - 1].d, S.pts[j].h - S.pts[j - 1].h));
  const T = L.map(l => l / L[rows - 1]);
  let N = 0;
  const lift = (x, z, y, b) => { const l = Math.hypot(x, z) || 1; return [x + x / l * b, y + b * 0.3, z + z / l * b]; };
  S.pts.forEach((p, j) => {
    const row = S.rowAt(p.d), t = T[j];
    N = row.length - 1;
    row.forEach(([x0, z0], i) => { const tau = i / N, [x, z] = pulled(x0, z0, tau, t); pos.push(...lift(x, z, p.h + petalRise(tau, t), petalBulge(tau, t))); ap.push(tau, t); });
  });
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  // giunture: centro delle curve (sopra le fasce), centro dei lati lunghi (fino alla punta della V), bordi della lingua
  const at = (j, tau) => {
    const row = S.rowAt(S.pts[j].d), f = (((tau % 1) + 1) % 1) * N, i = Math.floor(f), k = f - i, A = row[i], B = row[Math.min(N, i + 1)];
    const [x, z] = pulled(A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, tau, T[j]);
    return lift(x, z, S.pts[j].h + petalRise(tau, T[j]) + 0.08, 0);
  };
  const line = (tauOf, j0, j1) => { for (let j = j0; j < j1; j++) { const a = tauOf(j), b = tauOf(j + 1); if (a !== null && b !== null) beam(seamsOut, ...at(j, a), ...at(j + 1, b), 0.32); } };
  const jB = T.findIndex(t => t >= PB), jV = T.findIndex(t => t >= PV), vwAt = (j) => Math.max(0, (T[j] - PV) / (1 - PV)) * PVW;
  for (const c of [0, 0.5]) line(() => c, jB, rows - 1);
  for (const c of [0.25, 0.75]) {
    line(() => c, jB, jV);
    for (const sg of [-1, 1]) line((j) => c + sg * vwAt(j) / 4, jV, rows - 1);
  }
  // centine bianche sotto il guscio (come all'Al Janoub): larghe e piatte, una ogni ~5 m sul bordo dell'apertura, dal
  // piano terra fino all'apertura, appena sotto la pelle
  if (ribsOut) {
    const P = (j, i) => { const k = (j * (N + 1) + i) * 3, x = pos[k], z = pos[k + 2], l = Math.hypot(x, z) || 1; return [x - x / l * 0.7, pos[k + 1] - 0.55, z - z / l * 0.7]; };
    const jR = T.findIndex(t => t >= PB * 0.5);
    for (let i = 0; i < N; i += Math.max(1, Math.round(N / 72))) {
      for (let j = jR; j < rows - 1; j++) {
        const a = P(j, i), b = P(j + 1, i), q = P(j, (i + 1) % N), tx = q[0] - a[0], tz = q[2] - a[2], tl = Math.hypot(tx, tz) || 1;
        // lama: larga 1,1 m lungo il giro, spessa 0,35
        slab(ribsOut, ...a, ...b, tx / tl, tz / tl, 1.1, 0.35);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aPetal', new THREE.Float32BufferAttribute(ap, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * Pianta dell'involucro a distanza d dal bordo degli spalti: un ovale "smussato" (superellisse, tra l'ellisse e il
 * rettangolo arrotondato) il più tondo possibile che contiene ancora gli spalti a quella distanza. Punti chiusi [x, z].
 */
function shellOutline(shape, d, N = 240, nMin = 2.4, force = false, tip = 0) {
  const pts = shape.path.map(p => [p.x + p.mx * d, p.z + p.mz * d]);
  const A = Math.max(...pts.map(p => Math.abs(p[0]))), B = Math.max(...pts.map(p => Math.abs(p[1])));
  if (tip > 0) {
    // ovale a punta sulle x (a limone, solo verso le estremità): larghezza (1 - |u|^n)^(1/n)·(1 - u⁴)^tip; la misura più
    // piccola che contiene gli spalti si cerca per tentativi
    const w = (u) => (u >= 1 ? 0 : Math.max(0, 1 - u ** nMin) ** (1 / nMin) * (1 - u ** 4) ** tip);
    const fits = (k) => pts.every(([x, z]) => Math.abs(z) <= k * B * w(Math.abs(x) / (k * A)) + 1e-6);
    let lo = 1, hi = 1.6;
    while (!fits(hi)) hi *= 1.2;
    for (let it = 0; it < 22; it++) { const mid = (lo + hi) / 2; if (fits(mid)) hi = mid; else lo = mid; }
    const out = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N * Math.PI * 2, c = Math.cos(t), sn = Math.sin(t), x = hi * A * Math.sign(c) * Math.abs(c) ** (2 / nMin);
      const u = Math.abs(x) / (hi * A);
      out.push([x, hi * B * Math.sign(sn) * Math.abs(sn) ** (2 / nMin) * (1 - u ** 4) ** tip]);
    }
    return out;
  }
  const worst = (n) => Math.max(...pts.map(([x, z]) => Math.abs(x / A) ** n + Math.abs(z / B) ** n));
  let n = nMin, scale = 1;
  if (force) scale = Math.max(1, worst(n)) ** (1 / n);             // esponente scelto (petali): ovale che contiene gli spalti
  else if (worst(4) > 1) { n = 4; scale = worst(4) ** (1 / 4); }      // forme squadrate: rettangolo arrotondato un po' più grande
  else if (worst(n) > 1) {
    let lo = n, hi = 4;
    for (let it = 0; it < 18; it++) { const mid = (lo + hi) / 2; if (worst(mid) > 1) lo = mid; else hi = mid; }
    n = hi;
  }
  const out = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N * Math.PI * 2, c = Math.cos(t), sn = Math.sin(t);
    out.push([scale * A * Math.sign(c) * Math.abs(c) ** (2 / n), scale * B * Math.sign(sn) * Math.abs(sn) ** (2 / n)]);
  }
  return out;
}

/**
 * Travi rosse (stile San Siro): quattro torri sulle diagonali, appena fuori dall'esterno, e quattro travi reticolari
 * che passano sopra le torri (x = ±X e z = ±Z), sopra il tetto, e continuano a sbalzo per GIRDER_L metri.
 */
function girdersOf(shape, st) {
  const R = roofOf(shape, st.roof, reachOf_(st)), foot = footOf(shape, st);
  // distanza dal centro dell'angolo, lungo la diagonale, del punto più esterno dell'esterno (angolo vivo: √2 volte)
  const diag = (shape.r > 0 ? shape.r + foot : foot * Math.SQRT2) + CORNER_R + 1;
  // le due travi si incrociano sulla torre, che sale più in alto di loro
  const X = shape.a - shape.r + diag / Math.SQRT2, Z = shape.b - shape.r + diag / Math.SQRT2;
  const y0 = R.h(R.dIn) + 2, top = y0 + GIRDER_H;
  return { X, Z, y0, top, towerTop: top + TOWER_OVER, towers: [[X, Z], [-X, Z], [-X, -Z], [X, -Z]] };
}

/** Fin dove arrivano le parti esterne (distanza dal bordo, altezza, estensione): per inquadratura, ombre e pavimento. */
function reachOf(shape, st) {
  const r = reachBase(shape, st), A = archOf(shape, st);
  if (A) { r.h = Math.max(r.h, A.top + 6); r.x = Math.max(r.x, A.X + 10); r.z = Math.max(r.z, A.zMax + 10); }
  if (st.roof === 'retract') { const T = retractOf(shape, st); r.h = Math.max(r.h, T.top + 10); r.x = Math.max(r.x, T.xc + 6); r.z = Math.max(r.z, T.Zt + 6); }
  return r;
}

/**
 * Arco sopra lo stadio (come a Wembley): da un piede all'altro oltre le curve (lungo x), alto almeno 2,5 volte lo
 * stadio e, inclinato, piegato di 22° verso la tribuna −z (così regge quel lato del tetto). at(s) = punto dell'asse
 * per s da −1 a 1; top = quota della cima, zMax = quanto sporge verso −z.
 */
const ARCH_TUBE = 3.7, ARCH_LEAN = 22 * Math.PI / 180, ARCH_RINGS = 41; // raggio del tubo reticolare, inclinazione, anelli
function archOf(shape, st) {
  if (!st.arch || st.arch === 'none') return null;
  const R = roofParts(st).map(P => reachBase(shape, P)), base = Math.max(...R.map(r => r.d)), high = Math.max(...R.map(r => r.h));
  const lean = st.arch === 'lean' ? ARCH_LEAN : 0, c = Math.cos(lean), sn = Math.sin(lean);
  // l'arco passa sempre sopra la copertura: dove scende verso i piedi (sopra le curve e il loro tetto) deve restare
  // almeno 8 m più alto della cosa più alta dello stadio, altrimenti i piedi vanno più lontani
  const out = shape.a + base, clear = high + 8;
  let X = out + 12, H = 0;
  for (let k = 0; k < 40; k++) {
    H = Math.max(0.84 * X, 2.5 * high / c);
    const need = out / Math.sqrt(Math.max(0.04, 1 - clear / (H * c)));
    if (X >= need - 0.01) break;
    X = need;
  }
  return { X, H, lean, top: H * c, zMax: H * sn, at: (s) => { const r = H * (1 - s * s); return [X * s, r * c, -r * sn]; } };
}

/** Come reachOf, senza l'arco. */
function reachBase(shape, st) {
  const foot = footOf(shape, st);
  let d = foot + 0.5, h = shape.height, x = 0, z = 0;
  if (SHELLISH.includes(st.roof)) { const S = shellOf(shape, st); d = Math.max(d, S.out + 1); h = Math.max(h, S.top + 1); }
  else if (st.roof === 'wave') {
    const V = waveOf(shape, st), VE = veloEntryOf(shape, st);
    d = Math.max(d, V.out + 1);
    h = Math.max(h, V.top + 1);
    // piazzetta davanti all'ingresso del Vélodrome
    if (VE && VE.ent.length > 1) { const c = VE.ent[Math.floor(VE.ent.length / 2)]; d = Math.max(d, shape.outer + 1.2 + Math.hypot(VE.outer[c][0] - VE.back[c][0], VE.outer[c][1] - VE.back[c][1]) + 19); }
  }
  else if (st.roof === 'dome') { const D = domeOf(shape, st); d = Math.max(d, D.out + 1); h = Math.max(h, D.top + 3); }
  else if (st.roof === 'crown') { const C = crownOf(shape, st); d = Math.max(d, C.out + 1); h = Math.max(h, C.hR + 2); }
  else if (st.roof === 'blades') { const L = bladesOf(shape, st); d = Math.max(d, L.out + 1); h = Math.max(h, L.top + 1); }
  else if (st.roof !== 'none') { const R = roofOf(shape, st.roof, reachOf_(st)); d = Math.max(d, st.roof === 'truss' ? pylonDist(R) + 2.5 : R.dOut); h = Math.max(R.h(R.dIn), st.roof === 'truss' ? pylonHeight(R) : 0) + 1; }
  if (st.ramps) d = Math.max(d, foot + RAMP_R * 2);
  if (st.ramps && WRAP_ROOFS.includes(st.roof)) d += RAMP_R * 2 + 1; // le torri stanno fuori dall'involucro
  if (isClad(st.facade)) d = Math.max(d, foot + 12); // torri d'angolo, pensilina e gradini dell'ingresso
  if (st.facade === 'arena') d = Math.max(d, shape.outer + 16); // cubo e torri cilindriche
  if (isStands(st.roof)) { const R = roofOf(shape, 'stands', reachOf_(st)); d = Math.max(d, R.dOut + STANDS_MAST_OUT + 10); h = Math.max(h, R.h(R.dIn) + 18); }
  if (st.roof === 'girders') {
    const G = girdersOf(shape, st);
    d = Math.max(d, foot + CORNER_R * 2 + 2);
    h = Math.max(h, G.towerTop + 8);
    x = G.X + CORNER_R + 3 + GIRDER_L + 2; z = G.Z + CORNER_R + 3 + GIRDER_L + 2;
  } else if (lightsOf(st) === 'towers') { d = Math.max(d, towerDist(shape, st) + 6); h = towerHeight(shape, st) + 6; }
  if (st.screen !== 'none' && st.roof === 'none') h = Math.max(h, screenOf(shape, st).y + (st.screen === 'ends' ? ENDS_H : SCREEN_H) + 1);
  if (st.roof === 'dragon') {
    const D = dragonOf(shape, st);
    d = Math.max(d, D.out + 1); h = Math.max(h, D.hC + 3);
    if (hasDragonTail(shape, st)) for (const p of dragonTail(shape).pts) { x = Math.max(x, Math.abs(p.x) + D.out + 4); z = Math.max(z, Math.abs(p.z) + D.out + 4); }
  }
  for (const e of entrancesOf(shape, st)) { d = Math.max(d, e.d + e.g.depth + 14); h = Math.max(h, e.g.TH ? e.g.TH + 10 : e.H + 6, e.g.logo.v + e.g.logo.s / 2 + 1); }
  return { d: d + 1.5, h, x, z };
}

/* ------------------------------------------------------- maxischermo e scritte */
const SCREEN_H = 4.2, SCREEN_PANEL = SCREEN_H * 8; // anello: alto 4,2 m, la tela (1024 x 128) copre 33,6 m
const ENDS_W = 26, ENDS_H = 7;                       // schermi sopra le curve

/**
 * Dove sta il maxischermo: distanza dal bordo degli spalti (ds) e quota. Con la copertura è appeso sotto il bordo
 * del tetto (y = lato alto, roofY = sotto del tetto per i tiranti), senza copertura poggia sul muro in cima agli spalti (y = lato basso).
 */
function screenOf(shape, st) {
  const T = shape.tiers[shape.tiers.length - 1];
  if (st.roof === 'blades') {
    // sotto il bordo dell'apertura del tetto a lame
    const L = bladesOf(shape, st), ds = L.dIn + 2.2;
    return { ds, hang: true, y: L.hIn - 2.4, roofY: L.hIn - 1 };
  }
  if (st.roof === 'wave') {
    // sotto il bordo dell'apertura: l'anello alla quota più bassa (sui lati lunghi), gli schermi delle curve più in alto
    const V = waveOf(shape, st), ds = V.dIn + 1.5;
    if (st.screen === 'ends') return { ds, hang: true, y: V.rimEnd - 5, roofY: V.rimEnd - 1.2 };
    return { ds, hang: true, y: V.rimSide - 4.4, roofY: V.rimSide - 1.2 };
  }
  if (st.roof === 'dome') {
    const D = domeOf(shape, st), ds = Math.max(D.dIn + 3, T.D + 2);
    return { ds, hang: true, y: D.top - 6, roofY: D.top - 1 };
  }
  if (st.roof === 'crown') {
    // appeso sotto le valli (la parte più bassa della corona)
    const C = crownOf(shape, st), ds = Math.max(C.dIn + 3, T.D + 2), roofY = C.hAt(C.valley, ds);
    return { ds, hang: true, y: roofY - 1.2, roofY };
  }
  if (SHELLISH.includes(st.roof)) {
    const S = shellOf(shape, st), ds = S.dIn + 3;
    let hr = S.hIn;
    for (let j = 1; j < S.pts.length; j++) {
      const a = S.pts[j - 1], b = S.pts[j];
      if ((a.d - ds) * (b.d - ds) <= 0 && a.d !== b.d) hr = Math.max(hr, a.h + (b.h - a.h) * (ds - a.d) / (b.d - a.d));
    }
    return { ds, hang: true, y: hr - 2.4, roofY: hr };
  }
  if (st.roof !== 'none') {
    const R = roofOf(shape, st.roof, reachOf_(st)), ds = R.dIn + 0.9, ribbed = st.roof === 'truss' || st.roof === 'girders';
    // tetto per tribuna: sotto la fascia con la riga colorata
    return { ds, hang: true, y: R.h(R.dIn) - (isStands(st.roof) ? STANDS_FASCIA + 0.8 : 3.2), roofY: R.h(ds) - (ribbed ? R.depth(ds) : 0.4) };
  }
  return { ds: T.back + WALL / 2, hang: false, y: T.top + 2.2 };
}

/** Tela dei cartelloni LED: quattro pannelli da 6 m alternati (colore con il nome, bianco con FANTACAPP), righe dei LED. */
function paintAds(canvas, name, color) {
  const ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height, P = W / 4;
  const font = (px) => `900 ${px}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let k = 0; k < 4; k++) {
    const on = k % 2 === 0, x = k * P;
    ctx.fillStyle = on ? color : '#f4f6f8'; ctx.fillRect(x, 0, P, H);
    ctx.fillStyle = on ? '#ffffff' : color;
    const text = on ? name : 'FANTACAPP';
    ctx.font = font(58);
    const w = ctx.measureText(text).width;
    if (w > P * 0.88) ctx.font = font(58 * P * 0.88 / w);
    ctx.fillText(text, x + P / 2, H / 2 + 3);
  }
  ctx.fillStyle = 'rgba(0,0,0,.16)';
  for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);
}

/** Immagine del maxischermo: nome dello stadio, punteggio, campo e minuto (anello) o tabellone (sopra le curve). */
/**
 * Rete della porta: un metro di rete (tela quadrata, trasparente tra le maglie) col disegno scelto. Maglie di 12,5 cm;
 * "strisce" e "scacchi" alternano i due colori a fasce o quadri di 50 cm, "cerchi" mette un anello in ogni maglia.
 */
function paintNet(canvas, pattern, c1, c2) {
  const ctx = canvas.getContext('2d'), N = canvas.width, cell = N / 8, lw = N / 40;
  ctx.clearRect(0, 0, N, N);
  ctx.lineWidth = lw; ctx.lineCap = 'round';
  const line = (x0, y0, x1, y1, col) => { ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); };
  if (pattern === 'diamond') {
    for (let k = -8; k <= 16; k++) { const o = k * cell; line(o, 0, o + N, N, c1); line(o + N, 0, o, N, c1); }
  } else if (pattern === 'hex') {
    // nido d'ape: esagoni a punta in su, 4 colonne e 4 righe per metro (righe pari: la tela si ripete senza salti)
    const w = N / 4, r = w / Math.sqrt(3), sy = w / (1.5 * r);
    ctx.strokeStyle = c1;
    for (let j = -1; j <= 4; j++) for (let i = -1; i <= 4; i++) {
      const cx = i * w + ((j + 4) % 2 ? w / 2 : 0), cy = j * w;
      ctx.beginPath();
      for (let q = 0; q <= 6; q++) { const a = Math.PI / 6 + q * Math.PI / 3, x = cx + r * Math.cos(a), y = cy + r * Math.sin(a) * sy; q ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
      ctx.stroke();
    }
  } else {
    // maglia quadrata; strisce e scacchi cambiano colore ogni 4 maglie
    const colAt = (x, y) => pattern === 'stripes' ? (Math.floor(y / (N / 2)) % 2 ? c2 : c1)
      : pattern === 'checks' ? ((Math.floor(x / (N / 2)) + Math.floor(y / (N / 2))) % 2 ? c2 : c1) : c1;
    for (let k = 0; k <= 8; k++) {
      const v = k * cell;
      for (let t = 0; t < 8; t++) {
        const a = t * cell, b = a + cell;
        line(v, a, v, b, colAt(Math.min(v, N - 1), a + 1));
        line(a, v, b, v, colAt(a + 1, Math.min(v, N - 1)));
      }
    }
    if (pattern === 'rings') {
      ctx.strokeStyle = c2;
      for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.arc((i + 0.5) * cell, (j + 0.5) * cell, cell * 0.28, 0, Math.PI * 2); ctx.stroke(); }
    }
  }
}

function paintScreen(canvas, kind, name, color, logos = null, image = null) {
  const L = logos || {};
  const ctx = canvas.getContext('2d'), W = canvas.width, H = canvas.height;
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, shade(color, 1.35)); bg.addColorStop(1, shade(color, 0.7));
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  const font = (px) => `900 ${px}px "Arial Black", "Helvetica Neue", Arial, sans-serif`;
  const fit = (text, x, y, maxW, px) => {
    ctx.font = font(px);
    const w = ctx.measureText(text).width;
    if (w > maxW) ctx.font = font(px * maxW / w);
    ctx.fillText(text, x, y);
  };
  const pitch = (x, y, w, h) => {
    ctx.fillStyle = '#2f9a3e'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#38ad48';
    for (let i = 0; i < 8; i += 2) ctx.fillRect(x + w * i / 8, y, w / 8, h);
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = Math.max(1.5, h / 40);
    ctx.strokeRect(x + 4, y + 4, w - 8, h - 8);
    ctx.beginPath(); ctx.moveTo(x + w / 2, y + 4); ctx.lineTo(x + w / 2, y + h - 4); ctx.stroke();
    ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, h / 6, 0, Math.PI * 2); ctx.stroke();
  };
  // logo (tela quadrata) dentro il riquadro, centrato, con un'ombra leggera
  const logo = (c, x, y, w, h) => {
    const k = Math.min(w / c.width, h / c.height), lw = c.width * k, lh = c.height * k;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = Math.max(4, h * 0.06);
    ctx.drawImage(c, x + (w - lw) / 2, y + (h - lh) / 2, lw, lh); ctx.restore();
  };
  // immagine personale: riempie tutto lo schermo (taglia quello che avanza)
  if (image) {
    const k = Math.max(W / image.width, H / image.height);
    ctx.drawImage(image, (W - image.width * k) / 2, (H - image.height * k) / 2, image.width * k, image.height * k);
    return;
  }
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (kind === 'ring') {
    // striscia: nome | squadra di casa | competizione (o risultato) | ospiti
    fit(name, 165, H / 2 + 4, 290, 54);
    ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(330, 14, 4, H - 28);
    if (L.home) logo(L.home, 360, 8, 190, H - 16); else pitch(370, 12, 170, H - 24);
    if (L.center) logo(L.center, 570, 6, 210, H - 12); else { ctx.fillStyle = '#fff'; fit('2 - 1', 675, H / 2 + 4, 180, 80); }
    if (L.away) logo(L.away, 800, 8, 190, H - 16); else pitch(810, 12, 170, H - 24);
  } else {
    fit(name, W / 2, H * 0.15, W * 0.9, 50);
    const bw = W * 0.28, by = H * 0.32, bh = H * 0.6;
    if (L.home) logo(L.home, 30, by, bw, bh); else pitch(30, H * 0.36, bw, H * 0.52);
    if (L.away) logo(L.away, W - 30 - bw, by, bw, bh); else pitch(W - 30 - bw, H * 0.36, bw, H * 0.52);
    if (L.center) logo(L.center, W / 2 - W * 0.17, H * 0.3, W * 0.34, H * 0.62); else fit('2 - 1', W / 2, H * 0.62, W * 0.36, 120);
  }
}

/**
 * Dove va la scritta sull'esterno, sui due lati lunghi: quota del centro (hc), altezza massima (maxH), distanza dal
 * bordo a ogni quota (dAt) e pianta chiusa a quella distanza (outline). Segue l'esterno scelto: involucro, ringhiera
 * della piattaforma, cornicione, pilastri o muro.
 */
function signOf(shape, st) {
  const T = shape.tiers[shape.tiers.length - 1], o = shape.outer, Ht = T.top + 2.2;
  if (st.roof === 'dragon') {
    // sui pannelli del lato fuori del nastro (sopra i tubi)
    const D = dragonOf(shape, st), wall = D.prof.slice(0, D.prof.findIndex(p => p.h >= D.hC * 0.99) + 1);
    const dAt = (h) => {
      for (let j = 1; j < wall.length; j++) if (wall[j].h >= h) { const a = wall[j - 1], b = wall[j]; return a.d + (b.d - a.d) * (h - a.h) / (b.h - a.h) + 0.25; }
      return wall[wall.length - 1].d + 0.25;
    };
    const outline = (dd) => { const pts = shape.path.map(p => [p.x + p.mx * dd, p.z + p.mz * dd]); pts.push(pts[0]); return pts; };
    return { hc: D.hC * 0.77, maxH: D.hC * 0.2, standOn: 0, dAt, outline, rows: 6 };
  }
  if (st.roof === 'blades') {
    // sulle lame della facciata, al centro dei lati lunghi (lì il bordo è più alto)
    const L = bladesOf(shape, st), E = L.H0 + L.A, f = L.facade.map(([d, h]) => ({ d, h: h(0, shape.b) }));
    const dAt = (h) => {
      for (let j = 1; j < f.length; j++) if (f[j].h >= h) { const a = f[j - 1], b = f[j]; return a.d + (b.d - a.d) * (h - a.h) / ((b.h - a.h) || 1) + 0.3; }
      return f[f.length - 1].d + 0.3;
    };
    return { hc: L.base + (E - L.base) * 0.5, maxH: Math.min(7, (E - L.base) * 0.35), standOn: 0, dAt, outline: L.rowAt, rows: 6 };
  }
  if (st.roof === 'wave') {
    // sulla fascia bianca della copertura, al centro dei lati lunghi (sopra l'ingresso, dove la fascia è più bassa)
    const V = waveOf(shape, st), d = V.dE + 0.25, lo = V.bandBottom(0, shape.b), hi = V.hSide - 1.2;
    return { hc: (lo + hi) / 2, maxH: Math.min(6, hi - lo - 1.2), standOn: 0, dAt: () => d, outline: V.rowAt, rows: 1 };
  }
  if (SHELLISH.includes(st.roof) || st.roof === 'dome') {
    const S = st.roof === 'dome' ? domeOf(shape, st) : shellOf(shape, st), wall = [];
    // muro gonfio dell'involucro: punti dal basso fino alla cresta (la quota sale)
    for (const p of S.pts) { if (wall.length && p.h <= wall[wall.length - 1].h) break; wall.push(p); }
    // tenda: la falda scende larga fino a terra, la scritta va a metà altezza (sopra gli archi)
    const best = st.roof === 'tent' ? wall.reduce((m, p) => (Math.abs(p.h - S.top * 0.28) < Math.abs(m.h - S.top * 0.28) ? p : m), wall[0])
      : wall.reduce((m, p) => (p.d > m.d ? p : m), wall[0]);
    const dAt = (h) => {
      for (let j = 1; j < wall.length; j++) if (wall[j].h >= h) { const a = wall[j - 1], b = wall[j]; return a.d + (b.d - a.d) * (h - a.h) / (b.h - a.h) + 0.2; }
      return wall[wall.length - 1].d + 0.2;
    };
    if (st.roof === 'petals') {
      // petali: la scritta segue i lobi gonfi del guscio (t misurata lungo il profilo come nella geometria)
      const L = [0];
      for (let j = 1; j < S.pts.length; j++) L.push(L[j - 1] + Math.hypot(S.pts[j].d - S.pts[j - 1].d, S.pts[j].h - S.pts[j - 1].h));
      const tAt = (h) => {
        for (let j = 1; j < wall.length; j++) if (wall[j].h >= h) { const f = (h - wall[j - 1].h) / ((wall[j].h - wall[j - 1].h) || 1); return (L[j - 1] + (L[j] - L[j - 1]) * f) / L[L.length - 1]; }
        return L[wall.length - 1] / L[L.length - 1];
      };
      const atH = (h) => {
        const row = S.rowAt(dAt(h)), N = row.length - 1, t = tAt(h);
        return row.map(([x, z], i) => { const b = petalBulge(i / N, t) + 0.1, l = Math.hypot(x, z) || 1; return [x + x / l * b, z + z / l * b]; });
      };
      return { hc: best.h, maxH: 8.5, standOn: 0, dAt, outline: S.rowAt, atH, rows: 8 };
    }
    return { hc: best.h, maxH: 8.5, standOn: 0, dAt, outline: S.rowAt, rows: 8 };
  }
  const outline = (d) => { const pts = shape.path.map(p => [p.x + p.mx * d, p.z + p.mz * d]); pts.push(pts[0]); return pts; };
  if (isClad(st.facade)) {
    // sui pannelli chiari, nella fascia libera più alta tra zoccolo, vetrate e cornicione
    const above = st.logoPlaces && st.logoPlaces.includes('entrance') ? 1.6 + LOGO_ENTRANCE + 0.6 : 4.5; // sopra il portale (e il logo)
    const cuts = [[0, cladPodium(Ht, st) + above], ...cladBands(shape.tiers), [Ht - cladCornice(Ht) - 1.2, Ht]];
    let best = [0, 0], end = 0;
    for (const [a, b] of cuts.sort((p, q) => p[0] - q[0])) { if (a - end > best[1] - best[0]) best = [end, a]; end = Math.max(end, b); }
    return { hc: (best[0] + best[1]) / 2, maxH: Math.max(2, Math.min(7, best[1] - best[0] - 1.2)), standOn: 0, dAt: () => o + 0.9, outline, rows: 1 }; // davanti alle lesene
  }
  const free = Math.min(6, Math.max(3, Ht * 0.2));
  const [d, hc, maxH, standOn] = {
    struts: [o + PLATFORM_OUT + 0.12, 0, 4.2, PLATFORM_H + 1.15],              // in piedi sulla ringhiera della piattaforma, davanti ai piloni
    stairs: [o + 0.5, Ht - 3.2, 4.4],                                          // sull'anello in alto
    bands: [o + 1.95, Ht - 5, 6.5],                                            // in alto sulla facciata, tra una torre e l'altra
    columns: [o + 0.8, Ht * 0.62, free]                                         // davanti ai pilastri
  }[st.facade] || [o + 0.08, Math.max(Ht * 0.62, (st.facade === 'esplanade' ? ESPLANADE_H : 0) + 4.5), free];
  return { hc, maxH, standOn, dAt: () => d, outline, rows: 1 };
}

/**
 * Ingombri grandi davanti alla facciata (torri delle rampe, piloni del tetto reticolare) sui lati lunghi, a distanza
 * maggiore di d: per lato (+1 z > 0, -1 z < 0) gli intervalli di x occupati. La scritta va negli spazi liberi.
 */
function signObstacles(shape, st, d) {
  const out = { 1: [], [-1]: [] }, foot = footOf(shape, st);
  const G = st.roof === 'girders' ? girdersOf(shape, st) : null;
  const towers = [];
  if (st.ramps) {
    for (const run of shape.runs) {
      const cum = runLengths(run);
      for (const u of rampUs(shape, st, run, cum)) {
        const [x, z] = rampTowerAt(shape, st, run, cum, u, foot);
        towers.push([x, z, RAMP_R + 0.6]);
      }
    }
  }
  if (st.roof === 'truss') {
    const R = roofOf(shape, st.roof, reachOf_(st)), PD = pylonDist(R);
    if (PD + 1.6 > d) {
      for (const run of shape.runs) {
        const cum = runLengths(run);
        for (const u of stations(run, cum, PYLON_EVERY, PD)) { const [x, z] = pointAt(run, cum, u, PD); towers.push([x, z, 3.2]); }
      }
    }
  }
  for (const [x, z, r] of towers) if (Math.abs(z) > shape.b * 0.6) out[Math.sign(z)].push([x - r, x + r]);
  // gli ingressi sui lati lunghi: la scritta va di lato
  for (const e of entrancesOf(shape, st)) if (e.side === 0 || e.side === 2) out[e.side === 0 ? 1 : -1].push([-e.W / 2 - 3, e.W / 2 + 3]);
  return out;
}

/** Tratto libero più largo tra -half e half, tolti gli intervalli occupati: [centro, larghezza]. */
function widestGap(half, busy) {
  const cuts = busy.filter(([a, b]) => b > -half && a < half).sort((p, q) => p[0] - q[0]);
  let best = [0, 0], x = -half;
  for (const [a, b] of [...cuts, [half, half]]) {
    if (a - x > best[1]) best = [(a + x) / 2, a - x];
    x = Math.max(x, b);
  }
  return best;
}

/** Contorno ben visibile per una scritta di colore `hex`: scuro sulle lettere chiare, bianco su quelle scure. */
function contrastOf(hex) {
  const n = parseInt(hex.slice(1), 16), l = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return l > 150 ? '#1b1e23' : '#ffffff';
}

/** z del contorno chiuso `poly` alla x data, sul lato sgn (+1 z > 0, -1 z < 0); il punto più esterno. */
function zOn(poly, x, sgn) {
  let best = -Infinity;
  for (let j = 1; j < poly.length; j++) {
    const a = poly[j - 1], b = poly[j];
    if (a[1] * sgn <= 0 && b[1] * sgn <= 0) continue;
    if ((a[0] - x) * (b[0] - x) > 0 || a[0] === b[0]) continue;
    best = Math.max(best, (a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])) * sgn);
  }
  return best === -Infinity ? null : best * sgn;
}

/**
 * Scritta sull'esterno: un nastro con la scritta che segue la facciata, su ciascun lato lungo, nel tratto libero più
 * largo (tra torri e piloni) e leggibile da fuori. Stile: lettere con contorno, insegna con fondo, luminosa o solo lettere;
 * dimensione: fattore sull'altezza adatta a quella facciata. Si accende di notte.
 */
function buildSign(THREE, shape, st, text, color, panel) {
  const style = st.outerTextStyle, c = document.createElement('canvas'), ctx = c.getContext('2d');
  const font = fontCss(fontOf(st.outerTextFont), 120);
  ctx.font = font;
  const m = ctx.measureText(text), asc = m.actualBoundingBoxAscent || 88, desc = m.actualBoundingBoxDescent || 4;
  const wide = Math.max(m.width, (m.actualBoundingBoxLeft || 0) + (m.actualBoundingBoxRight || 0));
  const line = style === 'outline' || style === 'lit' ? 16 : 0, pad = style === 'panel' ? 46 : 26 + line;
  c.width = Math.ceil(wide + pad * 2); c.height = Math.ceil(asc + desc + (style === 'panel' ? 70 : 30 + line * 2));
  if (style === 'panel') {
    // insegna: fondo pieno con il bordo del colore delle lettere
    ctx.fillStyle = panel; ctx.strokeStyle = color; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(5, 5, c.width - 10, c.height - 10, 18) : ctx.rect(5, 5, c.width - 10, c.height - 10);
    ctx.fill(); ctx.stroke();
  }
  ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
  const y = (c.height - asc - desc) / 2 + asc;
  if (line) { ctx.strokeStyle = contrastOf(color); ctx.lineWidth = line; ctx.strokeText(text, c.width / 2, y); }
  ctx.fillStyle = color;
  ctx.fillText(text, c.width / 2, y);
  const aspect = c.width / c.height;

  const k0 = (TEXT_SIZES.find(z => z.id === st.outerTextSize) || TEXT_SIZES[1]).k;
  // con le coperture mescolate: il tetto della tribuna vicina (o di quella di fronte)
  const signRoof = roofMixed(st) ? (st.roofSides[0] || st.roofSides[2] || st.roof) : st.roof;
  if (st.outerTextPlace === 'roof' && signRoof !== 'none' && !WRAP_ROOFS.includes(signRoof)) {
    // appesa sotto il bordo davanti del tetto dei lati lunghi, rivolta verso il campo (si legge dagli spalti di fronte)
    const R = roofOf(shape, signRoof, reachOf_(st)), half = Math.max(6, shape.a - shape.r) * 0.85;
    let H = Math.min(5.5, 3.2 * k0), W = H * aspect;
    if (W > 2 * half) { H *= 2 * half / W; W = 2 * half; }
    const yTop = R.h(R.dIn) - 0.3, yBot = yTop - H, pos = [], uv = [], idx = [];
    for (const sgn of [1, -1]) {
      const b = pos.length / 3, z = sgn * (shape.b + R.dIn - 0.15);
      // dal campo: guardando verso +z la destra è -x, verso -z la destra è +x
      const xl = sgn > 0 ? W / 2 : -W / 2, xr = -xl;
      pos.push(xl, yBot, z, xr, yBot, z, xr, yTop, z, xl, yTop, z);
      uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    return finishSign(THREE, c, style, pos, uv, idx);
  }
  const sg = signOf(shape, st), atH = sg.atH || ((h) => sg.outline(sg.dAt(h))), mid = atH(sg.hc || sg.standOn);
  // larghezza: il tratto quasi dritto del lato lungo, tolti torri e piloni davanti alla facciata
  const zmax = Math.max(...mid.map(p => p[1])), half = Math.max(...mid.filter(p => p[1] >= zmax - 1.2).map(p => Math.abs(p[0]))) * 0.92;
  const busy = signObstacles(shape, st, sg.dAt(sg.hc || sg.standOn));
  const gaps = { 1: widestGap(half, busy[1]), [-1]: widestGap(half, busy[-1]) };
  let H = sg.maxH * k0, W = H * aspect;
  const maxW = Math.max(6, Math.min(gaps[1][1], gaps[-1][1]) - 1);
  if (W > maxW) { H *= maxW / W; W = maxW; }
  const hb = sg.standOn ? sg.standOn : sg.hc - H / 2, NR = sg.rows, NC = Math.max(8, Math.ceil(W / 0.7));
  const pos = [], uv = [], idx = [];
  for (const sgn of [1, -1]) {
    const base = pos.length / 3, xc = gaps[sgn][0];
    for (let r = 0; r <= NR; r++) {
      const h = hb + H * r / NR, poly = atH(h);
      for (let i = 0; i <= NC; i++) {
        const t = i / NC, x = sgn > 0 ? xc - W / 2 + W * t : xc + W / 2 - W * t; // da fuori si legge da sinistra a destra
        const z = zOn(poly, x, sgn) ?? sgn * zmax, z0 = zOn(poly, x - 0.5, sgn) ?? z, z1 = zOn(poly, x + 0.5, sgn) ?? z;
        const nx = -(z1 - z0) * sgn, nz = sgn, nl = Math.hypot(nx, nz);
        pos.push(x + nx / nl * 0.06, h, z + nz / nl * 0.06);
        uv.push(t, r / NR);
      }
    }
    for (let r = 0; r < NR; r++) for (let i = 0; i < NC; i++) {
      const a = base + r * (NC + 1) + i, b = a + NC + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  return finishSign(THREE, c, style, pos, uv, idx);
}

/** Mesh della scritta dalla tela e dai vertici. */
function finishSign(THREE, c, style, pos, uv, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  // un po' di luce propria anche di giorno: la scritta resta leggibile sul lato in ombra
  const day = style === 'lit' ? 0.75 : 0.2, night = style === 'lit' ? 1.25 : 0.9;
  const mat = new THREE.MeshStandardMaterial({
    map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: day, transparent: true, alphaTest: 0.35, roughness: 0.5,
    side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
  });
  const mesh = new THREE.Mesh(g, mat);
  return { mesh, mat, glow: (on) => { mat.emissiveIntensity = on ? night : day; }, dispose() { g.dispose(); mat.dispose(); tex.dispose(); } };
}

/** Lunghezze progressive del bordo interno lungo un tratto (per mettere oggetti a passo regolare). */
function runLengths(run) {
  const P = run.pts, n = P.length, segs = run.closed ? n : n - 1;
  const cum = [0];
  for (let i = 0; i < segs; i++) { const j = (i + 1) % n; cum.push(cum[i] + Math.hypot(P[j].x - P[i].x, P[j].z - P[i].z)); }
  return cum;
}

/**
 * Posizioni a passo regolare lungo il tratto (sui tratti aperti anche alle due estremità), come u (metri lungo il bordo
 * interno, per pointAt). Il passo è misurato alla distanza d dal bordo, dove le cose vengono disegnate: altrimenti sulle
 * curve (più lunghe fuori che dentro) si diradano e sui lati si ammassano. Sui giri chiusi il numero è un multiplo di 4 e
 * si parte dall'asse x: le quattro parti dello stadio sono una lo specchio dell'altra.
 */
function stations(run, cum, step, d = 0) {
  const P = run.pts, n = P.length, segs = run.closed ? n : n - 1, cd = [0];
  const at = (p) => [p.x + p.mx * d, p.z + p.mz * d];
  for (let i = 0; i < segs; i++) { const [ax, az] = at(P[i]), [bx, bz] = at(P[(i + 1) % n]); cd.push(cd[i] + Math.hypot(bx - ax, bz - az)); }
  const total = cd[segs];
  const toU = (L) => {
    let lo = 0, hi = segs - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (cd[mid] <= L) lo = mid; else hi = mid - 1; }
    const f = cd[lo + 1] > cd[lo] ? Math.min(1, Math.max(0, (L - cd[lo]) / (cd[lo + 1] - cd[lo]))) : 0;
    return cum[lo] + (cum[lo + 1] - cum[lo]) * f;
  };
  if (!run.closed) {
    const count = Math.max(1, Math.round(total / step));
    return Array.from({ length: count + 1 }, (_, k) => toU(k * total / count));
  }
  let count = Math.max(1, Math.round(total / step));
  if (count >= 4) count = Math.max(4, Math.round(total / step / 4) * 4);
  let L0 = 0;
  for (let i = 0; i < segs; i++) {
    const [ax, az] = at(P[i]), [bx, bz] = at(P[(i + 1) % n]);
    if (ax > 0 && (az < 0) !== (bz < 0)) { L0 = cd[i] + (cd[i + 1] - cd[i]) * (-az / ((bz - az) || 1)); break; }
  }
  return Array.from({ length: count }, (_, k) => toU((L0 + k * total / count) % total)).sort((a, b) => a - b);
}

/** Punto [x, z] a distanza d dal bordo, alla posizione u (metri lungo il bordo interno) del tratto. */
function pointAt(run, cum, u, d) {
  const P = run.pts, n = P.length;
  let lo = 0, hi = cum.length - 2;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (cum[mid] <= u) lo = mid; else hi = mid - 1; }
  const j = (lo + 1) % n, seg = cum[lo + 1] - cum[lo];
  const f = seg > 0 ? Math.min(1, Math.max(0, (u - cum[lo]) / seg)) : 0;
  const ax = P[lo].x + P[lo].mx * d, az = P[lo].z + P[lo].mz * d;
  return [ax + (P[j].x + P[j].mx * d - ax) * f, az + (P[j].z + P[j].mz * d - az) * f];
}

/**
 * Matrice di un parallelepipedo (cubo unitario) con assi già scalati e centro (cx, cy, cz).
 * Gli assi devono formare una terna destra (ax × ay verso az): con i pezzi ripetuti (InstancedMesh)
 * una terna rovesciata nasconde le facce esterne.
 */
function boxAt(out, cx, cy, cz, ax, ay, az) {
  out.push(ax[0], ax[1], ax[2], 0, ay[0], ay[1], ay[2], 0, az[0], az[1], az[2], 0, cx, cy, cz, 1);
}

/** Trave a sezione quadrata t da (x1, y1, z1) a (x2, y2, z2): tralicci e pilastri. */
function beam(out, x1, y1, z1, x2, y2, z2, t) {
  let dx = x2 - x1, dy = y2 - y1, dz = z2 - z1;
  const len = Math.hypot(dx, dy, dz) || 1;
  dx /= len; dy /= len; dz /= len;
  let ax = -dz, az = dx, al = Math.hypot(ax, az);   // orizzontale, perpendicolare alla trave
  if (al < 1e-4) { ax = 1; az = 0; al = 1; }
  ax /= al; az /= al;
  const bx = -az * dy, by = az * dx - ax * dz, bz = ax * dy;
  boxAt(out, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2, [dx * len, dy * len, dz * len], [bx * t, by * t, bz * t], [ax * t, 0, az * t]);
}

/** Trave reticolare piana da (x1, z1) a (x2, z2): correnti a quota yb(f) e yt(f) (f da 0 a 1), montanti e diagonali alternate. */
function truss(out, x1, z1, x2, z2, yb, yt, panels, tc, tm) {
  let prev = null;
  for (let k = 0; k <= panels; k++) {
    const f = k / panels, x = x1 + (x2 - x1) * f, z = z1 + (z2 - z1) * f, b = yb(f), tp = yt(f);
    beam(out, x, b, z, x, tp, z, tm);
    if (prev) {
      beam(out, prev.x, prev.b, prev.z, x, b, z, tc);
      beam(out, prev.x, prev.tp, prev.z, x, tp, z, tc);
      if (k % 2) beam(out, prev.x, prev.b, prev.z, x, tp, z, tm); else beam(out, prev.x, prev.tp, prev.z, x, b, z, tm);
    }
    prev = { x, z, b, tp };
  }
}
const latticeGirder = truss; // dove "truss" è il nome della scelta del reticolare

/** Proiettore largo w e alto h in (x, y, z), rivolto verso il centro del campo (la faccia accesa è +z). */
function lampAt(out, x, y, z, w, h) {
  let fx = -x, fy = -y, fz = -z;
  const fl = Math.hypot(fx, fy, fz); fx /= fl; fy /= fl; fz /= fl;
  let rx = fz, rz = -fx; const rl = Math.hypot(rx, rz); rx /= rl; rz /= rl;   // su × avanti
  const ux = fy * rz, uy = fz * rx - fx * rz, uz = -fy * rx;                  // avanti × destra
  boxAt(out, x, y, z, [rx * w, 0, rz * w], [ux * h, uy * h, uz * h], [fx * 0.5, fy * 0.5, fz * 0.5]);
}

/** Batteria di fari (cols x rows) su un telaio scuro, in (x, y, z), rivolta verso il centro del campo come lampAt. */
function lampBank(lampsOut, frameOut, x, y, z, cols, rows) {
  let fx = -x, fy = -y, fz = -z;
  const fl = Math.hypot(fx, fy, fz); fx /= fl; fy /= fl; fz /= fl;
  let rx = fz, rz = -fx; const rl = Math.hypot(rx, rz); rx /= rl; rz /= rl;
  const ux = fy * rz, uy = fz * rx - fx * rz, uz = -fy * rx;
  const W = cols * 1.2 + 0.4, H = rows * 0.95 + 0.35;
  boxAt(frameOut, x, y, z, [rx * W, 0, rz * W], [ux * H, uy * H, uz * H], [fx * 0.35, fy * 0.35, fz * 0.35]);
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const a = (i - (cols - 1) / 2) * 1.2, b = (j - (rows - 1) / 2) * 0.95;
      lampAt(lampsOut, x + rx * a + ux * b + fx * 0.3, y + uy * b + fy * 0.3, z + rz * a + uz * b + fz * 0.3, 1.0, 0.78);
    }
  }
}

/**
 * Pannelli del tetto come texture vera (grigio da moltiplicare per il colore, con il rilievo), una ripetizione ogni
 * ROOF_PANEL metri: lamiera grecata (reticolare), lamiera aggraffata (moderna) o "botti" di
 * policarbonato (travi rosse). Le righe corrono verso il campo.
 */
/**
 * Texture scelta per la copertura (ROOF_TEXTURES): colore + rilievo, misure di una ripetizione in metri, quanto è ruvida e
 * metallica; il vetro è trasparente (lastre 3 x 1,5 m con i montanti).
 */
let glassRoofCache = null;
function roofSkin(kind) {
  if (kind === 'glass') {
    if (!glassRoofCache) {
      const sm = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
      glassRoofCache = { ...bakeTexture(128, 128, 6, 6, 0.02, (x, y) => {
        const mx = x / 128 * 6, my = y / 128 * 6, px = mx % 3, py = my % 1.5, edge = Math.min(px, 3 - px, py, 1.5 - py);
        const frame = 1 - sm(0.03, 0.07, edge);
        return [Math.min(255, 205 + 40 * frame + 12 * cellRnd(Math.floor(mx / 3), Math.floor(my / 1.5), 95)), frame];
      }), glass: true };
    }
    return glassRoofCache;
  }
  const T = { corrugated: () => roofTexture('corrugated'), barrel: () => roofTexture('barrel'), membrane: () => roofTexture('plain'), standing: domeMetalTexture,
    solar: solarTexture, cushions: () => cushionTexture('rhombus'), quilt: () => cushionTexture('quilt') }[kind]();
  const finish = { corrugated: [0.45, 0.3], barrel: [0.35, 0.1], membrane: [0.55, 0], standing: [0.32, 0.25], solar: [0.28, 0.45], cushions: [0.3, 0], quilt: [0.4, 0] }[kind];
  return { ...T, rough: finish[0], metal: finish[1] };
}

const roofTexCache = new Map();
function roofTexture(kind) {
  if (roofTexCache.has(kind)) return roofTexCache.get(kind);
  const P = ROOF_PANEL, W = 256, H = 256, sm = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  let out;
  if (kind === 'corrugated') {
    // greche ogni 50 cm e un sormonto ogni 5 m verso il campo
    out = bakeTexture(W, H, P, P, 0.06, (x, y) => {
      const t = (x / W * P / 0.5) % 1, rib = sm(0.15, 0.3, t) * (1 - sm(0.55, 0.7, t)), lap = y < 3 ? 0.8 : 1;
      return [(214 + 30 * rib) * lap * (0.97 + 0.03 * grain(x, y, 8, W, H, 21)), rib];
    });
  } else if (kind === 'barrel') {
    // due botti di policarbonato per pannello, chiare al centro, con la costola tra una e l'altra
    out = bakeTexture(W, H, P, P, 0.5, (x) => {
      const t = (x / W * 2) % 1, h = Math.sin(Math.PI * t), seam = t < 0.04 || t > 0.96;
      return [seam ? 150 : 175 + 75 * Math.sqrt(h), h];
    });
  } else {
    // lamiera aggraffata: aggraffature ogni 62,5 cm, pannelli con toni appena diversi
    out = bakeTexture(W, H, P, P, 0.05, (x, y) => {
      const mx = x / W * P, k = Math.floor(mx / 0.625), t = (mx / 0.625) % 1;
      const seam = 1 - sm(0.0, 0.08, Math.min(t, 1 - t));
      const tone = 0.95 + 0.05 * cellRnd(k, 0, 23) + 0.03 * (grain(x, y, 6, W, H, 24) - 0.5);
      return [238 * tone * (1 - 0.12 * seam), 0.2 + 0.8 * seam];
    });
  }
  roofTexCache.set(kind, out);
  return out;
}

/**
 * Pezzi di un tratto dove pred(punto del bordo) è vero, come tratti aperti: per mettere qualcosa
 * solo sui lati lunghi o solo sulle curve.
 */
function subRuns(run, pred) {
  const P = run.pts, n = P.length, ok = P.map(pred);
  if (ok.every(Boolean)) return [run];
  const start = run.closed ? ok.findIndex(v => !v) : 0, out = [];
  let cur = [];
  for (let k = 0; k < n; k++) {
    const i = (start + k) % n;
    if (ok[i]) cur.push(P[i]);
    else { if (cur.length > 1) out.push({ pts: cur, closed: false }); cur = []; }
  }
  if (cur.length > 1) out.push({ pts: cur, closed: false });
  return out;
}


/**
 * Membrana della tenda: le file del profilo, ma in ogni colonna il bordo in basso parte più in alto dove c'è un arco
 * (la membrana tocca terra solo nei piedi tra un arco e l'altro). Coordinate per la texture lungo il giro e il profilo.
 */
const TENT_FLARE = 18; // raggio della tromba dove parte dalla membrana
function tentGeometry(THREE, S, cells) {
  const Q = S.pts.length - 1, rows = S.pts.map(p => S.rowAt(p.d)), N = rows[0].length - 1, K = Q;
  const L = [0];
  for (let j = 1; j <= Q; j++) L.push(L[j - 1] + Math.hypot(S.pts[j].d - S.pts[j - 1].d, S.pts[j].h - S.pts[j - 1].h));
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, A = S.archQ * Math.abs(Math.sin(Math.PI * S.arches * t)) ** 0.7;
    for (let k = 0; k <= K; k++) {
      const q = A + (Q - A) * k / K, j0 = Math.min(Q - 1, Math.floor(q)), f = q - j0;
      const a = rows[j0][i], b = rows[j0 + 1][i], x = a[0] + (b[0] - a[0]) * f, z = a[1] + (b[1] - a[1]) * f;
      pos.push(x, S.pts[j0].h + (S.pts[j0 + 1].h - S.pts[j0].h) * f + (S.yFn ? S.yFn(x, z, q) : 0), z);
      uv.push(t * cells, (L[j0] + (L[j0 + 1] - L[j0]) * f) / SHELL_CELL_V);
    }
  }
  // intorno ai pennoni la membrana diventa la tromba: lì si toglie (niente doppio strato)
  const R2 = (TENT_FLARE - 1.2) ** 2;
  const hole = (a, b, c) => S.masts.some(([mx, mz]) => {
    const x = (pos[a * 3] + pos[b * 3] + pos[c * 3]) / 3 - mx, z = (pos[a * 3 + 2] + pos[b * 3 + 2] + pos[c * 3 + 2]) / 3 - mz;
    return x * x + z * z < R2;
  });
  for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) {
    const a = i * (K + 1) + k, b = a + K + 1;
    if (!hole(a, b, a + 1)) idx.push(a, b, a + 1);
    if (!hole(a + 1, b, b + 1)) idx.push(a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * "Tromba" di membrana che avvolge un pennone: parte larga sulla membrana (a raggio rb, alle quote trovate sulla
 * membrana con baseY) e si stringe fino al pennone a quota yt. Coordinate per la texture come la membrana (maglie che
 * convergono sul pennone).
 */
function tentTrumpet(THREE, mx, mz, baseY, yt, rb, rm) {
  const NA = 48, K = 28, pos = [], uv = [], idx = [], cells = Math.max(4, Math.round(Math.PI * 2 * rb / SHELL_CELL_U));
  const yb = Array.from({ length: NA + 1 }, (_, i) => baseY(mx + Math.cos(i / NA * Math.PI * 2) * rb, mz + Math.sin(i / NA * Math.PI * 2) * rb));
  for (let i = 0; i <= NA; i++) {
    const a = i / NA * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
    let v = 0, prev = null;
    for (let k = 0; k <= K; k++) {
      const t = k / K, r = rm + (rb - rm) * (1 - t) ** 3, y = yb[i] + (yt - yb[i]) * t ** 0.9;
      const p = [mx + c * r, y, mz + sn * r];
      if (prev) v += Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]) / SHELL_CELL_V;
      pos.push(...p); uv.push(i / NA * cells, v);
      prev = p;
    }
  }
  for (let i = 0; i < NA; i++) for (let k = 0; k < K; k++) { const a = i * (K + 1) + k, b = a + K + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * Rete della tenda: maglie quadrate (5 x 3 per cella dell'involucro, circa 1,4 m) con i cavi chiari; il canale alfa
 * (alphaMap) lascia i cavi pieni e le maglie mezze trasparenti.
 */
function netCanvases() {
  const W = 320, H = 192, mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d')]; };
  const [map, m] = mk(), [alpha, a] = mk();
  m.fillStyle = '#eef0f2'; m.fillRect(0, 0, W, H);
  a.fillStyle = '#b4b4b4'; a.fillRect(0, 0, W, H);
  for (const [ctx, col, w] of [[m, '#ffffff', 3], [a, '#ffffff', 4]]) {
    ctx.fillStyle = col;
    for (let x = 0; x < W; x += 64) ctx.fillRect(x, 0, w, H);
    for (let y = 0; y < H; y += 64) ctx.fillRect(0, y, W, w);
  }
  return { map, alpha };
}

/**
 * Disegni dell'involucro senza cuscini (quasi bianchi: il colore scelto li tinge, di notte si accendono): costole dei
 * petali o tinta unita. Restituisce la tela e quante volte ripeterla per ogni cella da SHELL_CELL_U x SHELL_CELL_V metri.
 */
function shellPatternCanvas(kind) {
  const make = (W, H) => { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d')]; };
  if (kind === 'ribs') {
    // costole bianche che corrono lungo il profilo (petali)
    const [c, ctx] = make(64, 8), g = ctx.createLinearGradient(0, 0, 64, 0);
    g.addColorStop(0, '#8c949d'); g.addColorStop(0.1, '#e8ebee'); g.addColorStop(0.5, '#ffffff'); g.addColorStop(0.88, '#d6dbe0'); g.addColorStop(1, '#8c949d');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 8);
    return { canvas: c, rx: 1, ry: 1 };
  }
  // tinta unita (tenda)
  const [c, ctx] = make(8, 8);
  ctx.fillStyle = '#f2f4f6'; ctx.fillRect(0, 0, 8, 8);
  return { canvas: c, rx: 1, ry: 1 };
}

/** Disegni dei cuscini fatti come texture vera (colore + rilievo): dimensione di una ripetizione in metri. */
const CUSHIONS = {
  rhombus: { W: 1024, H: 472, tileU: 10, tileV: 4.6, bulge: 0.9 },  // rombi larghi il doppio che alti (Allianz Arena)
  hex:     { W: 296, H: 512, tileU: 3.8, tileV: 6.6, bulge: 0.5 },
  scales:  { W: 512, H: 256, tileU: 6, tileV: 3, bulge: 0.45 },   // squame tonde a file sfalsate
  stripes: { W: 8, H: 256, tileU: 2, tileV: 2.8, bulge: 0.35 },
  quilt:   { W: 192, H: 128, tileU: 6, tileV: 4.5, bulge: 1.4, joint: [176, 183, 191], seam: 0.975 } // spicchi radiali (Vélodrome)
};

/**
 * Cuscini dell'involucro come texture vera: per ogni pixel quanto è gonfio il cuscino (1 al centro, 0 sulle giunture),
 * da cui il colore (bianco, un po' più scuro verso le giunture, giunture argento) e la mappa del rilievo, così la
 * luce li fa sembrare gonfi da qualsiasi parte li guardi. Senza cuciture: si ripete in tutte e due le direzioni.
 */
/**
 * Tela di colore + rilievo (normal map) per pixel: fn(x, y) dà [grigio 0..255, altezza 0..1] (o [r, g, b, altezza]).
 * tileU / tileV = metri coperti da una ripetizione, bulge = quanto sporge il rilievo (m). Si ripete senza cuciture.
 */
function bakeTexture(W, H, tileU, tileV, bulge, fn) {
  const make = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const map = make(), nrm = make(), mctx = map.getContext('2d'), nctx = nrm.getContext('2d');
  const mi = mctx.createImageData(W, H), ni = nctx.createImageData(W, H), hgt = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const k = y * W + x, v = fn(x + 0.5, y + 0.5);
      const [r, g, b, h] = v.length === 2 ? [v[0], v[0], v[0], v[1]] : v;
      mi.data[k * 4] = r; mi.data[k * 4 + 1] = g; mi.data[k * 4 + 2] = b; mi.data[k * 4 + 3] = 255;
      hgt[k] = h;
    }
  }
  const su = bulge / (2 * tileU / W), sv = bulge / (2 * tileV / H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const k = y * W + x;
      const gx = (hgt[y * W + (x + 1) % W] - hgt[y * W + (x - 1 + W) % W]) * su;
      const gy = (hgt[((y + 1) % H) * W + x] - hgt[((y - 1 + H) % H) * W + x]) * sv;
      const nx = -gx, ny = gy, l = Math.hypot(nx, ny, 1);
      ni.data[k * 4] = (nx / l * 0.5 + 0.5) * 255; ni.data[k * 4 + 1] = (ny / l * 0.5 + 0.5) * 255; ni.data[k * 4 + 2] = (1 / l * 0.5 + 0.5) * 255; ni.data[k * 4 + 3] = 255;
    }
  }
  mctx.putImageData(mi, 0, 0); nctx.putImageData(ni, 0, 0);
  return { canvas: map, normal: nrm, tileU, tileV };
}

/**
 * Rivestimento verticale tutto intorno a distanza off dal muro esterno di ogni tratto, da h0 fino in cima al tratto,
 * con le coordinate per una texture di tileU x tileV metri (sui giri chiusi un numero intero di ripetizioni).
 */
function outerSkin(THREE, shape, off, tileU, tileV, h0 = 0) {
  const pos = [], uv = [], idx = [];
  for (const run of shape.runs) {
    const o = runOuter(run) + off, H = wallTopOf(run), P = run.closed ? [...run.pts, run.pts[0]] : run.pts;
    const pts = P.map(p => [p.x + p.mx * o, p.z + p.mz * o]), L = [0];
    for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const len = L[L.length - 1] || 1, k = run.closed ? Math.max(1, Math.round(len / tileU)) / len : 1 / tileU;
    const b = pos.length / 3;
    pts.forEach(([x, z], i) => { pos.push(x, h0, z, x, H, z); uv.push(L[i] * k, h0 / tileV, L[i] * k, H / tileV); });
    for (let i = 0; i < pts.length - 1; i++) { const a = b + i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Numero pseudo-casuale 0..1 fisso per una cella (i, j) e un seme. */
const cellRnd = (i, j, seed = 0) => {
  let h = Math.imul(i * 374761393 + j * 668265263 + seed * 2147483647, 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** Grana fine ripetibile (rumore a valori su una griglia, interpolato): 0..1. */
function grain(x, y, cells, W, H, seed) {
  const gx = x / W * cells, gy = y / H * cells, i = Math.floor(gx), j = Math.floor(gy), fx = gx - i, fy = gy - j;
  const r = (a, b) => cellRnd(((a % cells) + cells) % cells, ((b % cells) + cells) % cells, seed);
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  return (r(i, j) * (1 - sx) + r(i + 1, j) * sx) * (1 - sy) + (r(i, j + 1) * (1 - sx) + r(i + 1, j + 1) * sx) * sy;
}

/**
 * Texture del muro esterno (grigio da tingere col colore del muro, con il rilievo): intonaco, cemento a pannelli,
 * mattoni, pietra, lamiera grecata, lamelle, finestre a nastro, archi. Dimensioni vere in metri.
 */
const wallTexCache = new Map();
function wallTexture(kind) {
  if (wallTexCache.has(kind)) return wallTexCache.get(kind);
  const sm = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  let out;
  if (kind === 'concrete') {
    // pannelli prefabbricati 6 x 3 m allineati, giunti incassati, fori dei distanziatori, macchie
    const W = 512, H = 512, PU = 6, PV = 3; // la tela copre 12 x 12 m
    out = bakeTexture(W, H, 12, 12, 0.05, (x, y) => {
      const mx = x / W * 12, my = y / H * 12, row = Math.floor(my / PV), off = 0;
      const px = ((mx + off) % PU + PU) % PU, py = my % PV, col = Math.floor((mx + off) / PU);
      const edge = Math.min(px, PU - px, py, PV - py), joint = 1 - sm(0.035, 0.08, edge);
      const tone = 0.9 + 0.1 * cellRnd(col, row, 3) + 0.08 * (grain(x, y, 16, W, H, 1) - 0.5) + 0.04 * (grain(x, y, 64, W, H, 2) - 0.5);
      const hole = [0.5, PU - 0.5].some(hx => [0.5, PV - 0.5].some(hy => Math.hypot(px - hx, py - hy) < 0.05)) ? 0.55 : 1;
      return [230 * tone * (1 - 0.45 * joint) * hole, 1 - joint];
    });
  } else if (kind === 'brick') {
    // mattoni (un po' più grandi del vero perché si vedano da lontano) sfalsati, malta chiara incassata
    const W = 512, H = 512, BU = 0.5, BV = 0.17, TU = 4, TV = BV * 24;
    out = bakeTexture(W, H, TU, TV, 0.025, (x, y) => {
      const mx = x / W * TU, my = y / H * TV, row = Math.floor(my / BV), off = (row % 2) * BU / 2;
      const px = ((mx + off) % BU + BU) % BU, py = my % BV, col = Math.floor((mx + off) / BU) % (TU / BU);
      const edge = Math.min(px, BU - px, py, BV - py), mortar = 1 - sm(0.008, 0.02, edge);
      const v = cellRnd(col, row, 5), tone = 0.78 + 0.3 * v + 0.08 * (grain(x, y, 48, W, H, 4) - 0.5);
      const g = 225 * tone;
      return [g * (1 - mortar) + 245 * mortar, 1 - mortar * 0.9];
    });
  } else if (kind === 'stone') {
    // blocchi di pietra di lunghezza variabile, smussati, toni diversi
    const W = 512, H = 512, TU = 6.4, TV = 6.4, BV = 0.8;
    out = bakeTexture(W, H, TU, TV, 0.08, (x, y) => {
      const mx = x / W * TU, my = y / H * TV, row = Math.floor(my / BV), py = my % BV;
      // tagli della fila: posizioni fisse per fila (la tela si ripete), larghezze 1,2..2 m
      let a = 0, b = TU, k = 0, start = cellRnd(row, 0, 9) * 1.2;
      const cuts = [];
      for (let u = start; u < TU + start; u += 1.2 + cellRnd(row, ++k, 7) * 0.8) cuts.push(u % TU);
      cuts.sort((p, q) => p - q);
      let idx = cuts.length - 1;
      for (let i = 0; i < cuts.length; i++) if (cuts[i] <= mx) idx = i;
      a = cuts[idx]; b = cuts[(idx + 1) % cuts.length]; if (b <= a) b += TU;
      const pxa = ((mx - a) % TU + TU) % TU, w = b - a;
      const edge = Math.min(pxa, w - pxa, py, BV - py), bevel = sm(0.02, 0.09, edge);
      const tone = 0.82 + 0.22 * cellRnd(row, idx, 11) + 0.1 * (grain(x, y, 40, W, H, 6) - 0.5);
      return [235 * tone * (0.62 + 0.38 * bevel), bevel];
    });
  } else if (kind === 'metal') {
    // lamiera grecata verticale: greche trapezoidali ogni 60 cm
    const W = 256, H = 64, TU = 2.4, TV = 0.6;
    out = bakeTexture(W, H, TU, TV, 0.08, (x) => {
      const t = (x / W * TU / 0.6) % 1, ridge = sm(0.12, 0.28, t) * (1 - sm(0.62, 0.78, t));
      return [205 + 35 * ridge - 18 * (t > 0.28 && t < 0.4 ? 1 : 0), ridge];
    });
  } else if (kind === 'louvres') {
    // lamelle orizzontali inclinate ogni 90 cm, con l'ombra sotto
    const W = 64, H = 256, TU = 0.8, TV = 3.6;
    out = bakeTexture(W, H, TU, TV, 0.12, (x, y) => {
      const t = (y / H * TV / 0.9) % 1;
      const slat = t < 0.72 ? 0.35 + 0.65 * (t / 0.72) : 0;
      const g = t < 0.72 ? 200 + 45 * (t / 0.72) : 110;
      return [g, slat];
    });
  } else if (kind === 'windows') {
    // un piano ogni 4 m: fascia piena e nastro di finestre scure con i montanti ogni 1,5 m
    const W = 384, H = 256, TU = 6, TV = 4;
    out = bakeTexture(W, H, TU, TV, 0.06, (x, y) => {
      const mx = x / W * TU, my = (1 - y / H) * TV, inWin = my > 1.3 && my < 3.1;
      const mull = Math.min(mx % 1.5, 1.5 - (mx % 1.5)) < 0.06;
      if (inWin && !mull) {
        const refl = 0.75 + 0.35 * (my - 1.3) / 1.8;
        return [52 * refl, 64 * refl, 78 * refl, 0];
      }
      const sill = Math.abs(my - 1.3) < 0.08 ? 0.92 : 1;
      return [228 * sill * (0.95 + 0.05 * grain(x, y, 12, W, H, 8)), inWin ? 0.6 : 1];
    });
  } else if (kind === 'arches') {
    // portico di archi a tutto sesto (5 m) alto 9 m e sopra muro con finestre quadrate; la tela copre un piano alto 12 m
    const W = 256, H = 512, TU = 5, TV = 12;
    out = bakeTexture(W, H, TU, TV, 0.25, (x, y) => {
      const mx = x / W * TU, my = (1 - y / H) * TV, cx = TU / 2, r = 1.9, pier = 0.6;
      const inArch = Math.abs(mx - cx) < r && (my < 6.5 || Math.hypot(mx - cx, my - 6.5) < r);
      const win = Math.abs(mx - cx) < 0.7 && my > 9.6 && my < 11.2;
      if (inArch) return [60, 66, 74, 0];
      if (win) return [70, 80, 92, 0.2];
      const cornice = Math.abs(my - 8.9) < 0.18 ? 1 : 0.85, g = 232 * (0.95 + 0.05 * grain(x, y, 8, W, H, 12));
      return [g * (cornice > 0.9 ? 1.02 : 1), g, g, cornice];
    });
  } else {
    // intonaco: quasi liscio, grana leggera e qualche macchia
    const W = 256, H = 256;
    out = bakeTexture(W, H, 6, 6, 0.01, (x, y) => {
      const n = 0.7 * grain(x, y, 8, W, H, 13) + 0.3 * grain(x, y, 48, W, H, 14);
      return [222 + 26 * n, n];
    });
  }
  wallTexCache.set(kind, out);
  return out;
}

/**
 * Texture dei pavimenti (chiare, da tingere col colore scelto, con il rilievo): gomma della pista, resina, cemento,
 * piastrelle, sampietrini, asfalto, prato. Dimensioni vere in metri.
 */
const floorTexCache = new Map();
function floorTexture(kind) {
  if (floorTexCache.has(kind)) return floorTexCache.get(kind);
  const sm = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  let out;
  if (kind === 'tartan') {
    // gomma a granuli: puntini chiari e scuri fitti, appena ruvida
    out = bakeTexture(256, 256, 2, 2, 0.006, (x, y) => {
      const n = cellRnd(x | 0, y | 0, 41), g = grain(x, y, 32, 256, 256, 42);
      return [214 + 30 * (n - 0.5) + 18 * (g - 0.5), n];
    });
  } else if (kind === 'resin') {
    out = bakeTexture(128, 128, 4, 4, 0.002, (x, y) => [232 + 14 * (grain(x, y, 8, 128, 128, 43) - 0.5), 0.5]);
  } else if (kind === 'concrete') {
    // lastre 2 x 2 m, giunti sottili, macchie
    out = bakeTexture(256, 256, 4, 4, 0.01, (x, y) => {
      const mx = x / 256 * 4, my = y / 256 * 4, px = mx % 2, py = my % 2, edge = Math.min(px, 2 - px, py, 2 - py);
      const joint = 1 - sm(0.012, 0.03, edge), tone = 0.93 + 0.05 * cellRnd(Math.floor(mx / 2), Math.floor(my / 2), 44) + 0.06 * (grain(x, y, 24, 256, 256, 45) - 0.5);
      return [228 * tone * (1 - 0.35 * joint), 1 - joint];
    });
  } else if (kind === 'tiles') {
    // piastrelle 60 cm con le fughe chiare
    out = bakeTexture(256, 256, 2.4, 2.4, 0.006, (x, y) => {
      const mx = x / 256 * 2.4, my = y / 256 * 2.4, px = mx % 0.6, py = my % 0.6, edge = Math.min(px, 0.6 - px, py, 0.6 - py);
      const grout = 1 - sm(0.006, 0.014, edge), v = cellRnd(Math.floor(mx / 0.6), Math.floor(my / 0.6), 46);
      return [(218 + 26 * v) * (1 - grout) + 246 * grout, 1 - grout];
    });
  } else if (kind === 'cobbles') {
    // sampietrini (più grandi del vero per vederli): file sfalsate, bombati, fughe scure
    out = bakeTexture(256, 256, 2.4, 2.4, 0.04, (x, y) => {
      const S = 0.3, mx = x / 256 * 2.4, my = y / 256 * 2.4, row = Math.floor(my / S), off = (row % 2) * S / 2;
      const px = ((mx + off) % S + S) % S, py = my % S, edge = Math.min(px, S - px, py, S - py), col = Math.floor((mx + off) / S);
      const h = sm(0.0, 0.05, edge), v = cellRnd(col, row, 47);
      return [(150 + 80 * v) * (0.55 + 0.45 * h), h];
    });
  } else if (kind === 'plaza') {
    // lastre di granito 1,2 x 0,6 m a correre (file sfalsate), toni appena diversi, fughe sottili e una fascia più scura
    // ogni 4,8 m
    out = bakeTexture(256, 256, 4.8, 4.8, 0.008, (x, y) => {
      const mx = x / 256 * 4.8, my = y / 256 * 4.8, row = Math.floor(my / 0.6), off = (row % 2) * 0.6;
      const px = ((mx + off) % 1.2 + 1.2) % 1.2, py = my % 0.6, edge = Math.min(px, 1.2 - px, py, 0.6 - py);
      const joint = 1 - sm(0.008, 0.02, edge), v = cellRnd(Math.floor((mx + off) / 1.2), row, 52);
      const band = row % 8 === 0 ? 0.82 : 1, speck = cellRnd(x | 0, y | 0, 53) > 0.9 ? 0.94 : 1;
      return [(214 + 30 * v) * band * speck * (1 - 0.3 * joint), 1 - joint];
    });
  } else if (kind === 'asphalt') {
    out = bakeTexture(256, 256, 3, 3, 0.004, (x, y) => {
      const n = cellRnd(x | 0, y | 0, 48), g = grain(x, y, 12, 256, 256, 49);
      return [200 + 40 * (n > 0.93 ? 1 : 0) + 20 * (g - 0.5) + 10 * (n - 0.5), n];
    });
  } else {
    // prato: fili corti in tante sfumature e qualche chiazza
    out = bakeTexture(256, 256, 3, 3, 0.01, (x, y) => {
      const n = cellRnd(x | 0, (y / 3) | 0, 50), g = grain(x, y, 6, 256, 256, 51);
      return [205 + 40 * (n - 0.5) + 30 * (g - 0.5), n];
    });
  }
  floorTexCache.set(kind, out);
  return out;
}

/**
 * Texture degli ingressi in coordinate del mondo (triplanar, chiare attorno a 1 da moltiplicare sul colore): pietra a
 * blocchi (arco e torri), pannelli di cemento prefabbricato (portale e pensilina), pannelli di metallo verniciato (parti
 * del colore dell'ingresso). Lato della ripetizione in metri: tile.
 */
const entTexCache = new Map();
function entranceTexture(kind) {
  if (entTexCache.has(kind)) return entTexCache.get(kind);
  const sm = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  let out;
  if (kind === 'ashlar') {
    // blocchi 1,2 x 0,6 m a corsi sfalsati: toni diversi per blocco, bordi appena smussati, fughe di malta incassate,
    // grana fine, qualche venatura e lo sporco che cola sotto ogni corso
    out = bakeTexture(256, 256, 4.8, 4.8, 0, (x, y) => {
      const mx = x / 256 * 4.8, my = y / 256 * 4.8, row = Math.floor(my / 0.6), off = (row % 2) * 0.6;
      const px = ((mx + off) % 1.2 + 1.2) % 1.2, py = my % 0.6, edge = Math.min(px, 1.2 - px, py, 0.6 - py);
      const joint = 1 - sm(0.012, 0.03, edge), bevel = 1 - sm(0.03, 0.07, edge), v = cellRnd(Math.floor((mx + off) / 1.2), row, 71);
      const g = grain(x, y, 24, 256, 256, 72), fine = cellRnd(x | 0, y | 0, 73), vein = grain(x * 0.6 + y * 0.3, y, 10, 256, 256, 74);
      const dirt = sm(0.35, 0.6, py / 0.6) * 0.05;
      const tone = 0.86 + 0.14 * v + 0.07 * (g - 0.5) + 0.05 * (fine - 0.5) - 0.06 * Math.max(0, vein - 0.62) - dirt - 0.05 * bevel;
      return [Math.min(255, 240 * tone * (1 - 0.3 * joint)), 1 - joint];
    });
  } else if (kind === 'precast') {
    // lastre di cemento prefabbricato 3 x 1,5 m con le fughe scure, toni appena diversi, i fori dei distanziatori e
    // le macchie dell'acqua
    out = bakeTexture(256, 256, 6, 6, 0, (x, y) => {
      const mx = x / 256 * 6, my = y / 256 * 6, px = mx % 3, py = my % 1.5, edge = Math.min(px, 3 - px, py, 1.5 - py);
      const joint = 1 - sm(0.01, 0.028, edge), v = cellRnd(Math.floor(mx / 3), Math.floor(my / 1.5), 75);
      const hx = (px % 0.75) - 0.375, hy = (py % 0.75) - 0.375, hole = Math.hypot(hx, hy) < 0.03 ? 0.75 : 1;
      const blot = grain(x, y, 6, 256, 256, 76), fine = cellRnd(x | 0, y | 0, 77), streak = grain(x, y * 0.1, 32, 256, 256, 78);
      const tone = 0.92 + 0.06 * v + 0.08 * (blot - 0.5) + 0.05 * (fine - 0.5) - 0.07 * Math.max(0, streak - 0.6);
      return [Math.min(255, 242 * tone * hole * (1 - 0.4 * joint)), 1 - joint];
    });
  } else {
    // pannelli di metallo 2,4 x 1,2 m: giunti scuri sottili, riflesso un po' diverso da un pannello all'altro e la
    // spazzolatura orizzontale
    out = bakeTexture(256, 256, 4.8, 4.8, 0, (x, y) => {
      const mx = x / 256 * 4.8, my = y / 256 * 4.8, px = mx % 2.4, py = my % 1.2, edge = Math.min(px, 2.4 - px, py, 1.2 - py);
      const joint = 1 - sm(0.008, 0.022, edge), v = cellRnd(Math.floor(mx / 2.4), Math.floor(my / 1.2), 79);
      const brush = grain(x * 0.05, y, 64, 256, 256, 80);
      const tone = 0.93 + 0.08 * v + 0.04 * (brush - 0.5) + 0.03 * (py / 1.2 - 0.5);
      return [Math.min(255, 245 * tone * (1 - 0.5 * joint)), 1 - joint];
    });
  }
  entTexCache.set(kind, out);
  return out;
}

/**
 * Vetrata dell'atrio (3 x 6 m): lastre larghe 1,5 m con i montanti in alluminio, il traverso a 3 m e sotto le porte con
 * le maniglie; il vetro riflette il cielo (più chiaro in alto) e lascia vedere l'atrio. glow: quanto si accende di notte
 * (l'atrio illuminato sotto, più tenue sopra).
 */
let lobbyCache = null;
function lobbyGlassCanvas() {
  if (lobbyCache) return lobbyCache;
  const W = 128, H = 256, px = W / 3, mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const map = mk(), glow = mk(), m = map.getContext('2d'), g = glow.getContext('2d');
  for (let i = 0; i < 2; i++) {
    const x0 = i * 1.5 * px, w = 1.5 * px;
    // sopra: vetro che riflette il cielo, con un riflesso obliquo
    const sky = m.createLinearGradient(0, 0, 0, H / 2);
    sky.addColorStop(0, '#a9bccb'); sky.addColorStop(1, '#4e6070');
    m.fillStyle = sky; m.fillRect(x0, 0, w, H / 2);
    m.fillStyle = 'rgba(255,255,255,0.10)';
    m.beginPath(); m.moveTo(x0 + w * 0.15, 0); m.lineTo(x0 + w * 0.45, 0); m.lineTo(x0 + w * 0.05, H / 2); m.lineTo(x0 - w * 0.25, H / 2); m.fill();
    // sotto: l'atrio (più scuro e caldo) con le sagome dei pilastri dentro
    const lob = m.createLinearGradient(0, H / 2, 0, H);
    lob.addColorStop(0, '#3e4650'); lob.addColorStop(0.75, '#2a2f36'); lob.addColorStop(1, '#22262b');
    m.fillStyle = lob; m.fillRect(x0, H / 2, w, H / 2);
    m.fillStyle = 'rgba(15,18,22,0.55)'; m.fillRect(x0 + w * (0.2 + 0.4 * i), H / 2 + 4, 5, H / 2 - 4);
    m.fillStyle = 'rgba(255,240,215,0.18)'; m.fillRect(x0, H / 2 + 6, w, 4); // luci del soffitto dell'atrio
    // porte: divisione a metà e maniglie
    m.fillStyle = '#9aa2aa'; m.fillRect(x0 + w / 2 - 1, H / 2, 2, H / 2);
    m.fillStyle = '#d7dbdf'; m.fillRect(x0 + w / 2 - 6, H * 0.76, 2, 18); m.fillRect(x0 + w / 2 + 4, H * 0.76, 2, 18);
    g.fillStyle = '#6a6a6a'; g.fillRect(x0, 0, w, H / 2);
    const gl = g.createLinearGradient(0, H / 2, 0, H);
    gl.addColorStop(0, '#ffffff'); gl.addColorStop(1, '#b8b8b8');
    g.fillStyle = gl; g.fillRect(x0, H / 2, w, H / 2);
  }
  // montanti, traverso e zoccolo in alluminio (spenti di notte)
  for (const [c, col] of [[m, '#c3c9cf'], [g, '#000000']]) {
    c.fillStyle = col;
    for (const x of [0, 1.5 * px, W]) c.fillRect(x - 2, 0, 4, H);
    c.fillRect(0, H / 2 - 3, W, 6); c.fillRect(0, 0, W, 2); c.fillRect(0, H - 4, W, 4);
  }
  lobbyCache = { map, glow, tileU: 3, tileV: 6 };
  return lobbyCache;
}

/** Lamelle d'alluminio orizzontali (passo 0,4 m) davanti al vetro scuro, con i montanti ogni 1,5 m: 3 x 2,4 m. */
let louvreTexCache = null;
function louvreTexture() {
  if (louvreTexCache) return louvreTexCache;
  const sm = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  louvreTexCache = bakeTexture(96, 192, 3, 2.4, 0.06, (x, y) => {
    const mx = x / 96 * 3, my = y / 192 * 2.4, f = (my % 0.4) / 0.4, mull = Math.min(mx % 1.5, 1.5 - (mx % 1.5)) < 0.04;
    if (mull) return [150, 158, 166, 0.9];
    // lamella: in alto la faccia chiara che prende la luce, sotto l'ombra, poi il vetro scuro
    const fin = f < 0.55, h = fin ? Math.sin(f / 0.55 * Math.PI) : 0;
    const v = cellRnd(Math.floor(my / 0.4), Math.floor(mx / 1.5), 81) * 10;
    if (fin) { const t = 1 - f / 0.55; return [128 + 70 * t + v, 136 + 70 * t + v, 145 + 70 * t + v, h]; }
    return [26 + 10 * sm(0.55, 1, f), 31 + 10 * sm(0.55, 1, f), 38 + 12 * sm(0.55, 1, f), 0];
  });
  return louvreTexCache;
}

/**
 * Cemento/pietra liscia (grigio chiaro attorno a 1 da moltiplicare): macchie larghe, colature verticali, grana fine e
 * giunti appena visibili. Si applica in coordinate del mondo (triplanar): va bene su cilindri e rampe senza coordinate.
 */
let stoneCache = null;
function stoneTexture() {
  if (stoneCache) return stoneCache;
  stoneCache = bakeTexture(256, 256, 4, 4, 0.01, (x, y) => {
    const blot = grain(x, y, 4, 256, 256, 61), mid = grain(x, y, 12, 256, 256, 62), fine = cellRnd(x | 0, y | 0, 63);
    const streak = grain(x, y * 0.08, 24, 256, 256, 64), joint = (y % 128) < 1.2 || (x % 256) < 1.2 ? 0.9 : 1;
    const v = 236 + 36 * (blot - 0.5) + 18 * (mid - 0.5) + 12 * (fine - 0.5) - 26 * Math.max(0, streak - 0.55);
    return [Math.min(255, v * joint), 0.5];
  });
  return stoneCache;
}

/** Texture in coordinate del mondo (triplanar), moltiplicata sul colore: una ripetizione ogni 1/scale metri. */
function triplanar(mat, tex, scale) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.triMap = { value: tex };
    sh.vertexShader = 'varying vec3 vTriPos;\nvarying vec3 vTriNrm;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  vec4 triP = vec4(transformed, 1.0);
  vec3 triN = objectNormal;
  #ifdef USE_INSTANCING
    triP = instanceMatrix * triP;
    triN = mat3(instanceMatrix) * triN;
  #endif
  vTriPos = (modelMatrix * triP).xyz;
  vTriNrm = mat3(modelMatrix) * triN;`);
    sh.fragmentShader = 'uniform sampler2D triMap;\nvarying vec3 vTriPos;\nvarying vec3 vTriNrm;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  vec3 triW = pow(abs(normalize(vTriNrm)), vec3(4.0));
  triW /= (triW.x + triW.y + triW.z + 1e-5);
  vec3 triQ = vTriPos * ${scale.toFixed(4)};
  vec3 triC = texture2D(triMap, triQ.zy).rgb * triW.x + texture2D(triMap, triQ.xz).rgb * triW.y + texture2D(triMap, triQ.xy).rgb * triW.z;
  diffuseColor.rgb *= triC * 1.07;`);
  };
  mat.customProgramCacheKey = () => 'tri' + scale;
}

/** Texture delle facciate a vetri e a pannelli (dimensioni vere in metri). */
const facadeTexCache = new Map();
function facadeTexture(kind) {
  if (facadeTexCache.has(kind)) return facadeTexCache.get(kind);
  const sm = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  let out;
  if (kind === 'glass') {
    // un piano ogni 4 m: parapetto pieno scuro in basso, poi vetro che riflette il cielo (più chiaro in alto),
    // lastre larghe 1,6 m appena diverse tra loro e un montante sottile
    const W = 192, H = 256, TU = 4.8, TV = 4;
    out = bakeTexture(W, H, TU, TV, 0.02, (x, y) => {
      const mx = x / W * TU, my = (1 - y / H) * TV, pane = Math.floor(mx / 1.6);
      if (my < 0.95) return [38, 42, 48, 1];
      const t = (my - 0.95) / (TV - 0.95), v = cellRnd(pane, 0, 31) * 0.12;
      const mull = Math.min(mx % 1.6, 1.6 - (mx % 1.6)) < 0.035;
      if (mull) return [120, 128, 136, 1];
      return [52 + 70 * t + 40 * v, 66 + 82 * t + 40 * v, 82 + 92 * t + 40 * v, 0];
    });
  } else {
    // pannelli compositi 2,5 x 5 m (bianchi, si tingono col colore), giunti scuri incassati e un riflesso diagonale
    const W = 256, H = 512, TU = 5, TV = 10;
    out = bakeTexture(W, H, TU, TV, 0.04, (x, y) => {
      const mx = x / W * TU, my = (1 - y / H) * TV, px = mx % 2.5, py = my % 5;
      const edge = Math.min(px, 2.5 - px, py, 5 - py), joint = 1 - sm(0.02, 0.06, edge);
      const sheen = 0.9 + 0.1 * Math.sin((px * 0.36 + py * 0.15) * Math.PI) + 0.05 * cellRnd(Math.floor(mx / 2.5), Math.floor(my / 5), 33);
      return [238 * sheen * (1 - 0.6 * joint), 1 - joint];
    });
  }
  facadeTexCache.set(kind, out);
  return out;
}

/**
 * Vetrate a piani (Wembley): un piano ogni 4 m con in basso la fascia argento (davanti alla soletta) e sopra il vetro
 * verde-azzurro a lastre da 1,5 m, montanti chiari e un traverso; il vetro riflette il cielo (più chiaro in alto, nuvole
 * e lastre appena diverse) e lascia intravedere dentro (soffitto con le luci, qualche tenda). emissive: di notte si
 * accendono solo gli interni (non la fascia), con piani e lastre più o meno illuminati.
 */
let curtainTexCache = null;
function curtainTexture() {
  if (curtainTexCache) return curtainTexCache;
  const W = 384, H = 512, TU = 6, TV = 8, sm = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  const PANE = 1.5, FLOOR = 4, SPAN = 0.85, TRANSOM = 3.05;
  const noise = (x, y) => { // nuvole riflesse: somma di onde (si ripete sulla tela)
    const a = Math.sin((x / TU) * 2 * Math.PI * 2 + 1.3) * Math.sin((y / TV) * 2 * Math.PI + 0.4);
    const b = Math.sin((x / TU) * 2 * Math.PI * 3 + (y / TV) * 2 * Math.PI * 2);
    return 0.5 + 0.3 * a + 0.2 * b;
  };
  const at = (x, y) => {
    const mx = x / W * TU, my = (1 - y / H) * TV, fl = Math.floor(my / FLOOR), fy = my - fl * FLOOR, pane = Math.floor(mx / PANE), px = mx - pane * PANE;
    if (fy < SPAN) {
      // fascia argento con una scanalatura in mezzo e i giunti ogni 3 m
      const groove = Math.abs(fy - SPAN / 2) < 0.03 ? 0.82 : 1, joint = Math.min(mx % 3, 3 - (mx % 3)) < 0.02 ? 0.8 : 1;
      const g = (206 + 24 * (fy / SPAN)) * groove * joint;
      return { c: [g, g + 3, g + 6], h: 1, glow: 0 };
    }
    const mull = Math.min(px, PANE - px) < 0.045, tr = Math.abs(fy - TRANSOM) < 0.04 || fy < SPAN + 0.05 || fy > FLOOR - 0.05;
    if (mull || tr) { const g = mull ? 196 : 184; return { c: [g, g + 2, g + 6], h: 0.8, glow: 0 }; }
    const r = cellRnd(pane, fl, 57), t = (fy - SPAN) / (FLOOR - SPAN), cl = noise(mx, my);
    // dentro: soffitto più chiaro in alto con le file di luci, in basso più scuro (persone, arredi); a volte una tenda
    const inside = 0.35 + 0.45 * sm(0.55, 0.95, t) + (Math.abs(fy - 3.55) < 0.05 && px % 0.5 < 0.28 ? 0.6 : 0);
    const blind = r > 0.86 && t > 0.55 ? 0.35 : 0;
    // riflesso: cielo più chiaro in alto, nuvole, ogni lastra appena inclinata in modo diverso
    const refl = 0.42 + 0.4 * t + 0.3 * (cl - 0.5) + 0.12 * (r - 0.5);
    const mixIn = 0.34;
    const R = (38 + 92 * refl) * (1 - mixIn) + (44 + 120 * inside + 120 * blind) * mixIn;
    const G = (92 + 104 * refl) * (1 - mixIn) + (46 + 112 * inside + 108 * blind) * mixIn;
    const B = (104 + 110 * refl) * (1 - mixIn) + (46 + 92 * inside + 86 * blind) * mixIn;
    // di notte: interi tratti di piano accesi o spenti, più luce in alto (soffitto)
    const lr = cellRnd(Math.floor(pane / 4), fl, 91), lit = lr > 0.35 ? 0.7 + 0.3 * lr : 0.08;
    return { c: [R, G, B], h: 0, glow: lit * (0.25 + 0.75 * sm(0.45, 1, t)) * (1 - 0.6 * blind) };
  };
  const base = bakeTexture(W, H, TU, TV, 0.04, (x, y) => { const v = at(x, y); return [...v.c, v.h]; });
  const em = document.createElement('canvas'); em.width = W; em.height = H;
  const ctx = em.getContext('2d'), img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const g = at(x + 0.5, y + 0.5).glow, i = (y * W + x) * 4;
    img.data[i] = 255 * g; img.data[i + 1] = 214 * g; img.data[i + 2] = 160 * g; img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  curtainTexCache = { ...base, emissive: em };
  return curtainTexCache;
}

/**
 * Basamento colorato dell'Amsterdam ArenA: in basso le vetrine scure dei negozi, sopra pannelli bianchi con le grandi
 * strisce gialle a zig-zag e qualche pannello azzurro; giunti grigi. Ripetizione 16 m x 6,8 m.
 */
let arenaPodiumCache = null;
function arenaPodiumCanvas() {
  if (arenaPodiumCache) return arenaPodiumCache;
  const W = 512, H = 218, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d'), mx = W / 16, my = H / 6.8, shop = 2.6;
  ctx.fillStyle = '#f3f2ee'; ctx.fillRect(0, 0, W, H);
  // zig-zag giallo: tre strisce larghe che vanno su e giù
  ctx.fillStyle = '#f2c230';
  for (let k = -1; k < 3; k++) {
    const x0 = k * 8 * mx;
    ctx.beginPath();
    ctx.moveTo(x0, (6.8 - shop) * my); ctx.lineTo(x0 + 4 * mx, 0.4 * my); ctx.lineTo(x0 + 5.6 * mx, 0.4 * my);
    ctx.lineTo(x0 + 1.6 * mx, (6.8 - shop) * my); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x0 + 4 * mx, 0.4 * my); ctx.lineTo(x0 + 8 * mx, (6.8 - shop) * my); ctx.lineTo(x0 + 9.6 * mx, (6.8 - shop) * my);
    ctx.lineTo(x0 + 5.6 * mx, 0.4 * my); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#7fb7e0';
  for (const x of [2.2, 11.4]) ctx.fillRect(x * mx, 1.2 * my, 1.4 * mx, 1.6 * my);
  // giunti dei pannelli
  ctx.strokeStyle = 'rgba(120,122,126,0.55)'; ctx.lineWidth = 2;
  for (let x = 0; x <= 16; x += 2) { ctx.beginPath(); ctx.moveTo(x * mx, 0); ctx.lineTo(x * mx, (6.8 - shop) * my); ctx.stroke(); }
  for (const y of [0.4, 2.1]) { ctx.beginPath(); ctx.moveTo(0, y * my); ctx.lineTo(W, y * my); ctx.stroke(); }
  // vetrine in basso con i montanti e la fascia scura sopra
  ctx.fillStyle = '#3b4652'; ctx.fillRect(0, (6.8 - shop) * my, W, shop * my);
  ctx.fillStyle = '#26303a'; ctx.fillRect(0, (6.8 - shop) * my, W, 0.35 * my);
  ctx.fillStyle = '#8e969e';
  for (let x = 0; x <= 16; x += 2) ctx.fillRect(x * mx - 2, (6.8 - shop + 0.35) * my, 4, (shop - 0.35) * my);
  arenaPodiumCache = c;
  return c;
}

/**
 * Edificio d'ingresso dell'Amsterdam ArenA: piano terra vetrato scuro coi montanti, sopra piani di pannelli grigi e bianchi
 * con le strisce gialle in diagonale e le finestre a nastro. Ripetizione 16 m x 14 m (il piano terra in basso).
 */
let arenaOfficeCache = null;
function arenaOfficeCanvas() {
  if (arenaOfficeCache) return arenaOfficeCache;
  const W = 512, H = 448, mx = W / 16, my = H / 14, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d'), Y = (m) => H - m * my; // metri da terra → pixel
  ctx.fillStyle = '#d9dbdc'; ctx.fillRect(0, 0, W, H);
  // piani: ogni 3,4 m sopra il piano terra (4,2 m), pannelli grigi alternati e strisce gialle a parallelogramma
  for (let f = 0; f < 3; f++) {
    const y0 = 4.2 + f * 3.4, y1 = y0 + 3.4;
    for (let k = 0; k < 8; k++) {
      ctx.fillStyle = (k + f) % 2 ? '#b9bcbf' : '#e7e8e9';
      ctx.fillRect(k * 2 * mx, Y(y1), 2 * mx, 3.4 * my);
    }
    ctx.fillStyle = '#e9b92e';
    for (let k = -1; k < 9; k++) {
      const x0 = (k * 2 + (f % 2) * 1) * mx;
      ctx.beginPath(); ctx.moveTo(x0, Y(y0)); ctx.lineTo(x0 + 0.7 * mx, Y(y0)); ctx.lineTo(x0 + 2 * mx, Y(y1)); ctx.lineTo(x0 + 1.3 * mx, Y(y1)); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#3a4550';
    for (let k = 0; k < 8; k++) if ((k + f) % 3) ctx.fillRect((k * 2 + 0.35) * mx, Y(y0 + 2.6), 1.1 * mx, 1.3 * my);
    ctx.fillStyle = '#8a8f94'; ctx.fillRect(0, Y(y0) - 3, W, 6);
  }
  // piano terra vetrato
  ctx.fillStyle = '#2f3a45'; ctx.fillRect(0, Y(4.2), W, 4.2 * my);
  ctx.fillStyle = '#56636f'; ctx.fillRect(0, Y(4.2), W, 0.5 * my);
  ctx.fillStyle = '#9aa1a8';
  for (let x = 0; x <= 16; x += 1.6) ctx.fillRect(x * mx - 2, Y(4.2), 4, 4.2 * my);
  arenaOfficeCache = c;
  return c;
}

/** Lame del Bernabéu: tetto (lame concentriche) e facciata (lame orizzontali larghe con lo scuro tra una e l'altra). */
const bladesTexCache = new Map();
function bladesTexture(kind) {
  if (bladesTexCache.has(kind)) return bladesTexCache.get(kind);
  let out;
  if (kind === 'roof') {
    // lame da 1 m che girano tutto intorno, fuga sottile scura
    out = bakeTexture(16, 256, 2, 3, 0.1, (x, y) => {
      const t = (y / 256 * 3) % 1, gap = t > 0.9;
      const h = gap ? 0 : Math.sin(Math.PI * t / 0.9);
      return [gap ? 90 : 180 + 72 * h, h];
    });
  } else {
    // lame da 1 m con 35 cm di scuro tra una e l'altra (si vede la struttura dietro); giunto leggero ogni 3 m
    out = bakeTexture(96, 256, 3, 1.35, 0.25, (x, y) => {
      const t = (1 - y / 256) * 1.35, gap = t > 1.0, joint = (x % 96) < 1.2;
      if (gap) return [78, 84, 92, 0];
      const k = t / 1.0, h = Math.sin(Math.PI * k);
      return [(178 + 77 * (0.45 + 0.55 * k) * (0.7 + 0.3 * h)) * (joint ? 0.88 : 1), h];
    });
  }
  bladesTexCache.set(kind, out);
  return out;
}

const cushionCache = new Map(); // le tele si calcolano una volta sola (le texture si rifanno a ogni ricostruzione)
function cushionTexture(kind) {
  if (cushionCache.has(kind)) return cushionCache.get(kind);
  const C = CUSHIONS[kind], { W, H } = C;
  // per il cuscino in cui cade il pixel: r = 0 al centro e 1 sulla giuntura, h = quanto è gonfio (liscio, senza
  // pieghe al centro: prodotto delle distanze dai lati opposti)
  const cushionAt = {
    rhombus: (x, y) => {
      // centro della tela o angolo più vicino; il rombo ruotato di 45° è un quadrato |p|, |q| <= 1
      const one = (dx, dy) => { const s = dx / (W / 2), t = dy / (H / 2), p = s + t, q = s - t; return [Math.abs(s) + Math.abs(t), Math.max(0, (1 - p * p) * (1 - q * q))]; };
      const a = one(x - W / 2, y - H / 2), b = one(Math.min(x, W - x), Math.min(y, H - y));
      return a[0] < b[0] ? a : b;
    },
    hex: (x, y) => {
      const A = W / 2; // esagoni a punta in su: centri al centro e negli angoli della tela
      const one = (dx, dy) => {
        const e = [dx / A, (0.5 * dx + 0.866 * dy) / A, (0.5 * dx - 0.866 * dy) / A];
        return [Math.max(...e.map(Math.abs)), Math.max(0, e.reduce((m, v) => m * (1 - v * v), 1))];
      };
      const a = one(x - W / 2, y - H / 2), b = one(Math.min(x, W - x), Math.min(y, H - y));
      return a[0] < b[0] ? a : b;
    },
    stripes: (x, y) => { const t = 2 * y / H - 1; return [Math.abs(t), 1 - t * t]; },
    quilt: (x, y) => {
      // cuscino rettangolare: più gonfio verso l'apertura, schiacciato contro la giuntura verso fuori
      const s = 2 * x / W - 1, t = 2 * y / H - 1;
      return [Math.max(Math.abs(s), Math.abs(t)), Math.max(0, (1 - s * s) ** 0.5 * (1 - t * t) ** 0.8 * (1 + 0.45 * t))];
    },
    scales: (x, y) => {
      // file sfalsate di cerchi: ogni fila copre quella prima (sopra c'è il cerchio più in basso che contiene il pixel)
      const R = W / 4;
      for (const [cy, xs] of [[1.5 * H, [W / 4, 3 * W / 4]], [H, [0, W / 2, W]], [H / 2, [W / 4, 3 * W / 4]], [0, [0, W / 2, W]], [-H / 2, [W / 4, 3 * W / 4]]]) {
        for (const cx of xs) {
          const r = Math.hypot(x - cx, y - cy) / R;
          if (r < 1) return [r, 1 - r * r];
        }
      }
      return [1, 0];
    }
  }[kind];
  const hgt = new Float32Array(W * H), rr = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const [r, f] = cushionAt(x + 0.5, y + 0.5);
      rr[y * W + x] = Math.min(1, r);
      hgt[y * W + x] = Math.pow(f, 0.45);
    }
  }
  const make = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
  const map = make(), nrm = make();
  const mctx = map.getContext('2d'), nctx = nrm.getContext('2d');
  const mi = mctx.createImageData(W, H), ni = nctx.createImageData(W, H);
  const su = C.bulge / (2 * C.tileU / W), sv = C.bulge / (2 * C.tileV / H); // pendenza in metri per metro
  const smooth = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x, r = rr[i], h = hgt[i];
      // colore: bianco, più scuro verso le giunture (ombra tra un cuscino e l'altro), giunture argento
      const ao = 0.8 + 0.2 * Math.sqrt(Math.min(1, h)), seam = C.seam || 0.95, j = smooth(seam, seam + 0.035 * (1 - seam) / 0.05, r), [jr, jg, jb] = C.joint || [138, 146, 156];
      const base = 246 * ao;
      mi.data[i * 4] = base * (1 - j) + jr * j;
      mi.data[i * 4 + 1] = (base + 1) * (1 - j) + jg * j;
      mi.data[i * 4 + 2] = (base + 3) * (1 - j) + jb * j;
      mi.data[i * 4 + 3] = 255;
      // rilievo: la tela va verso il basso, la texture verso l'alto (v)
      const gx = (hgt[y * W + (x + 1) % W] - hgt[y * W + (x - 1 + W) % W]) * su;
      const gy = (hgt[((y + 1) % H) * W + x] - hgt[((y - 1 + H) % H) * W + x]) * sv;
      const nx = -gx, ny = gy, l = Math.hypot(nx, ny, 1);
      ni.data[i * 4] = (nx / l * 0.5 + 0.5) * 255;
      ni.data[i * 4 + 1] = (ny / l * 0.5 + 0.5) * 255;
      ni.data[i * 4 + 2] = (1 / l * 0.5 + 0.5) * 255;
      ni.data[i * 4 + 3] = 255;
    }
  }
  mctx.putImageData(mi, 0, 0);
  nctx.putImageData(ni, 0, 0);
  const out = { canvas: map, normal: nrm, tileU: C.tileU, tileV: C.tileV };
  cushionCache.set(kind, out);
  return out;
}

/**
 * Ombre delle travi sotto i cuscini trasparenti (si intravedono anche dall'alto): righe scure a raggiera ogni `period`
 * ripetizioni della texture lungo la pianta.
 */
function clearRibsShader(mat, period) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.ribPeriod = { value: period };
    sh.fragmentShader = 'uniform float ribPeriod;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
  float ribU = vMapUv.x / ribPeriod, ribF = abs(fract(ribU + 0.5) - 0.5) * ribPeriod, ribW = max(0.07, fwidth(vMapUv.x) * 1.5);
  float ribLine = 1.0 - smoothstep(ribW * 0.5, ribW * 1.5, ribF);
  diffuseColor.rgb *= 1.0 - 0.5 * ribLine;`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= 1.0 - 0.5 * ribLine;');
  };
}

/** Lunghezza di una pianta (punti [x, z]). */
const outlineLength = (row) => row.reduce((l, p, i) => (i ? l + Math.hypot(p[0] - row[i - 1][0], p[1] - row[i - 1][1]) : 0), 0);

/**
 * Superficie che gira tutto intorno allo stadio con il profilo `prof` (punti d, h), dalla riga j0 alla j1;
 * rowAt(d) dà la pianta chiusa a quella distanza. Coordinate per la texture lungo la pianta (numero intero di
 * cuscini per giro, niente cuciture) e lungo il profilo. yFn(x, z, j) aggiunge una quota per punto (copertura ondulata).
 * byIndex: lungo la pianta la texture va per numero di punto (righe con gli stessi punti), non per lunghezza, e lungo il
 * profilo misura la strada vera di ogni colonna di punti (dove le righe non sono parallele i cuscini non si stirano).
 */
function sweepAround(THREE, rowAt, prof, j0, j1, yFn = null, cells = 0, byIndex = false) {
  const pos = [], uv = [], idx = [];
  let v = 0, cols = 0;
  // v misurata dall'inizio del profilo: due pezzi dello stesso profilo continuano il disegno senza scalini
  for (let j = 1; j <= j0; j++) v += Math.hypot(prof[j].d - prof[j - 1].d, prof[j].h - prof[j - 1].h) / SHELL_CELL_V;
  // stesso numero di cuscini su ogni riga (altrimenti da una riga all'altra il disegno si storce)
  if (!cells) cells = Math.max(1, Math.round(outlineLength(rowAt(prof[j0].d)) / SHELL_CELL_U));
  let vc = null, last = null; // byIndex: strada di ogni colonna dall'inizio del profilo
  for (let j = byIndex ? 0 : j0; j <= j1; j++) {
    if (j > j0) v += Math.hypot(prof[j].d - prof[j - 1].d, prof[j].h - prof[j - 1].h) / SHELL_CELL_V;
    const { d, h } = prof[j], row = rowAt(d), us = [0];
    cols = row.length;
    const ys = row.map(([x, z]) => h + (yFn ? yFn(x, z, j) : 0));
    if (byIndex) {
      if (!vc) vc = row.map(() => 0);
      else row.forEach(([x, z], i) => { vc[i] += Math.hypot(x - last[i][0], ys[i] - last[i][1], z - last[i][2]) / SHELL_CELL_V; });
      last = row.map(([x, z], i) => [x, ys[i], z]);
      if (j < j0) continue;
    }
    for (let i = 1; i < cols; i++) us.push(us[i - 1] + Math.hypot(row[i][0] - row[i - 1][0], row[i][1] - row[i - 1][1]));
    const len = us[cols - 1] || 1;
    for (let i = 0; i < cols; i++) { pos.push(row[i][0], ys[i], row[i][1]); uv.push(byIndex ? i / (cols - 1) * cells : us[i] / len * cells, byIndex ? vc[i] : v); }
  }
  for (let j = 0; j < j1 - j0; j++) {
    for (let i = 0; i < cols - 1; i++) { const a = j * cols + i, b = a + cols; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Tratti coperti dal tetto secondo la scelta (le coperture che avvolgono lo stadio restano tutto intorno). */
function coveredRuns(shape, st) {
  const gap = (p) => Math.abs(Math.atan2(Math.abs(p.z) / shape.b, Math.abs(p.x) / shape.a) - Math.PI / 4) > 0.16;
  const base = st.roofCover === 'all' ? null : {
    sectors: gap,
    stands: (p) => onLongSide(p),
    main: (p) => onLongSide(p) && p.z > 0,
    ends: (p) => !onLongSide(p),
    pick: (p) => !!st.roofSectors[sideOfPoint(p)]
  }[st.roofCover];
  // coperture mescolate: solo i settori di questo tipo (quelli scelti a mano sono coperti comunque, staccati se serve)
  const pred = st._mix ? (p) => { const sd = sideOfPoint(p); return st._mix[sd] && (st._force[sd] ? st.roofCover !== 'sectors' || gap(p) : !base || base(p)); } : base;
  if (!pred || st.roof === 'retract') return shape.runs; // il tetto apribile copre sempre tutto (travi e piloni comuni)
  return shape.runs.flatMap(run => subRuns(run, pred).map(r => ({ ...r, tiers: run.tiers })));
}

/** Posizione lungo un tratto chiuso che riparte da capo; sui tratti aperti si ferma alle estremità. */
const wrapU = (run, total, u) => (run.closed ? ((u % total) + total) % total : Math.min(Math.max(u, 0), total));

/** Direzione del bordo (tangente) a distanza d, alla posizione u: [tx, tz]. */
function tangentAt(run, cum, u, d) {
  const total = cum[cum.length - 1];
  const [xa, za] = pointAt(run, cum, wrapU(run, total, u - 0.5), d), [xb, zb] = pointAt(run, cum, wrapU(run, total, u + 0.5), d);
  const l = Math.hypot(xb - xa, zb - za) || 1;
  return [(xb - xa) / l, (zb - za) / l];
}

/**
 * Lastra da (x1, y1, z1) a (x2, y2, z2), larga w nella direzione orizzontale (nx, nz) e spessa t:
 * rampe inclinate delle torri e della facciata.
 */
function slab(out, x1, y1, z1, x2, y2, z2, nx, nz, w, t) {
  let dx = x2 - x1, dy = y2 - y1, dz = z2 - z1;
  const len = Math.hypot(dx, dy, dz) || 1;
  dx /= len; dy /= len; dz /= len;
  const ux = -nz * dy, uy = nz * dx - nx * dz, uz = nx * dy; // n × d: terna destra (d, n × d, n)
  const ul = Math.hypot(ux, uy, uz) || 1;
  boxAt(out, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2, [dx * len, dy * len, dz * len], [ux / ul * t, uy / ul * t, uz / ul * t], [nx * w, 0, nz * w]);
}

/**
 * Superfici lisce costruite a strisce, con le normali date (rampe a spirale, fasce della facciata, sbalzi delle travi):
 * a differenza dei pezzi ripetuti non hanno giunture. Il verso dei triangoli segue la normale.
 */
function surface() {
  const pos = [], nrm = [], idx = [];
  const add = (p, n) => { pos.push(p[0], p[1], p[2]); nrm.push(n[0], n[1], n[2]); return pos.length / 3 - 1; };
  const tri = (i, j, k) => {
    const ax = pos[j * 3] - pos[i * 3], ay = pos[j * 3 + 1] - pos[i * 3 + 1], az = pos[j * 3 + 2] - pos[i * 3 + 2];
    const bx = pos[k * 3] - pos[i * 3], by = pos[k * 3 + 1] - pos[i * 3 + 1], bz = pos[k * 3 + 2] - pos[i * 3 + 2];
    const d = (ay * bz - az * by) * nrm[i * 3] + (az * bx - ax * bz) * nrm[i * 3 + 1] + (ax * by - ay * bx) * nrm[i * 3 + 2];
    if (d < 0) idx.push(i, k, j); else idx.push(i, j, k);
  };
  return {
    /** Striscia tra le file di punti a e b (stessa lunghezza), con una normale per punto. */
    strip(a, b, na, nb = na) {
      const ia = a.map((p, k) => add(p, na[k])), ib = b.map((p, k) => add(p, nb[k]));
      for (let k = 0; k < a.length - 1; k++) { tri(ia[k], ib[k], ia[k + 1]); tri(ia[k + 1], ib[k], ib[k + 1]); }
    },
    /** Quadrilatero piatto p0 p1 p2 p3 con la normale verso fuori da `center`. */
    quad(p0, p1, p2, p3, center) {
      const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p3[0] - p0[0], vy = p3[1] - p0[1], vz = p3[2] - p0[2];
      let n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      const l = Math.hypot(...n) || 1, mid = [0, 1, 2].map(i => (p0[i] + p2[i]) / 2 - center[i]);
      n = n.map(v => v / l * (n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] < 0 ? -1 : 1));
      this.strip([p0, p1], [p3, p2], [n, n]);
    },
    geometry(THREE) {
      if (!idx.length) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
      g.setIndex(idx);
      return g;
    }
  };
}

/**
 * Fascia (rampa) larga dalle file di punti `inner` a `outer`, spessa t, che segue le quote dei punti:
 * faccia esterna, sopra, sotto e i due tappi. `out` = normale orizzontale verso fuori per ogni punto.
 */
function rampBand(surf, inner, outer, out, t) {
  const up = (p, dy) => [p[0], p[1] + dy, p[2]], n = inner.length;
  const lo = (a) => a.map(p => up(p, -t / 2)), hi = (a) => a.map(p => up(p, t / 2));
  surf.strip(lo(outer), hi(outer), out);
  surf.strip(hi(inner), hi(outer), inner.map(() => [0, 1, 0]));
  surf.strip(lo(inner), lo(outer), inner.map(() => [0, -1, 0]));
  for (const [k, sgn] of [[0, -1], [n - 1, 1]]) {
    const j = k === 0 ? 1 : n - 2, tx = (outer[k][0] - outer[j][0]) * -sgn, tz = (outer[k][2] - outer[j][2]) * -sgn, tl = Math.hypot(tx, tz) || 1;
    const c = [(inner[k][0] + outer[k][0]) / 2 - tx / tl, inner[k][1], (inner[k][2] + outer[k][2]) / 2 - tz / tl];
    surf.quad(up(inner[k], -t / 2), up(outer[k], -t / 2), up(outer[k], t / 2), up(inner[k], t / 2), c);
  }
}

/** Cilindro orizzontale (raggio r, lungo L) con l'asse nella direzione orizzontale (nx, nz): tamburi in cima ai piloni. */
function drumAt(out, x, y, z, nx, nz, r, L) {
  boxAt(out, x, y, z, [0, r, 0], [nx * L, 0, nz * L], [nz * r, 0, -nx * r]);
}

/** Pilone a traliccio: quattro montanti con croci su ogni faccia, alto H, alla posizione u del tratto (più largo lungo il bordo). */
function pylon(out, run, cum, u, d, H) {
  const [x, z] = pointAt(run, cum, u, d), [tx, tz] = tangentAt(run, cum, u, d);
  const sa = 2.6, sb = 1.6; // metà del lato lungo il bordo e verso fuori
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + tx * a * sa + tz * b * sb, z + tz * a * sa - tx * b * sb]);
  for (const [cx, cz] of corners) beam(out, cx, 0, cz, cx, H, cz, 0.38);
  const levels = Math.max(2, Math.round(H / 5));
  for (let k = 0; k < levels; k++) {
    const y0 = H * k / levels, y1 = H * (k + 1) / levels;
    for (let f = 0; f < 4; f++) {
      const [ax, az] = corners[f], [bx, bz] = corners[(f + 1) % 4];
      beam(out, ax, y0, az, bx, y1, bz, 0.16);
      beam(out, bx, y0, bz, ax, y1, az, 0.16);
      beam(out, ax, y1, az, bx, y1, bz, 0.2);
    }
  }
}

/** Piano del tetto lungo i tratti, con coordinate per i pannelli (u lungo il bordo, v verso fuori). */
function deckGeometry(THREE, shape, R) {
  const pos = [], uv = [], idx = [];
  for (const run of shape.runs) {
    const P = run.pts, n = P.length, base = pos.length / 3;
    const count = run.closed ? n + 1 : n; // chiuso: il primo punto ripetuto in fondo, così la texture non ha cuciture
    let u = 0;
    for (let k = 0; k < count; k++) {
      const p = P[k % n];
      if (k) { const q = P[k - 1]; u += Math.hypot(p.x - q.x, p.z - q.z); }
      for (const d of [R.dIn, R.dOut]) { pos.push(p.x + p.mx * d, R.h(d), p.z + p.mz * d); uv.push(u / ROOF_PANEL, (d - R.dIn) / ROOF_PANEL); }
    }
    for (let k = 0; k < count - 1; k++) { const a = base + k * 2, b = a + 2; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * Copertura, fari ed esterno. Restituisce i materiali da colorare, i proiettori (per la notte)
 * e dove mettere le luci notturne.
 */
/* ------------------------------------------------- superfici con le texture */
/** Numeri a caso ripetibili (le texture escono uguali a ogni disegno). */
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Colore a metà strada tra due colori #rrggbb (t = 0 il primo, 1 il secondo). */
function mixHex(a, b, t) {
  const p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16);
  const m = (s) => Math.round(((p >> s) & 255) * (1 - t) + ((q >> s) & 255) * t);
  return `rgb(${m(16)}, ${m(8)}, ${m(0)})`;
}

/** Grana fine: n puntini chiari e scuri con opacità a. */
function speckle(ctx, w, h, n, a, r) {
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = r() < 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a})`;
    ctx.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
}

/**
 * Superficie con le coordinate per le texture lungo un tratto: per ogni punto del bordo una fila dal profilo prof
 * ([{ d, h }]); u = metri lungo la linea del primo punto del profilo / tu, v = metri lungo il profilo / tv.
 * Si aggiunge all'accumulatore acc = { pos, uv, idx }.
 */
function stripUV(run, prof, acc, tu, tv) {
  const P = run.pts, n = P.length, J = prof.length, base = acc.pos.length / 3, d0 = prof[0].d;
  const vs = [0];
  for (let j = 1; j < J; j++) vs.push(vs[j - 1] + Math.hypot(prof[j].d - prof[j - 1].d, prof[j].h - prof[j - 1].h));
  const rows = run.closed ? n + 1 : n;
  let u = 0;
  for (let k = 0; k < rows; k++) {
    const p = P[k % n];
    if (k) { const q = P[k - 1]; u += Math.hypot(p.x + p.mx * d0 - q.x - q.mx * d0, p.z + p.mz * d0 - q.z - q.mz * d0); }
    for (let j = 0; j < J; j++) {
      acc.pos.push(p.x + p.mx * prof[j].d, prof[j].h, p.z + p.mz * prof[j].d);
      acc.uv.push(u / tu, vs[j] / tv);
    }
    if (k) for (let j = 0; j < J - 1; j++) {
      const a = base + (k - 1) * J + j, b = a + J;
      acc.idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
}

/** Geometria da un accumulatore { pos, uv, idx } (null se vuoto). */
function uvGeometry(THREE, acc) {
  if (!acc.idx.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(acc.pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(acc.uv, 2));
  g.setIndex(acc.idx);
  g.computeVertexNormals();
  return g;
}

/** Texture ripetuta da una tela (colore: sRGB; rilievo: lineare). */
function canvasTex(THREE, c, color = true, repeat = [1, 1]) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.repeat.set(...repeat);
  return t;
}

const CLAD_TILE = [18, 9], STONE_TILE = 6.4, GLASS_TILE = 9, ROOF_TILE = 12; // metri coperti da una tela

/**
 * Pannelli della facciata inglese (quasi bianchi, il colore li tinge): 3 x 1,5 m con tono leggermente diverso,
 * giunture scure con il filo di luce sotto e qualche colatura. Restituisce [colore, rilievo].
 */
function claddingCanvases() {
  const W = 1152, H = 576, pw = W / 6, ph = H / 6, r = rng(11);
  const c = document.createElement('canvas'), b = document.createElement('canvas');
  c.width = b.width = W; c.height = b.height = H;
  const ctx = c.getContext('2d'), bx = b.getContext('2d');
  for (let y = 0; y < H; y += ph) for (let x = 0; x < W; x += pw) {
    const v = 240 + Math.floor(r() * 14), g = ctx.createLinearGradient(0, y, 0, y + ph);
    g.addColorStop(0, `rgb(${v},${v},${v + 1})`); g.addColorStop(1, `rgb(${v - 7},${v - 7},${v - 5})`);
    ctx.fillStyle = g; ctx.fillRect(x, y, pw, ph);
  }
  for (let i = 0; i < 90; i++) {
    const x = r() * W, y = Math.floor(r() * 6) * ph + 3, l = 15 + r() * 70, g = ctx.createLinearGradient(0, y, 0, y + l);
    g.addColorStop(0, 'rgba(70,72,76,.16)'); g.addColorStop(1, 'rgba(70,72,76,0)');
    ctx.fillStyle = g; ctx.fillRect(x, y, 1.5 + r() * 3, l);
  }
  speckle(ctx, W, H, 9000, 0.035, r);
  bx.fillStyle = '#ffffff'; bx.fillRect(0, 0, W, H);
  // giunture orizzontali marcate, verticali appena accennate (i pannelli si leggono come fasce)
  for (const [cx, col, a] of [[ctx, '60,64,70', 0.32], [bx, '0,0,0', 0.7]]) {
    cx.fillStyle = `rgba(${col},${a * 0.5})`;
    for (let x = 0; x < W; x += pw) cx.fillRect(x, 0, 2, H);
    cx.fillStyle = `rgba(${col},${a})`;
    for (let y = 0; y < H; y += ph) cx.fillRect(0, y, W, 3);
  }
  ctx.fillStyle = 'rgba(255,255,255,.45)';
  for (let y = 0; y < H; y += ph) ctx.fillRect(0, y + 3, W, 1);
  return [c, b];
}

/** Pietra del basamento (quasi bianca, il colore la tinge): corsi da 0,9 m di lastre sfalsate, grana e giunti. */
function stoneCanvases() {
  const S = 512, ch = S / 7.11, bw = S / 2.67, r = rng(23);
  const c = document.createElement('canvas'), b = document.createElement('canvas');
  c.width = c.height = b.width = b.height = S;
  const ctx = c.getContext('2d'), bx = b.getContext('2d');
  bx.fillStyle = '#ffffff'; bx.fillRect(0, 0, S, S);
  for (let row = 0, y = 0; y < S; row++, y += ch) {
    for (let x = row % 2 ? -bw / 2 : 0; x < S; x += bw) {
      const v = 236 + Math.floor(r() * 16);
      ctx.fillStyle = `rgb(${v},${v - 1},${v - 4})`; ctx.fillRect(x, y, bw, ch);
      ctx.fillStyle = 'rgba(0,0,0,.14)'; ctx.fillRect(x, y, 2, ch);
      bx.fillStyle = '#000000'; bx.fillRect(x, y, 3, ch);
    }
    ctx.fillStyle = 'rgba(0,0,0,.16)'; ctx.fillRect(0, y, S, 2);
    ctx.fillStyle = 'rgba(255,255,255,.3)'; ctx.fillRect(0, y + 2, S, 1);
    bx.fillStyle = '#000000'; bx.fillRect(0, y, S, 3);
  }
  speckle(ctx, S, S, 7000, 0.04, r);
  return [c, b];
}

/**
 * Vetrate (in colore pieno): riquadri da 1,5 m con il riflesso del cielo in alto, montanti e traverso chiari.
 * Seconda tela: le luci di notte (riquadri accesi più o meno, montanti spenti).
 */
function glassCanvases() {
  const W = 768, H = 128, pw = W / 6, r = rng(5);
  const c = document.createElement('canvas'), e = document.createElement('canvas');
  c.width = e.width = W; c.height = e.height = H;
  const ctx = c.getContext('2d'), ex = e.getContext('2d');
  ex.fillStyle = '#000000'; ex.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += pw) {
    const g = ctx.createLinearGradient(0, 0, 0, H), k = r() * 0.15;
    g.addColorStop(0, `rgb(${120 + k * 100},${140 + k * 90},${160 + k * 70})`); g.addColorStop(0.45, '#3a4a5c'); g.addColorStop(1, '#18212b');
    ctx.fillStyle = g; ctx.fillRect(x, 0, pw, H);
    ctx.fillStyle = 'rgba(255,255,255,.07)';
    ctx.beginPath(); ctx.moveTo(x + pw * 0.2, H); ctx.lineTo(x + pw * 0.55, 0); ctx.lineTo(x + pw * 0.75, 0); ctx.lineTo(x + pw * 0.4, H); ctx.fill();
    const lit = r(), l = lit < 0.2 ? 0.08 : 0.45 + r() * 0.55;
    ex.fillStyle = `rgba(255,${Math.round(205 + r() * 30)},${Math.round(140 + r() * 50)},${l})`; ex.fillRect(x + 4, 6, pw - 8, H - 12);
  }
  ctx.fillStyle = '#c8cdd3';
  for (let x = 0; x < W; x += pw) ctx.fillRect(x, 0, 5, H);
  ctx.fillRect(0, 0, W, 6); ctx.fillRect(0, H - 6, W, 6); ctx.fillRect(0, H * 0.62, W, 3);
  return [c, e];
}

/** Rilievo della lamiera aggraffata: una costola ogni 0,6 m (lungo la profondità del tetto), lucernari lisci. */
function roofBumpCanvas() {
  const S = 512, step = S / 20, b = document.createElement('canvas');
  b.width = b.height = S;
  const bx = b.getContext('2d');
  bx.fillStyle = '#808080'; bx.fillRect(0, 0, S, S);
  for (let x = 0; x < S; x += step) {
    if (ROOF_LIGHTS.some(([a, w]) => x >= a * S - 1 && x < (a + w) * S)) continue;
    const g = bx.createLinearGradient(x, 0, x + 6, 0);
    g.addColorStop(0, '#808080'); g.addColorStop(0.5, '#ffffff'); g.addColorStop(1, '#808080');
    bx.fillStyle = g; bx.fillRect(x, 0, 6, S);
  }
  return b;
}
const ROOF_LIGHTS = [[0.46, 0.08]]; // lucernari: inizio e larghezza (frazioni della tela lungo la tribuna)

/** Lamiera del tetto nel colore scelto: fogli tra le costole con toni diversi, sormonti, lucernari chiari e sporco. */
function paintRoofMetal(c, color) {
  const S = c.width, step = S / 20, ctx = c.getContext('2d'), r = rng(31);
  for (let x = 0; x < S; x += step) {
    ctx.fillStyle = shade(color, 0.94 + r() * 0.12); ctx.fillRect(x, 0, step, S);
    ctx.fillStyle = shade(color, 1.35); ctx.fillRect(x, 0, 2, S);
    ctx.fillStyle = shade(color, 0.7); ctx.fillRect(x + 3, 0, 2, S);
  }
  ctx.fillStyle = 'rgba(0,0,0,.18)';
  for (let y = 0; y < S; y += S / 2) ctx.fillRect(0, y, S, 2);
  for (let i = 0; i < 26; i++) {
    const x = r() * S, y = r() * S, rad = 20 + r() * 70, g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, `rgba(0,0,0,${0.05 + r() * 0.07})`); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 60; i++) { ctx.fillStyle = `rgba(0,0,0,${0.04 + r() * 0.05})`; ctx.fillRect(r() * S, r() * S, 1.5, 30 + r() * 120); }
  for (const [a, w] of ROOF_LIGHTS) {
    const x0 = a * S, ww = w * S;
    ctx.fillStyle = mixHex(color, '#e4ecf2', 0.65); ctx.fillRect(x0, 0, ww, S);
    ctx.fillStyle = 'rgba(80,90,100,.35)';
    for (let y = 0; y < S; y += S / 12) ctx.fillRect(x0, y, ww, 2);
    ctx.fillRect(x0, 0, 2, S); ctx.fillRect(x0 + ww - 2, 0, 2, S);
  }
  speckle(ctx, S, S, 5000, 0.05, r);
}

/** Manifesti del basamento inglese: tre disegni affiancati (giocatore e numero su fondo del colore delle fasce). */
function paintPosters(c, accent, frame) {
  const ctx = c.getContext('2d'), w = c.width / 3, h = c.height;
  ctx.clearRect(0, 0, c.width, h);
  [[0.32, '7'], [0.66, '10'], [0.4, '9']].forEach(([fx, num], v) => {
    const x0 = v * w;
    ctx.fillStyle = shade(frame, 0.8); ctx.fillRect(x0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, shade(accent, 1.25)); g.addColorStop(1, shade(accent, 0.55));
    ctx.fillStyle = g; ctx.fillRect(x0 + 14, 14, w - 28, h - 28);
    ctx.fillStyle = 'rgba(255,255,255,.1)';
    ctx.beginPath(); ctx.moveTo(x0 + w * 0.15, h - 14); ctx.lineTo(x0 + w * 0.55, 14); ctx.lineTo(x0 + w * 0.75, 14); ctx.lineTo(x0 + w * 0.35, h - 14); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.font = `900 ${Math.round(h * 0.55)}px 'Arial Black', Arial, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(num, x0 + w * (fx < 0.5 ? 0.74 : 0.28), h * 0.5);
    // busto del giocatore: spalle e testa
    const cx = x0 + w * fx;
    ctx.fillStyle = 'rgba(255,255,255,.92)';
    ctx.beginPath(); ctx.ellipse(cx, h * 1.02, h * 0.36, h * 0.42, 0, Math.PI, 0); ctx.fill();
    ctx.beginPath(); ctx.arc(cx, h * 0.36, h * 0.15, 0, Math.PI * 2); ctx.fill();
  });
}

/** Stemma rotondo sul portale dell'ingresso: anello bianco, fondo del colore delle fasce e iniziali del nome dello stadio. */
function paintBadge(c, accent, name) {
  const ctx = c.getContext('2d'), s = c.width, r = s / 2;
  const initials = String(name || '').trim().split(/\s+/).filter(Boolean).map(w => w[0].toUpperCase()).join('').slice(0, 3) || 'FC';
  ctx.clearRect(0, 0, s, s);
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(r, r, r - 2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(r, r, r - 14, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#d9b45a'; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(r, r, r - 30, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `900 ${Math.round(s * (initials.length > 2 ? 0.27 : 0.36))}px 'Arial Black', Arial, sans-serif`;
  ctx.fillText(initials, r, r + s * 0.02);
}

function buildExterior(THREE, shape, st, structMat, parapetMat, own, roofOnly = false) {
  const group = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.35 });
  const lamp = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4dc, emissiveIntensity: 0.6, roughness: 0.3 });
  const box = new THREE.BoxGeometry(1, 1, 1);
  own.push(steel, lamp, box);
  // visibili da entrambi i lati come i materiali degli spalti: le facce dei profili estrusi possono guardare verso l'interno
  const accent = new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide });
  const glass = new THREE.MeshStandardMaterial({ color: 0x1f2730, roughness: 0.95 }); // opaco: lucido rifletterebbe il cielo e sembrerebbe bianco
  own.push(accent, glass);
  const dark = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide });
  // cemento/pietra liscia delle torri e delle fasce (chiaro col colore dei parapetti, scuro col cemento)
  const stoneTex = new THREE.CanvasTexture(stoneTexture().canvas);
  stoneTex.wrapS = stoneTex.wrapT = THREE.RepeatWrapping; stoneTex.anisotropy = 4;
  const stoneLight = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide });
  const stoneDark = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide });
  for (const m of [stoneLight, stoneDark]) triplanar(m, stoneTex, 0.25);
  own.push(stoneTex, stoneLight, stoneDark);
  const girderMat = new THREE.MeshStandardMaterial({ roughness: 0.55, metalness: 0.2 });
  const fenceMat = new THREE.MeshStandardMaterial({ color: 0xf0c21b, roughness: 0.6, side: THREE.DoubleSide }); // recinzione gialla (Maradona)
  own.push(fenceMat);
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 28);
  own.push(dark, girderMat, cylinder);
  const beams = [], pilasters = [], lamps = [], spots = [], windows = [], pylonXZ = []; // pylonXZ: piloni d'acciaio del tetto
  const towerCores = [], towerCaps = [], girderBeams = [], drums = [], frames = [], seams = [], sculpt = [];
  const sculptMat = new THREE.MeshStandardMaterial({ color: 0xf2f3f4, roughness: 0.5 });
  own.push(sculptMat);
  const screenFrame = new THREE.MeshStandardMaterial({ color: 0x1b1e23, roughness: 0.6, side: THREE.DoubleSide });
  const glassWall = new THREE.MeshStandardMaterial({ color: 0x2a323c, roughness: 0.25, metalness: 0.3, side: THREE.DoubleSide });
  own.push(screenFrame, glassWall);
  const bandPos = [], bandIdx = [[], [], []];
  // righe luminose: del colore scelto di giorno, accese di notte (bordi del tetto per tribuna, cima della facciata inglese)
  const glowMat = new THREE.MeshStandardMaterial({ roughness: 0.4, side: THREE.DoubleSide });
  const cladMat = new THREE.MeshStandardMaterial({ roughness: 0.55, side: THREE.DoubleSide });
  own.push(glowMat, cladMat);
  const glowPos = [], glowIdx = [[], [], []];
  // basamento e vetrate della facciata inglese (le vetrate di notte si accendono)
  const podiumMat = new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide });
  const winMat = new THREE.MeshStandardMaterial({ color: 0x26303a, roughness: 0.25, metalness: 0.3, emissive: 0xffd7a0, side: THREE.DoubleSide });
  own.push(podiumMat, winMat);
  // materiali che si accendono di notte [materiale, luce di giorno, luce di notte] e tele da ridipingere coi colori
  const nightGlow = [[glowMat, 0.15, 1.6], [winMat, 0.03, 0.85]], repaint = [];
  // materiali tinti con un colore dello stadio [materiale, chiave del colore]
  const tints = [[cladMat, 'cladding'], [podiumMat, 'podium']];
  let badge = null; // stemma con le iniziali sul portale (nascosto quando c'è il logo della squadra)
  // rivestimento del muro esterno con la texture scelta (dimensioni vere: un numero intero di ripetizioni sul giro)
  let wallMat = null, panelSkinMat = null; // materiali con la texture del muro e dei pannelli (si ricolorano)
  if (WALL_TEX_FACADES.includes(st.facade)) {
    const T = wallTexture(st.wallTexture), map = new THREE.CanvasTexture(T.canvas), nmap = new THREE.CanvasTexture(T.normal);
    for (const t of [map, nmap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
    map.colorSpace = THREE.SRGBColorSpace;
    const metal = st.wallTexture === 'metal';
    wallMat = new THREE.MeshStandardMaterial({ map, normalMap: nmap, roughness: metal ? 0.45 : 0.85, metalness: metal ? 0.3 : 0, side: THREE.DoubleSide });
    own.push(map, nmap, wallMat);
    const g = outerSkin(THREE, shape, 0.03, T.tileU, T.tileV);
    const skin = new THREE.Mesh(g, wallMat);
    skin.castShadow = skin.receiveShadow = true;
    group.add(skin);
    own.push(g);
  }

  const inst = (mat, list, geo = box) => {
    if (!list.length) return;
    const m = new THREE.InstancedMesh(geo, mat, list.length / 16);
    m.instanceMatrix.array.set(list);
    m.instanceMatrix.needsUpdate = true;
    m.frustumCulled = false;
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    own.push(m);
    return m;
  };

  // texture scelta per la copertura sul suo materiale: la ripetizione della texture originale era tileU x tileV metri
  const skinRoof = (mat, tileU, tileV, def = null) => {
    const kind = st.roofTexture === 'auto' ? def : st.roofTexture;
    if (!mat || !kind || !TEXTURE_ROOFS.includes(st.roof)) return;
    const T = roofSkin(kind), a = new THREE.CanvasTexture(T.canvas), b = new THREE.CanvasTexture(T.normal);
    for (const t of [a, b]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.repeat.set(tileU / T.tileU, tileV / T.tileV); }
    a.colorSpace = THREE.SRGBColorSpace;
    mat.map = a; mat.normalMap = b; mat.bumpMap = null;
    if (mat.emissiveMap) mat.emissiveMap = a;
    if (T.glass) { mat.transparent = true; mat.opacity = 0.45; mat.depthWrite = false; mat.roughness = 0.08; mat.metalness = 0.5; }
    else { mat.roughness = T.rough; mat.metalness = T.metal; }
    mat.needsUpdate = true;
    own.push(a, b);
  };
  const ramps = surface(), wedges = surface();
  const lights = lightsOf(st);
  let deckMat = null;
  const G = st.roof === 'girders' ? girdersOf(shape, st) : null;
  // dove stanno le torri delle rampe lungo un tratto (agli angoli, con le travi rosse, ci sono già le torri d'angolo)
  const rampStations = (run, cum) => rampUs(shape, st, run, cum);

  // dove c'è la copertura (tutto unito, per settore, solo tribune, solo curve...)
  const roofRuns = coveredRuns(shape, st);
  const roofShape = roofShapeOf(shape, st, roofRuns);
  const R = st.roof !== 'none' && !isStands(st.roof) && st.roof !== 'dragon' && !WRAP_ROOFS.includes(st.roof) ? roofOf(roofShape, st.roof, reachOf_(st)) : null;
  let shellMat = null, shellClear = null, roofDecor = null, tentGlass = null;
  if (st.roof === 'wave') {
    // copertura ondulata: sopra i cuscini a spicchi radiali, sotto la membrana chiara con le travi reticolari d'acciaio;
    // fuori la fascia bianca e, sotto la fascia, i piani in cemento a vista e l'ingresso principale
    const V = waveOf(shape, st), N = WAVE_ROW;
    const cush = cushionTexture('quilt'), tex = new THREE.CanvasTexture(cush.canvas), bump = new THREE.CanvasTexture(cush.normal);
    const bandTex = new THREE.CanvasTexture(waveBandCanvas());
    for (const t of [tex, bump, bandTex]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
    tex.colorSpace = bandTex.colorSpace = THREE.SRGBColorSpace;
    // di notte la copertura si schiarisce un poco (illuminata)
    shellMat = new THREE.MeshStandardMaterial({ map: tex, normalMap: bump, roughness: 0.4, side: THREE.FrontSide, emissive: 0x7d858e, emissiveMap: tex, emissiveIntensity: 0 });
    skinRoof(shellMat, cush.tileU, cush.tileV);
    const underMat = new THREE.MeshStandardMaterial({ map: tex, color: 0xc3c9cf, roughness: 0.85, side: THREE.BackSide });
    const bandMat = new THREE.MeshStandardMaterial({ map: bandTex, roughness: 0.35, side: THREE.DoubleSide });
    own.push(tex, bump, bandTex, shellMat, underMat, bandMat);
    // file della copertura: fascia (sotto, sopra), bordo arrotondato, tetto fino all'apertura e labbro
    const NR = 12, rowsAt = (d, y) => V.rowAt(d).map(([x, z]) => [x, y(x, z), z]);
    const bandRows = [rowsAt(V.dE, V.bandBottom), rowsAt(V.dE, (x, z) => V.edge(x, z) - 1.2),
      rowsAt(V.dE - 0.35, (x, z) => V.edge(x, z) - 0.35), rowsAt(V.dE - 1.2, V.edge)];
    const roofRows = [];
    for (let j = 0; j <= NR; j++) { const f = j / NR, d = V.dE - 1.2 + (V.dIn - V.dE + 1.2) * f; roofRows.push({ d, f, row: rowsAt(d, (x, z) => V.hAt(x, z, f)) }); }
    const lip = rowsAt(V.dIn - 0.4, (x, z) => V.hAt(x, z, 1) - 1.2);
    const strips = Math.max(24, Math.round(outlineLength(V.rowAt(V.dE)) / cush.tileU));
    const gTop = sweepRows(THREE, [...roofRows.map(r => r.row), lip], strips, cush.tileV);
    const gBand = sweepRows(THREE, bandRows, Math.round(outlineLength(V.rowAt(V.dE)) / 2.4), 40);
    const roofTop = new THREE.Mesh(gTop, shellMat), roofUnder = new THREE.Mesh(gTop, underMat), band = new THREE.Mesh(gBand, bandMat);
    roofTop.castShadow = roofTop.receiveShadow = band.castShadow = band.receiveShadow = true;
    roofUnder.receiveShadow = true;
    group.add(roofTop, roofUnder, band);
    own.push(gTop, gBand);
    roofDecor = { band: bandMat };

    // soffitto sotto il tetto (fuori non cambia niente): dall'apertura scende fino ad appoggiarsi sul muretto dietro
    // l'ultima fila, seguendo la cima degli spalti; dietro gli spalti resta piano a quella quota fino alla fascia
    const standTop = (d, x, z) => Math.max(standTopAt(shape, d), extTopAt(shape, x, z));
    const SL = standLine(shape);
    roofRows.forEach(r => {
      r.ceil = r.row.map(([x, Y, z], i) => {
        const S = SL.h(x, z), rB = SL.r(x, z), rP = Math.hypot(x, z), rL = Math.hypot(lip[i][0], lip[i][2]), YL = lip[i][1];
        let C = S;
        if (rP < rB) { const t = Math.min(1, Math.max(0, (rB - rP) / ((rB - rL) || 1))); C = S + (YL - S) * (1 - (1 - t) ** 1.6); }
        C = Math.max(C, standTop(r.d, x, z) + 0.4);
        const w = SL.w(x, z);
        return [x, Math.min(Y - 0.6, C * w + (Y - 0.6) * (1 - w)), z];
      });
    });
    // membrana chiara che lascia passare un po' di luce (di notte illuminata dai fari)
    const ceilMat = new THREE.MeshStandardMaterial({ map: tex, color: 0xe2e6ea, roughness: 0.8, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.16 });
    nightGlow.push([ceilMat, 0.16, 0.24]);
    const gCeil = sweepRows(THREE, [...roofRows.map(r => r.ceil), lip], strips, cush.tileV);
    const ceil = new THREE.Mesh(gCeil, ceilMat);
    ceil.receiveShadow = true;
    group.add(ceil);
    own.push(ceilMat, gCeil);

    // travi reticolari radiali sotto il soffitto (più alte a metà, sempre sopra gli spalti), anelli e trave lungo
    // l'apertura
    const under = (r, i, dy) => { const [x, y, z] = r.ceil[i]; return [x, y + dy, z]; };
    for (let i = 0; i < N; i += 6) {
      let prev = null;
      for (const r of roofRows) {
        const [x, y, z] = under(r, i, -0.5), depth = Math.min(0.8 + 3.4 * Math.sin(Math.PI * r.f) ** 0.8, Math.max(0.6, y - standTop(r.d, x, z) - 2.5));
        const cur = { x, z, t: y, b: y - depth };
        beam(beams, x, cur.t, z, x, cur.b, z, 0.18);
        if (prev) {
          beam(beams, prev.x, prev.t, prev.z, x, cur.t, z, 0.34);
          beam(beams, prev.x, prev.b, prev.z, x, cur.b, z, 0.3);
          beam(beams, prev.x, prev.t, prev.z, x, cur.b, z, 0.16);
        }
        prev = cur;
      }
    }
    const rim = roofRows[NR], mid = [roofRows[Math.round(NR / 3)], roofRows[Math.round(2 * NR / 3)]];
    for (let i = 0; i < N; i += 2) {
      const a = under(rim, i, -0.6), b = under(rim, (i + 2) % N, -0.6);
      beam(beams, ...a, ...b, 0.4);
      beam(beams, a[0], a[1] - 2.8, a[2], b[0], b[1] - 2.8, b[2], 0.34);
      beam(beams, ...a, b[0], b[1] - 2.8, b[2], 0.16);
      beam(beams, a[0], a[1], a[2], a[0], a[1] - 2.8, a[2], 0.16);
      for (const r of mid) beam(beams, ...under(r, i, -0.6), ...under(r, (i + 2) % N, -0.6), 0.26);
    }
    if (lights === 'roof') {
      for (let i = 0; i < N; i += 8) { const [x, y, z] = under(rim, i, -3.6); lampAt(lamps, x, y, z, 2.4, 1.3); }
      for (let k = 0; k < 6; k++) { const [x, y, z] = under(rim, Math.floor((k + 0.5) / 6 * N), -3.8); spots.push([x, y, z]); }
    }

    // sotto la fascia: piani in cemento a vista (solette con il bordo chiaro) e pilastri, tra gli spalti e la fascia;
    // al centro della curva il portale dell'ingresso, alto fino alla fascia, con la vetrata a lamelle e gli schermi
    const inner = evenOutline(shellOutline(shape, shape.outer - 0.3, N * 4), N), VE = veloEntryOf(shape, st), { outer, bb, entry } = VE;
    const dpos = [], quad = (a, b, c, d) => dpos.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let L = V.base + 5.2; L < Math.max(...bb) - 2; L += 5.2) {
      for (let i = 0; i < N; i++) {
        const k = i + 1;
        if (bb[i] < L + 2 || bb[k] < L + 2 || entry[i] || entry[k]) continue;
        const [ix0, iz0] = inner[i], [ix1, iz1] = inner[k], [ox0, oz0] = outer[i], [ox1, oz1] = outer[k];
        quad([ix0, L, iz0], [ox0, L, oz0], [ox1, L, oz1], [ix1, L, iz1]);
        quad([ix0, L - 0.45, iz0], [ox0, L - 0.45, oz0], [ox1, L - 0.45, oz1], [ix1, L - 0.45, iz1]);
        quad([ox0, L - 0.45, oz0], [ox1, L - 0.45, oz1], [ox1, L + 1.05, oz1], [ox0, L + 1.05, oz0]);
      }
    }
    if (dpos.length) {
      const dg = new THREE.BufferGeometry();
      dg.setAttribute('position', new THREE.Float32BufferAttribute(dpos, 3));
      dg.computeVertexNormals();
      const decks = new THREE.Mesh(dg, structMat);
      decks.castShadow = decks.receiveShadow = true;
      group.add(decks);
      own.push(dg);
    }
    for (let i = 0; i < N; i += 4) {
      if (entry[i] || bb[i] < V.base + 4) continue;
      const [x, z] = outer[i];
      beam(pilasters, x, V.base, z, x, bb[i] - 0.1, z, 1);
    }
    // portale: i due grandi pilastri ai lati (vetrate, pensilina, schermi e logo con gli altri ingressi, più sotto)
    if (VE.ent.length > 1) for (const i of [VE.ent[0], VE.ent[VE.ent.length - 1]]) {
      const [x, z] = outer[i], [xb, zb] = VE.back[i];
      beam(pilasters, (x + xb) / 2, V.base, (z + zb) / 2, (x + xb) / 2, bb[i], (z + zb) / 2, 2.6);
    }
  }
  if (st.roof === 'blades') {
    // stile Bernabéu: basamento vetrato, facciata a lame orizzontali che si gonfia, camminamento scuro, tetto a lame
    // concentriche fino all'apertura; sotto il tetto le travi bianche; di notte facciata e vetri si accendono
    const L = bladesOf(shape, st), N = BLADES_ROW;
    const rowsOf = (list) => list.map(([d, h]) => L.rowAt(d).map(([x, z]) => [x, h(x, z), z]));
    const texOf = (T) => { const a = new THREE.CanvasTexture(T.canvas), b = new THREE.CanvasTexture(T.normal); for (const t of [a, b]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; } a.colorSpace = THREE.SRGBColorSpace; own.push(a, b); return [a, b]; };
    const [rMap, rNrm] = texOf(bladesTexture('roof')), [fMap, fNrm] = texOf(bladesTexture('facade'));
    shellMat = new THREE.MeshStandardMaterial({ map: rMap, normalMap: rNrm, roughness: 0.3, metalness: 0.55, side: THREE.FrontSide });
    skinRoof(shellMat, 2, 3);
    const underMat = new THREE.MeshStandardMaterial({ color: 0xd6dadf, roughness: 0.8, side: THREE.BackSide });
    const facMat = new THREE.MeshStandardMaterial({ map: fMap, normalMap: fNrm, roughness: 0.3, metalness: 0.55, side: THREE.DoubleSide, emissive: 0xffe2b8, emissiveMap: fMap, emissiveIntensity: 0 });
    const darkGlass = new THREE.MeshStandardMaterial({ color: 0x1c2229, roughness: 0.2, metalness: 0.4, side: THREE.DoubleSide, emissive: 0xffd9a0, emissiveIntensity: 0.02 });
    own.push(shellMat, underMat, facMat, darkGlass);
    nightGlow.push([facMat, 0, 0.32], [darkGlass, 0.02, 0.6]);
    roofDecor = { band: facMat };
    const len = outlineLength(L.rowAt(L.o + 8.6));
    const gRoof = sweepRows(THREE, rowsOf(L.roof), Math.round(len / 2), 3);
    const gFac = sweepRows(THREE, rowsOf(L.facade), Math.round(len / 3), 1.35);
    const sky = sweepRows(THREE, rowsOf([[L.o + 7, L.edge], [L.o + 7, (x, z) => L.edge(x, z) + 2.2]]), 1, 50);
    const skyCeil = sweepRows(THREE, rowsOf([[L.o + 7, (x, z) => L.edge(x, z) + 2.2], [L.o + 8.6, (x, z) => L.edge(x, z) + 2.2]]), 1, 50);
    const skyFloor = sweepRows(THREE, rowsOf([[L.o + 7, L.edge], [L.o + 8.3, L.edge]]), 1, 50);
    const soffit = sweepRows(THREE, rowsOf([[L.o + 6, () => L.base], [L.o + 7.4, () => L.base]]), 1, 50);
    const G = facadeTexture('glass'), gMap = new THREE.CanvasTexture(G.canvas);
    gMap.wrapS = gMap.wrapT = THREE.RepeatWrapping; gMap.colorSpace = THREE.SRGBColorSpace;
    const baseMat = new THREE.MeshStandardMaterial({ map: gMap, roughness: 0.15, metalness: 0.45, side: THREE.DoubleSide, emissive: 0xffd9a0, emissiveMap: gMap, emissiveIntensity: 0 });
    nightGlow.push([baseMat, 0, 0.45]);
    own.push(gMap, baseMat);
    const gBase = sweepRows(THREE, rowsOf([[L.o + 6, () => 0], [L.o + 6, () => L.base]]), Math.round(outlineLength(L.rowAt(L.o + 6)) / G.tileU), G.tileV);
    for (const [g, m, sh] of [[gRoof, shellMat, true], [gRoof, underMat, false], [gFac, facMat, true], [sky, darkGlass, false], [skyCeil, dark, false],
      [skyFloor, dark, false], [soffit, dark, false], [gBase, baseMat, false]]) {
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = sh; mesh.receiveShadow = true;
      group.add(mesh);
    }
    own.push(gRoof, gFac, sky, skyCeil, skyFloor, soffit, gBase);
    // travi bianche sotto il tetto: radiali dal bordo dell'apertura fino al camminamento, e due anelli
    const R = L.roof.map(([d, h]) => ({ d, h, row: L.rowAt(d) })), i0 = 3;
    for (let i = 0; i < N; i += 6) {
      let prev = null;
      for (let j = i0; j < R.length - 1; j++) {
        const [x, z] = R[j].row[i], y = R[j].h(x, z) - 0.6, f = (j - i0) / (R.length - 2 - i0), dep = 0.8 + 2.4 * Math.sin(Math.PI * f);
        const cur = [x, y, z, y - dep];
        beam(beams, x, y, z, x, y - dep, z, 0.16);
        if (prev) { beam(beams, prev[0], prev[1], prev[2], x, y, z, 0.3); beam(beams, prev[0], prev[3], prev[2], x, y - dep, z, 0.26); beam(beams, prev[0], prev[1], prev[2], x, y - dep, z, 0.14); }
        prev = cur;
      }
    }
    const rim = R[R.length - 2];
    for (let i = 0; i < N; i += 2) {
      const [x0, z0] = rim.row[i], [x1, z1] = rim.row[(i + 2) % N], y0 = rim.h(x0, z0) - 0.6, y1 = rim.h(x1, z1) - 0.6;
      beam(beams, x0, y0, z0, x1, y1, z1, 0.4); beam(beams, x0, y0 - 2.6, z0, x1, y1 - 2.6, z1, 0.34); beam(beams, x0, y0, z0, x1, y1 - 2.6, z1, 0.15);
    }
    if (lights === 'roof') {
      const edge = L.rowAt(L.dIn + 1);
      for (let i = 0; i < N; i += 8) lampAt(lamps, edge[i][0], L.hIn - 3.6, edge[i][1], 2.4, 1.3);
      for (let k = 0; k < 6; k++) { const [x, z] = edge[Math.floor((k + 0.5) / 6 * N)]; spots.push([x, L.hIn - 3.8, z]); }
    }
  }
  if (st.roof === 'dragon') {
    // nastro del drago: pannelli solari a scaglie sopra (e sulla parte alta del lato fuori), sotto e fuori i grandi tubi
    // bianchi a spirale nei due versi che salgono da terra; dove la copertura finisce il nastro scende a terra e, con il
    // ferro di cavallo, continua fuori con la coda
    const D = dragonOf(shape, st), sol = solarTexture();
    const solar = new THREE.CanvasTexture(sol.canvas), solarN = new THREE.CanvasTexture(sol.normal);
    for (const t of [solar, solarN]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
    solar.colorSpace = THREE.SRGBColorSpace;
    shellMat = new THREE.MeshStandardMaterial({ map: solar, normalMap: solarN, roughness: 0.28, metalness: 0.45 });
    skinRoof(shellMat, sol.tileU, sol.tileV);
    const underMat = new THREE.MeshStandardMaterial({ color: 0x39414b, roughness: 0.8 });
    const tubeMat = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.15 });
    own.push(solar, solarN, shellMat, underMat, tubeMat);
    const tail = hasDragonTail(shape, st, roofRuns) ? dragonTail(shape) : null;
    // dove il nastro finisce senza coda (la testa) i pannelli si fermano e resta la struttura scura a vista che scende
    const caps = dragonCaps(shape, roofRuns, !!tail), panelRuns = [...roofRuns, ...(tail ? [tail] : [])], runs = [...panelRuns, ...caps];
    const headMat = new THREE.MeshStandardMaterial({ color: 0x343b44, roughness: 0.55, metalness: 0.4 });
    own.push(headMat);
    let sideSet = false;
    for (const run of panelRuns) {
      const top = sweepRun(THREE, run, D.prof, D.split, D.prof.length - 1, sol.tileU, sol.tileV);
      if (!sideSet) {
        // la faccia di sopra guarda in alto?
        const nrm = top.getAttribute('normal'), R = D.prof.length - D.split, i = Math.floor(run.pts.length / 2) * R + Math.floor(R * 0.6);
        const up = nrm.getY(i) > 0;
        shellMat.side = up ? THREE.FrontSide : THREE.BackSide; underMat.side = up ? THREE.BackSide : THREE.FrontSide;
        sideSet = true;
      }
      const mt = new THREE.Mesh(top, shellMat), mu = new THREE.Mesh(top, underMat);
      mt.castShadow = mt.receiveShadow = true;
      group.add(mt, mu);
      own.push(top);
    }
    // tubi: due famiglie a spirale (salgono da terra e girano sopra fino al bordo verso il campo, avanzando lungo il
    // nastro), più i tubi lungo il nastro a terra, a metà e sul bordo
    const tubes = [], PITCH = 38, EVERY = 5.6, K = 20, dc = D.prof[0].d - 5;
    const pl = [0];
    for (let j = 1; j < D.inner.length; j++) pl.push(pl[j - 1] + Math.hypot(D.inner[j].d - D.inner[j - 1].d, D.inner[j].h - D.inner[j - 1].h));
    const profAt = (f) => {
      const L = f * pl[pl.length - 1];
      let j = 1;
      while (j < pl.length - 1 && pl[j] < L) j++;
      const a = D.inner[j - 1], b = D.inner[j], t = (L - pl[j - 1]) / ((pl[j] - pl[j - 1]) || 1);
      return [a.d + (b.d - a.d) * t, a.h + (b.h - a.h) * t];
    };
    const prof = Array.from({ length: K + 1 }, (_, k) => profAt(k / K));
    const headTubes = [];
    for (const run of runs) {
      const R = ribbonSampler(run, dc), out = caps.includes(run) ? headTubes : tubes;
      for (const [sgn, r] of [[1, 0.6], [-1, 0.36]]) {
        const from = run.closed ? 0 : -PITCH, to = run.closed ? R.total - 0.01 : R.total + PITCH;
        for (let u0 = from; u0 <= to; u0 += EVERY) {
          let prev = null;
          for (let k = 0; k <= K; k++) {
            const p = R.at(u0 + sgn * PITCH * k / K, prof[k][0], prof[k][1]);
            if (p && prev) tubeAt(out, ...prev, ...p, r);
            prev = p;
          }
        }
      }
      for (const f of [0, D.split / (D.prof.length - 1) * 0.9, 1]) {
        const [pd, ph] = profAt(f);
        let prev = null;
        for (let u = 0; u <= R.total + 0.01; u += 3) {
          const p = R.at(Math.min(u, R.total), pd, ph + (f === 0 ? 0.4 : 0));
          if (p && prev) tubeAt(out, ...prev, ...p, f === 0 ? 0.55 : 0.4);
          prev = p;
        }
      }
    }
    // sotto il tetto le centine scure a traliccio (dalla cresta al bordo verso il campo), una ogni 6 m
    const ribs = [], ribAt = (j) => D.inner[j];
    for (const run of panelRuns) {
      const R = ribbonSampler(run, dc);
      for (let u = 3; u < R.total - 1; u += 6) {
        let prev = null;
        for (let j = D.split + 3; j < D.inner.length; j++) {
          const q = ribAt(j), f = (j - D.split - 3) / (D.inner.length - 1 - D.split - 3), dep = 0.6 + 1.6 * Math.sin(Math.PI * Math.min(1, f * 1.1));
          const a = R.at(u, q.d, q.h - 0.3), b = R.at(u, q.d, q.h - 0.3 - dep);
          if (!a || !b) { prev = null; continue; }
          beam(ribs, ...a, ...b, 0.1);
          if (prev) { beam(ribs, ...prev[0], ...a, 0.2); beam(ribs, ...prev[1], ...b, 0.18); beam(ribs, ...prev[0], ...b, 0.08); }
          prev = [a, b];
        }
      }
    }
    for (const [list, mat] of [[tubes, tubeMat], [headTubes, headMat]]) {
      if (!list.length) continue;
      const m = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 10), mat, list.length / 16);
      m.instanceMatrix.array.set(list);
      m.instanceMatrix.needsUpdate = true;
      m.frustumCulled = false;
      m.castShadow = m.receiveShadow = true;
      group.add(m);
      own.push(m.geometry, m);
    }
    if (ribs.length) {
      const m = new THREE.InstancedMesh(box, headMat, ribs.length / 16);
      m.instanceMatrix.array.set(ribs);
      m.instanceMatrix.needsUpdate = true;
      m.frustumCulled = false;
      m.castShadow = true;
      group.add(m);
      own.push(m);
    }
    roofDecor = { solar: shellMat, tubes: tubeMat };
    if (lights === 'roof') {
      for (const run of roofRuns) {
        const cum = runLengths(run), total = cum[cum.length - 1];
        for (const u of stations(run, cum, 8, D.dF + 1.2)) { const [x, z] = pointAt(run, cum, u, D.dF + 1.2); lampAt(lamps, x, D.hF - 1.6, z, 2.2, 1.2); }
        for (const f of [0.2, 0.5, 0.8]) { const [x, z] = pointAt(run, cum, total * f, D.dF + 1); spots.push([x, D.hF - 2, z]); }
      }
    }
    if (tail) {
      // pavimento sotto la coda
      const fg = sweepRun(THREE, tail, [{ d: D.out + 4, h: 0.04 }, { d: -6, h: 0.04 }], 0, 1, 20, 20);
      const floor = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ color: shade(st.colors.structure, 0.85), roughness: 1, side: THREE.DoubleSide }));
      roofDecor.floor = floor.material;
      floor.receiveShadow = true;
      group.add(floor);
      own.push(fg, floor.material);
    }
  }
  if (st.roof === 'crown') {
    // corona di vele: falde di membrana tra creste e valli, anello in cima, colonne inclinate sotto le punte delle vele,
    // travi sotto le creste e passerella ad anello appesa sotto il tetto
    const C = crownOf(shape, st), N = CROWN_FOLDS, step = CROWN_ROW / N, M = 12;
    const tex = new THREE.CanvasTexture(crownMembraneCanvas());
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    shellMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, side: THREE.DoubleSide, emissive: 0xb4bcc2, emissiveIntensity: 0 }); // di notte le vele illuminate da sotto
    skinRoof(shellMat, 6.5, 12);
    const ringMat = new THREE.MeshStandardMaterial({ roughness: 0.45, side: THREE.DoubleSide });
    own.push(tex, shellMat, ringMat);
    const P = (line, i, t) => { const { d, h } = C.at(line, t), [x, z] = C.rowAt(d)[i]; return [x, h, z]; };
    const pos = [], uv = [], idx = [];
    // una falda: striscia dalla linea a (punto i) alla linea b (punto j), da fuori verso il campo; divisa anche di
    // traverso (Q) perché le cuciture restino dritte
    const Q = 4;
    const strip = (la, i, ua, lb, j, ub) => {
      const b0 = pos.length / 3;
      for (let m = 0; m <= M; m++) {
        const t = m / M, A = P(la, i, t), B = P(lb, j, t);
        for (let q = 0; q <= Q; q++) { const f = q / Q; pos.push(A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f); uv.push(ua + (ub - ua) * f, t * 3); }
      }
      for (let m = 0; m < M; m++) for (let q = 0; q < Q; q++) { const a = b0 + m * (Q + 1) + q, b = a + Q + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    };
    for (let k = 0; k < N; k++) {
      strip(C.ridge, k * step, 0, C.valley, k * step + step / 2, 1);
      strip(C.valley, k * step + step / 2, 1, C.ridge, (k + 1) * step, 0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const sails = new THREE.Mesh(g, shellMat);
    sails.castShadow = sails.receiveShadow = true;
    group.add(sails);
    own.push(g);
    // tubi bianchi: anello in cima (dove arrivano le creste), anello più in basso sulle colonne (dove arrivano le valli),
    // il zig-zag tra i due lungo i bordi delle vele e i denti verso il campo; colonne a lama, più larghe in alto
    const tubes = [], top = C.rowAt(C.dR), low = C.rowAt(C.dV);
    for (let i = 0; i < CROWN_ROW; i += 2) {
      tubeAt(tubes, top[i][0], C.hR + 0.2, top[i][1], top[i + 2][0], C.hR + 0.2, top[i + 2][1], 0.95);
      tubeAt(tubes, low[i][0], C.hV, low[i][1], low[i + 2][0], C.hV, low[i + 2][1], 0.7);
    }
    const posts = [];
    const dC = C.dIn + (C.o - C.dIn) * 0.32, hC = C.hAt(C.valley, dC) - 1.4, rowC = C.rowAt(dC);
    for (let k = 0; k < N; k++) {
      const r = k * step, v = r + step / 2, r2 = (k + 1) * step;
      // bordi delle vele verso fuori (la V tra i due anelli) e colonna inclinata fino a terra
      const R0 = P(C.ridge, r, 0), V0 = P(C.valley, v, 0), R1 = P(C.ridge, r2, 0), [fx, fz] = C.rowAt(C.dFoot)[v];
      tubeAt(tubes, ...R0, ...V0, 0.5); tubeAt(tubes, ...V0, ...R1, 0.5);
      const [ta, tb] = [C.rowAt(C.dV)[(v + CROWN_ROW - 1) % CROWN_ROW], C.rowAt(C.dV)[(v + 1) % CROWN_ROW]];
      // niente colonne davanti agli ingressi (l'anello e le vele restano)
      if (!inEntranceBand(shape, st, fx, fz, 2.5)) posts.push([[fx, C.base, fz], [V0[0], V0[1] - 0.4, V0[2]], [tb[0] - ta[0], tb[1] - ta[1]]]);
      // bordo verso il campo a denti
      const Ri = P(C.ridge, r, 1), Vi = P(C.valley, v, 1), Ri2 = P(C.ridge, r2, 1);
      tubeAt(tubes, ...Ri, ...Vi, 0.3); tubeAt(tubes, ...Vi, ...Ri2, 0.3);
      // trave sotto la cresta
      for (let m = 0; m < M; m++) {
        const a = P(C.ridge, r, m / M), b = P(C.ridge, r, (m + 1) / M);
        beam(beams, a[0], a[1] - 0.8, a[2], b[0], b[1] - 0.8, b[2], 0.4);
      }
      // tirante dalla passerella alla cresta
      const [cx, cz] = rowC[r];
      beam(beams, cx, hC, cz, cx, C.hAt(C.ridge, dC) - 1, cz, 0.12);
    }
    // passerella ad anello: due correnti e le diagonali
    for (let i = 0; i < CROWN_ROW; i += 2) {
      const [x0, z0] = rowC[i], [x1, z1] = rowC[i + 2];
      beam(beams, x0, hC, z0, x1, hC, z1, 0.25);
      beam(beams, x0, hC - 1.3, z0, x1, hC - 1.3, z1, 0.25);
      beam(beams, x0, hC, z0, x1, hC - 1.3, z1, 0.12);
    }
    const tm = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 14), ringMat, tubes.length / 16);
    tm.instanceMatrix.array.set(tubes);
    tm.instanceMatrix.needsUpdate = true;
    tm.frustumCulled = false;
    tm.castShadow = tm.receiveShadow = true;
    group.add(tm);
    own.push(tm.geometry, tm);
    // colonne: tronchi di piramide schiacciati (stretti a terra, larghi sotto l'anello), inclinati verso fuori
    const cpos = [];
    for (const [a, b, [tx0, tz0]] of posts) {
      const tl = Math.hypot(tx0, tz0) || 1, tx = tx0 / tl, tz = tz0 / tl;
      const rx = b[0] - a[0], rz = b[2] - a[2], rl = Math.hypot(rx, rz) || 1, nx = rx / rl, nz = rz / rl;
      const corner = (p, w, t, sw, st) => [p[0] + tx * w * sw + nx * t * st, p[1], p[2] + tz * w * sw + nz * t * st];
      const ring4 = (p, w, t) => [corner(p, w, t, -1, -1), corner(p, w, t, 1, -1), corner(p, w, t, 1, 1), corner(p, w, t, -1, 1)];
      const lo = ring4(a, 0.6, 0.55), hi = ring4(b, 2.1, 0.8);
      for (let q = 0; q < 4; q++) { const q1 = (q + 1) % 4; cpos.push(...lo[q], ...lo[q1], ...hi[q1], ...lo[q], ...hi[q1], ...hi[q]); }
      cpos.push(...hi[0], ...hi[1], ...hi[2], ...hi[0], ...hi[2], ...hi[3]);
    }
    const cg = new THREE.BufferGeometry();
    cg.setAttribute('position', new THREE.Float32BufferAttribute(cpos, 3));
    cg.computeVertexNormals();
    const cols = new THREE.Mesh(cg, ringMat);
    cols.castShadow = cols.receiveShadow = true;
    group.add(cols);
    own.push(cg);
    roofDecor = { tubes: ringMat };
    if (lights === 'roof') {
      for (let k = 0; k < N; k++) { const [x, y, z] = P(C.ridge, k * step, 0.97); lampAt(lamps, x, y - 1.6, z, 2.4, 1.3); }
      for (let k = 0; k < 6; k++) { const [x, y, z] = P(C.ridge, Math.round((k + 0.5) / 6 * N) * step, 0.95); spots.push([x, y - 2, z]); }
    }
  }
  if (st.roof === 'dome') {
    // cupola a raggiera (Samara Arena): sopra lamiera bianca aggraffata con le nervature che convergono verso
    // l'apertura e i costoloni dei settori; sotto il soffitto a pannelli con la fascia chiara verso l'apertura (luce che
    // passa) e il traliccio d'acciaio vero (travi reticolari radiali, anelli, grande trave triangolata attorno
    // all'apertura); anello in rilievo attorno all'apertura; corona di denti triangolari alla base con le vetrate dietro
    const D = domeOf(shape, st), SECT = 32;
    const texOf = (T, rx, ry) => {
      const a = new THREE.CanvasTexture(T.canvas), b = new THREE.CanvasTexture(T.normal);
      for (const t of [a, b]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.repeat.set(rx, ry); }
      a.colorSpace = THREE.SRGBColorSpace; own.push(a, b);
      return [a, b];
    };
    const [topTex, topNrm] = texOf(domeMetalTexture(), 1, 1), [subTex, subNrm] = texOf(domeSoffitTexture(), 1, 1);
    const g = sweepGrid(THREE, D.rowAt, D.pts, SECT, 9);
    // sotto: la parte fuori a pannelli, quella verso l'apertura chiara (pannelli traslucidi, di giorno lascia passare
    // la luce); un pannello ogni 12 m sul giro più largo
    const jClear = Math.max(1, D.pts.length - 7), subK = Math.round(outlineLength(D.rowAt(D.dOut)) / 12);
    const gu = sweepGrid(THREE, D.rowAt, D.pts.slice(0, jClear + 1), subK, 6);
    const gc = sweepGrid(THREE, D.rowAt, D.pts.slice(jClear), subK, 6);
    shellMat = new THREE.MeshStandardMaterial({ map: topTex, normalMap: topNrm, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.32, metalness: 0.25, side: THREE.FrontSide, emissiveMap: topTex, emissiveIntensity: 0 }); // di notte si accende
    skinRoof(shellMat, outlineLength(D.rowAt(D.dOut)) / SECT, 9);
    // sotto: un po' di luce riflessa (il sole non ci arriva), di notte illuminato dai fari
    const underMat = new THREE.MeshStandardMaterial({ map: subTex, normalMap: subNrm, color: 0xe6e9ec, roughness: 0.85, side: THREE.BackSide, emissive: 0xc9ced4, emissiveMap: subTex, emissiveIntensity: 0.32 });
    // traliccio del colore della copertura (bianco come alla Samara Arena), anche lui un po' rischiarato
    const domeSteel = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.25, emissive: 0xffffff, emissiveIntensity: 0.14 });
    tints.push([domeSteel, 'roof']);
    nightGlow.push([underMat, 0.32, 0.4]);
    const truss = [];
    const clearMat = new THREE.MeshStandardMaterial({ color: 0xeef2f5, roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 0.28, side: THREE.BackSide, transparent: true, opacity: 0.92 });
    nightGlow.push([clearMat, 0.28, 0.06]);
    // la faccia di sopra guarda in alto? (dipende dal verso della griglia)
    const nrm = g.getAttribute('normal'), cols = D.rowAt(D.pts[0].d).length;
    if (nrm.getY(Math.floor(D.pts.length / 2) * cols + 5) < 0) { shellMat.side = THREE.BackSide; underMat.side = clearMat.side = THREE.FrontSide; }
    const roofTop = new THREE.Mesh(g, shellMat), roofUnder = new THREE.Mesh(gu, underMat), roofClear = new THREE.Mesh(gc, clearMat);
    roofTop.castShadow = roofTop.receiveShadow = true;
    roofUnder.receiveShadow = true;
    group.add(roofTop, roofUnder, roofClear);
    own.push(shellMat, underMat, clearMat, domeSteel, g, gu, gc);
    // traliccio sotto la cupola: una trave reticolare radiale per costolone e una in mezzo a ogni settore (più alta a
    // metà, sempre sopra gli spalti), tre anelli e la grande trave ad anello a tre correnti attorno all'apertura
    const NP = cols - 1, rows = D.pts.map(p => ({ p, row: D.rowAt(p.d) })), last = rows.length - 1;
    for (let k = 0; k < SECT * 2; k++) {
      const i = Math.round(k / (SECT * 2) * NP) % NP, main = k % 2 === 0;
      let prev = null;
      for (let j = 1; j < last - 1; j++) {
        const { p, row } = rows[j], [x, z] = row[i], y = p.h - 0.45, f = j / last;
        const depth = Math.min((main ? 1 : 0.6) + (main ? 3.4 : 2.2) * Math.sin(Math.PI * f) ** 0.8, Math.max(0.6, y - standTopAt(shape, p.d) - 2.5));
        const cur = [x, y, z, y - depth];
        beam(truss, x, y, z, x, y - depth, z, main ? 0.16 : 0.12);
        if (prev) {
          beam(truss, prev[0], prev[1], prev[2], x, y, z, main ? 0.34 : 0.24);
          beam(truss, prev[0], prev[3], prev[2], x, y - depth, z, main ? 0.3 : 0.2);
          beam(truss, prev[0], prev[1], prev[2], x, y - depth, z, main ? 0.15 : 0.1);
        }
        prev = cur;
      }
    }
    // arcarecci ad anello sotto il soffitto (uno per fila: la maglia fitta) e tre anelli più grossi
    const big = [Math.round(last * 0.22), Math.round(last * 0.5), Math.round(last * 0.75)];
    for (let j = 1; j < last - 1; j++) {
      const { p, row } = rows[j], t = big.includes(j) ? 0.26 : 0.1, y = p.h - (big.includes(j) ? 0.6 : 0.3);
      for (let i = 0; i < NP; i += 2) { const [x0, z0] = row[i], [x1, z1] = row[(i + 2) % NP]; beam(truss, x0, y, z0, x1, y, z1, t); }
    }
    // trave ad anello attorno all'apertura: due correnti sopra (dentro e fuori) e uno sotto, montanti e diagonali
    const rIn = D.rowAt(D.dIn + 0.8), rOut = D.rowAt(D.dIn + 4.2), rLow = D.rowAt(D.dIn + 2.5);
    const yT = D.top - 0.9, yL = D.top - 4.6;
    for (let i = 0; i < NP; i += 2) {
      const n2 = (i + 2) % NP;
      beam(truss, rIn[i][0], yT, rIn[i][1], rIn[n2][0], yT, rIn[n2][1], 0.45);
      beam(truss, rOut[i][0], yT, rOut[i][1], rOut[n2][0], yT, rOut[n2][1], 0.45);
      beam(truss, rLow[i][0], yL, rLow[i][1], rLow[n2][0], yL, rLow[n2][1], 0.5);
      beam(truss, rIn[i][0], yT, rIn[i][1], rOut[i][0], yT, rOut[i][1], 0.2);
      for (const r of [rIn, rOut]) {
        beam(truss, r[i][0], yT, r[i][1], rLow[i][0], yL, rLow[i][1], 0.22);
        beam(truss, r[n2][0], yT, r[n2][1], rLow[i][0], yL, rLow[i][1], 0.16);
      }
    }
    inst(domeSteel, truss);
    // anello attorno all'apertura
    const lip = [[D.dIn + 2.5, D.top - 0.2], [D.dIn + 1.6, D.top + 1.4], [D.dIn, D.top + 1.9], [D.dIn - 1.5, D.top + 1.2], [D.dIn - 1.8, D.top - 0.6], [D.dIn - 0.6, D.top - 1.8], [D.dIn + 2.5, D.top - 1.2]]
      .map(([d, h]) => ({ d, h }));
    const lg = sweepGrid(THREE, D.rowAt, lip, 1, 50);
    const rim = new THREE.Mesh(lg, new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.4, side: THREE.DoubleSide }));
    rim.castShadow = true;
    group.add(rim);
    own.push(lg, rim.material);
    // stessa lamiera della cupola, del colore della copertura, per i denti (o la fascia del bordo)
    const teethMat = new THREE.MeshStandardMaterial({ map: topTex, normalMap: topNrm, normalScale: new THREE.Vector2(0.8, 0.8), roughness: 0.32, metalness: 0.25, side: THREE.DoubleSide });
    tints.push([teethMat, 'roof']);
    // di notte si accendono come la cupola (stessa luce)
    teethMat.emissive = shellMat.emissive; teethMat.emissiveMap = topTex;
    nightGlow.push([teethMat, 0, 0.85]);
    own.push(teethMat);
    if (st.domeTeeth) {
      // denti: triangoli piegati (due facce) dal bordo della cupola giù quasi a terra, con il piede d'acciaio
      const ring = D.rowAt(D.dOut), tipRing = D.rowAt(D.dOut + 2.6), foldRing = D.rowAt(D.dOut + 1.8), N = ring.length - 1, TEETH = 34, tp = [], tuv = [];
      for (let k = 0; k < TEETH; k++) {
        const a = ring[Math.round(k / TEETH * N)], b = ring[Math.round((k + 1) / TEETH * N) % N];
        const m = tipRing[Math.round((k + 0.5) / TEETH * N) % N], f = foldRing[Math.round((k + 0.5) / TEETH * N) % N];
        const A = [a[0], D.hb + 0.4, a[1]], B = [b[0], D.hb + 0.4, b[1]], M = [m[0], 2.2, m[1]], F = [f[0], D.hb - 1.2, f[1]];
        tp.push(...A, ...F, ...M, ...F, ...B, ...M);
        // le nervature della lamiera convergono verso la punta del dente
        const len = Math.hypot(M[0] - (A[0] + B[0]) / 2, M[1] - A[1], M[2] - (A[2] + B[2]) / 2) / 9;
        tuv.push(0, 0, 0.5, 0, 0.5, len, 0.5, 0, 1, 0, 0.5, len);
        beam(beams, m[0], 0, m[1], m[0], 2.3, m[1], 0.45);
      }
      const tg = new THREE.BufferGeometry();
      tg.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3));
      tg.setAttribute('uv', new THREE.Float32BufferAttribute(tuv, 2));
      tg.computeVertexNormals();
      const teeth = new THREE.Mesh(tg, teethMat);
      teeth.castShadow = teeth.receiveShadow = true;
      group.add(teeth);
      own.push(tg);
    } else {
      // senza denti: il bordo della cupola chiuso da una fascia di lamiera
      const fg = sweepGrid(THREE, D.rowAt, [{ d: D.dOut, h: D.hb + 0.4 }, { d: D.dOut, h: D.hb - 1.6 }, { d: D.dOut - 1.2, h: D.hb - 1.6 }], SECT, 9);
      const fascia = new THREE.Mesh(fg, teethMat);
      fascia.castShadow = fascia.receiveShadow = true;
      group.add(fascia);
      own.push(fg);
    }
    // dietro ai denti le vetrate dell'atrio a piani (di notte accese), con i pilastri d'acciaio
    const GT = facadeTexture('glass'), gMap = new THREE.CanvasTexture(GT.canvas);
    gMap.wrapS = gMap.wrapT = THREE.RepeatWrapping; gMap.colorSpace = THREE.SRGBColorSpace; gMap.anisotropy = 4;
    const glassMat = new THREE.MeshStandardMaterial({ map: gMap, roughness: 0.15, metalness: 0.45, side: THREE.DoubleSide, emissive: 0xffd9a0, emissiveMap: gMap, emissiveIntensity: 0 });
    nightGlow.push([glassMat, 0, 0.55]);
    const bRow = D.rowAt(D.dOut - 5), bg = sweepGrid(THREE, D.rowAt, [{ d: D.dOut - 5, h: 0 }, { d: D.dOut - 5, h: D.hb + 1 }], Math.round(outlineLength(bRow) / GT.tileU), GT.tileV);
    const back = new THREE.Mesh(bg, glassMat);
    back.receiveShadow = true;
    group.add(back);
    own.push(gMap, glassMat, bg);
    for (let i = 0; i < bRow.length - 1; i += 4) beam(beams, bRow[i][0], 0, bRow[i][1], bRow[i][0], D.hb + 0.5, bRow[i][1], 0.5);
    if (lights === 'roof') {
      const edge = D.rowAt(D.dIn + 3);
      for (let i = 0; i < edge.length - 1; i += 8) lampAt(lamps, edge[i][0], D.top - 2.4, edge[i][1], 2.4, 1.3);
      for (let k = 0; k < 6; k++) { const [x, z] = edge[Math.floor((k + 0.5) / 6 * (edge.length - 1))]; spots.push([x, D.top - 2.6, z]); }
    }
  }
  if (SHELLISH.includes(st.roof)) {
    // involucro a cuscini: parte bianca (fuori e sopra) e tetto trasparente fino all'apertura; gira tutto intorno
    // anche con le curve staccate. Di notte i cuscini si accendono del colore scelto.
    const S = shellOf(shape, st);
    const kind = st.roof === 'shell' ? st.shellPattern : st.roof === 'petals' ? 'ribs' : 'plain';
    // cuscini (rombi, esagoni, fasce): texture vera con il rilievo, un numero intero di ripetizioni sul giro alla cresta
    const cush = CUSHIONS[kind] ? cushionTexture(kind) : null, pat = cush || shellPatternCanvas(kind);
    const tex = new THREE.CanvasTexture(pat.canvas), bump = cush ? new THREE.CanvasTexture(cush.normal) : null;
    const crestLen = outlineLength(S.rowAt(S.pts.reduce((m, p) => (p.h > m.h ? p : m), S.pts[0]).d));
    const cells = cush ? Math.max(1, Math.round(crestLen / cush.tileU)) : Math.max(1, Math.round(crestLen / SHELL_CELL_U));
    for (const t of bump ? [tex, bump] : [tex]) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(cush ? 1 : pat.rx, cush ? SHELL_CELL_V / cush.tileV : pat.ry);
      t.anisotropy = 8;
    }
    tex.colorSpace = THREE.SRGBColorSpace;
    const tent = st.roof === 'tent';
    shellMat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissiveIntensity: 0, roughness: cush ? 0.3 : 0.38, side: THREE.DoubleSide });
    if (bump) shellMat.normalMap = bump;
    if (tent) {
      // membrana a rete mezza trasparente: si vede la struttura sotto; di notte la rete si accende del colore scelto
      const net = netCanvases(), nm = new THREE.CanvasTexture(net.map), na = new THREE.CanvasTexture(net.alpha);
      for (const t of [nm, na]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
      nm.colorSpace = THREE.SRGBColorSpace;
      shellMat.map = nm; shellMat.emissiveMap = nm; shellMat.alphaMap = na;
      shellMat.transparent = true; shellMat.depthWrite = false; shellMat.roughness = 0.45;
      own.push(nm, na);
    }
    // la parte verso l'apertura è di cuscini trasparenti: si intravedono le travi sotto, non fa ombra e di notte si
    // accende come il resto
    const clearMat = new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissiveIntensity: 0, roughness: 0.2, side: THREE.DoubleSide, transparent: true, opacity: 0.96 });
    if (bump) clearMat.normalMap = bump;
    shellClear = clearMat;
    const petals = st.roof === 'petals';
    if (petals) {
      // petali: le pieghe le disegna il materiale (petalShader), fuori bianco lucido; sotto il fondo scuro con le
      // nervature
      shellMat.map = shellMat.emissiveMap = shellMat.normalMap = null;
      shellMat.roughness = 0.62; shellMat.metalness = 0.05; shellMat.side = THREE.FrontSide;
      petalShader(shellMat, false);
    }
    const petalSeams = [], petalRibs = [];
    const outer = new THREE.Mesh(petals ? petalsGeometry(THREE, S, petalSeams, petalRibs) : tent ? tentGeometry(THREE, S, cells) : sweepAround(THREE, S.rowAt, S.pts, 0, S.split, S.yFn, cells, st.roof === 'shell'), shellMat);
    if (petals) {
      // sotto: pannelli bruno scuro (come all'Al Janoub) con le centine bianche; un po' di luce propria (riflessa dal campo)
      const underMat = new THREE.MeshStandardMaterial({ color: 0x43372f, roughness: 0.85, side: THREE.BackSide, emissive: 0x5e5048, emissiveIntensity: 0.2 });
      nightGlow.push([underMat, 0.18, 0.3]);
      petalShader(underMat, true);
      // la faccia di fuori guarda fuori? (dipende dal verso della griglia)
      const nr = outer.geometry.getAttribute('normal'), cols = S.rowAt(S.pts[0].d).length;
      if (nr.getY(Math.floor(S.pts.length * 0.75) * cols + 3) < 0) { shellMat.side = THREE.BackSide; underMat.side = THREE.FrontSide; }
      const und = new THREE.Mesh(outer.geometry, underMat);
      und.receiveShadow = true;
      group.add(und);
      own.push(underMat);
      // giunture tra un petalo e l'altro: profilo chiaro appena più scuro del guscio (niente righe nere)
      const seamMat = new THREE.MeshStandardMaterial({ roughness: 0.55 });
      tints.push([seamMat, 'roof']);
      seamMat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= 0.78;'); };
      own.push(seamMat);
      inst(seamMat, petalSeams);
    }
    const clear = new THREE.Mesh(petals || tent ? new THREE.BufferGeometry() : sweepAround(THREE, S.rowAt, S.pts, S.split, S.pts.length - 1, S.yFn ? (x, z, j) => S.yFn(x, z, j + S.split) : null, cells, st.roof === 'shell'), clearMat);
    // pennoni della tenda: altissimi, avvolti dalla membrana (la tromba) fin quasi in cima; sopra resta la punta sottile
    // e sul primo l'anello panoramico a due dischi
    if (tent && S.masts.length) {
      outer.updateMatrixWorld();
      const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0);
      let last = S.base + 10;
      const baseY = (x, z) => {
        ray.set(new THREE.Vector3(x, 400, z), down);
        const hit = ray.intersectObject(outer, false)[0];
        if (hit) last = hit.point.y - 0.3; // appena sotto la membrana: niente fessure
        return last;
      };
      S.masts.forEach(([mx, mz], k) => {
        const H = S.top + 10, yt = H * (k === 0 ? 0.74 : 0.8);
        for (const [y0, y1, r] of [[0, H * 0.55, 1.1], [H * 0.55 - 0.2, H * 0.85, 0.75], [H * 0.85 - 0.2, H, 0.35]]) boxAt(drums, mx, (y0 + y1) / 2, mz, [r, 0, 0], [0, y1 - y0, 0], [0, 0, r]);
        const tg = tentTrumpet(THREE, mx, mz, baseY, yt, TENT_FLARE, 0.95), tm = new THREE.Mesh(tg, shellMat);
        tm.receiveShadow = true;
        group.add(tm);
        own.push(tg);
        if (k === 0) for (const [y, r] of [[H * 0.79, 7], [H * 0.765, 6]]) boxAt(sculpt, mx, y, mz, [r, 0, 0], [0, 0.9, 0], [0, 0, r]);
      });
    }
    outer.castShadow = !tent; outer.receiveShadow = true;
    clear.receiveShadow = true;
    group.add(outer, clear);
    own.push(tex, shellMat, clearMat, outer.geometry, clear.geometry);
    if (bump) own.push(bump);
    // fascia scura (vetrate e pilastri) tra la base e l'inizio dei cuscini, con la stessa pianta ovale
    const o = shape.outer;
    if (petals) {
      // petali: piano terra vetrato scuro sotto il guscio (di notte acceso), con i montanti
      const G = facadeTexture('glass'), gm = new THREE.CanvasTexture(G.canvas);
      gm.wrapS = gm.wrapT = THREE.RepeatWrapping; gm.colorSpace = THREE.SRGBColorSpace; gm.anisotropy = 4;
      const glass = new THREE.MeshStandardMaterial({ map: gm, color: 0x9aa4ae, roughness: 0.15, metalness: 0.5, side: THREE.DoubleSide, emissive: 0xffd9a0, emissiveMap: gm, emissiveIntensity: 0 });
      nightGlow.push([glass, 0, 0.6]);
      const ring = S.rowAt(o + 2), len = outlineLength(ring), bandG = sweepAround(THREE, S.rowAt, [{ d: o + 2, h: S.base }, { d: o + 2, h: S.pts[0].h + 0.6 }], 0, 1, null, Math.round(len / G.tileU));
      const base = new THREE.Mesh(bandG, glass);
      base.receiveShadow = true;
      group.add(base);
      own.push(gm, glass, bandG);
      for (let i = 0; i < ring.length - 1; i += 6) beam(beams, ring[i][0], S.base, ring[i][1], ring[i][0], S.pts[0].h + 0.4, ring[i][1], 0.35);
      // dentro (come all'Al Janoub): centine bianche sotto il guscio; attorno all'apertura il grande anello reticolare
      // bianco (lati lunghi quasi dritti appena ad arco, curve arrotondate) con la passerella e la corona di fari sotto;
      // al centro, più in alto, l'anello ovale del tetto mobile con i cavi a raggiera fino al grande anello
      const raw = S.rowAt(S.dIn), NE = raw.length - 1, yE = S.pts[S.pts.length - 1].h;
      const edge = raw.map(([x, z], i) => { const [px, pz] = pulled(x, z, i / NE, 1); return [px, yE + petalRise(i / NE, 1), pz]; });
      const Ain = Math.max(...edge.map(p => Math.abs(p[0])));
      const Bmin = Math.min(...edge.filter(p => Math.abs(p[0]) < Ain * 0.15).map(p => Math.abs(p[2])));
      // quota del bordo dell'apertura vicino al punto (x, z) (media pesata dei punti vicini, entro 14 m)
      const edgeY = (x, z) => {
        let sy = 0, n = 0;
        for (const e of edge) { const d = Math.hypot(e[0] - x, e[2] - z); if (d < 14) { const w = 1 - d / 14; sy += e[1] * w; n += w; } }
        return n ? sy / n : yE;
      };
      const trussMat = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.2, emissive: 0xffffff, emissiveIntensity: 0.08 }), tb = [];
      tints.push([trussMat, 'roof']);
      own.push(trussMat);
      inst(trussMat, petalRibs);
      // anello reticolare a tre correnti lungo i punti P (chiuso): sopra due correnti larghi w (verso fuori e verso il
      // centro), sotto uno h metri più in basso, montanti e diagonali
      const ringTruss = (P, h, w, t) => {
        const n = P.length, out = (k) => { const [x, , z] = P[k], l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
        const node = (k) => { const [x, y, z] = P[k], [ox, oz] = out(k); return [[x + ox * w, y, z + oz * w], [x - ox * w, y, z - oz * w], [x, y - h, z]]; };
        for (let k = 0; k < n; k++) {
          const [a, b, lo] = node(k), [a2, b2, lo2] = node((k + 1) % n);
          beam(tb, ...a, ...b, 0.14); beam(tb, ...a, ...lo, 0.16); beam(tb, ...b, ...lo, 0.16);
          beam(tb, ...a, ...a2, t); beam(tb, ...b, ...b2, t); beam(tb, ...lo, ...lo2, t * 1.1);
          beam(tb, ...a, ...lo2, 0.12); beam(tb, ...b, ...lo2, 0.12); beam(tb, ...a, ...b2, 0.09);
        }
        return node;
      };
      // grande anello: rettangolo arrotondato (superellisse) dentro l'apertura, sopra il bordo, appena ad arco sui lati
      const RA = Ain * 0.93, RB = Math.max(5, Bmin - 1.5), RN = 64, sup = (c, e) => Math.sign(c) * Math.abs(c) ** e;
      const bigRing = Array.from({ length: RN }, (_, k) => {
        const th = k / RN * 2 * Math.PI, x = RA * sup(Math.cos(th), 0.45), z = RB * sup(Math.sin(th), 0.45);
        return [x, edgeY(x, z) + 1.6 + 2.5 * (1 - (x / RA) ** 2) * Math.abs(Math.sin(th)), z];
      });
      ringTruss(bigRing, 4.2, 1.8, 0.48);
      // anello ovale centrale più in alto e cavi a raggiera
      const yTop = Math.max(...bigRing.map(p => p[1])) + 5, OA = RA * 0.3, OB = RB * 0.42, ON = 32;
      const oval = Array.from({ length: ON }, (_, k) => { const th = k / ON * 2 * Math.PI; return [OA * Math.cos(th), yTop, OB * Math.sin(th)]; });
      ringTruss(oval, 2.4, 1.1, 0.36);
      for (let k = 0; k < RN; k += 2) {
        const [x, y, z] = bigRing[k], th = Math.atan2(z / RB, x / RA), [ox, , oz] = [OA * Math.cos(th), 0, OB * Math.sin(th)];
        beam(tb, ox, yTop - 2.4, oz, x, y - 4.2, z, 0.07);
        beam(tb, ox, yTop, oz, x, y, z, 0.05);
      }
      // passerella sotto il grande anello (due correnti e le diagonali) con la corona di fari
      const walk = bigRing.map(([x, y, z]) => [x, y - 5.4, z]);
      for (let k = 0; k < RN; k++) {
        const a = walk[k], b = walk[(k + 1) % RN];
        beam(tb, ...a, ...b, 0.22); beam(tb, a[0], a[1] - 1.1, a[2], b[0], b[1] - 1.1, b[2], 0.2); beam(tb, ...a, b[0], b[1] - 1.1, b[2], 0.08);
      }
      if (lights === 'roof') {
        for (let k = 0; k < RN; k += 2) { const [x, y, z] = walk[k]; lampAt(lamps, x, y - 1.7, z, 2, 1.1); }
        for (let k = 0; k < 6; k++) { const [x, y, z] = walk[Math.floor((k + 0.5) / 6 * RN)]; spots.push([x, y - 2, z]); }
      }
      inst(trussMat, tb);
    } else if (!tent) {
      const bandG = sweepAround(THREE, S.rowAt, [{ d: o + 1.2, h: S.base }, { d: o + 1.2, h: S.base + 3.4 }], 0, 1);
      const base = new THREE.Mesh(bandG, dark);
      base.receiveShadow = true;
      group.add(base);
      own.push(bandG);
      // sotto il tetto (come all'Allianz Arena) le travi reticolari a raggiera dal muro dietro gli spalti fino al bordo
      // dell'apertura, alte dietro e sottili davanti, con gli arcarecci tra l'una e l'altra; dall'alto si intravedono
      // sotto i cuscini trasparenti
      const jc = S.pts.reduce((m, p, i, a) => (p.h > a[m].h ? i : m), 0), roof = S.pts.slice(jc);
      const hAt = (d) => {
        for (let j = 1; j < roof.length; j++) {
          const a = roof[j - 1], b = roof[j];
          if (b.d <= d) return a.h + (b.h - a.h) * (a.d - d) / ((a.d - b.d) || 1);
        }
        return roof[roof.length - 1].h;
      };
      const T = shape.tiers[shape.tiers.length - 1], d0 = Math.min(o - 1, roof[0].d), d1 = S.dIn + 0.6;
      const NS = Math.max(4, Math.round((d0 - d1) / 3.2)), cols = S.rowAt(d0).length - 1;
      const step = Math.max(2, Math.round(cols * 10 / outlineLength(S.rowAt(roof[0].d))));
      clearRibsShader(clearMat, step / cols * cells);
      const node = (k, i) => {
        const t = k / NS, d = d0 + (d1 - d0) * t, [x, z] = S.rowAt(d)[i % cols], h = hAt(d) - 0.45;
        return [[x, h, z], [x, h - 0.5 - 3.6 * (1 - t) ** 1.3, z]];
      };
      for (let i = 0; i < cols; i += step) {
        for (let k = 0; k <= NS; k++) {
          const [a, b] = node(k, i);
          beam(beams, ...a, ...b, 0.14);
          if (k === 0) beam(beams, ...b, b[0], T.top + 2.2, b[2], 0.45); // appoggio sul muro dietro gli spalti
          if (k < NS) {
            const [a2, b2] = node(k + 1, i);
            beam(beams, ...a, ...a2, 0.26); beam(beams, ...b, ...b2, 0.3); beam(beams, ...(k % 2 ? a : b), ...(k % 2 ? b2 : a2), 0.12);
          }
          // arcarecci verso la trave dopo (sopra ogni due stazioni, sotto sul bordo dell'apertura)
          const j = i + step < cols ? i + step : 0, [an, bn] = node(k, j);
          if (k % 2 === 0) beam(beams, ...a, ...an, 0.12);
          if (k === NS) beam(beams, ...b, ...bn, 0.28);
        }
      }
    } else if (st.facade === 'wall') {
      // sotto la tenda una struttura moderna: vetrate a piani tutto intorno, che di notte si accendono del colore scelto
      const G = facadeTexture('glass'), gm = new THREE.CanvasTexture(G.canvas);
      gm.wrapS = gm.wrapT = THREE.RepeatWrapping; gm.colorSpace = THREE.SRGBColorSpace; gm.anisotropy = 4;
      tentGlass = new THREE.MeshStandardMaterial({ map: gm, roughness: 0.2, metalness: 0.4, side: THREE.DoubleSide, emissiveMap: gm, emissiveIntensity: 0 });
      nightGlow.push([tentGlass, 0, 0.9]);
      const gg = outerSkin(THREE, shape, 0.3, G.tileU, G.tileV), skin = new THREE.Mesh(gg, tentGlass);
      skin.receiveShadow = true;
      group.add(skin);
      own.push(gm, tentGlass, gg);
    }
    if (lights === 'roof' && !petals) {
      // proiettori sotto il bordo dell'apertura
      const edge = S.rowAt(S.dIn + 0.8);
      for (let i = 0; i < edge.length - 1; i += 8) lampAt(lamps, edge[i][0], S.hIn - 1.4, edge[i][1], 2.4, 1.3);
      for (let k = 0; k < 6; k++) { const [x, z] = edge[Math.floor((k + 0.5) / 6 * (edge.length - 1))]; spots.push([x, S.hIn - 1.5, z]); }
    }
  }
  /**
   * Copertura di Wembley, solo sulle due tribune e uguale su tutte e due (a mezzaluna, vedi slidingOpening; sopra le
   * curve niente): falde piane di grandi pannelli chiari dal bordo dell'apertura a quello fuori, bordo esterno spesso
   * (tutto intorno) con sotto la fascia reticolare bianca a zig-zag fino in cima alla facciata; sopra, le diagonali
   * bianche verso le curve, i denti triangolari sul bordo davanti e le lastre dei pannelli scorrevoli su ogni tribuna.
   */
  function wembleyRoof() {
    const O = slidingOpening(shape, R), hIn = R.h(R.dIn), hOut = R.h(R.dOut), slope = (hIn - hOut) / (R.dOut - R.dIn);
    // quota del bordo dell'apertura dove il tetto è profondo dep metri (sale verso il campo come il resto del tetto)
    const hEdge = (dep) => hOut + slope * dep;
    // punto del tetto sopra il punto p del bordo degli spalti: t = 0 sul bordo dell'apertura, 1 sul bordo fuori
    const at = (p, t) => {
      const ox = p.x + p.mx * R.dOut, oz = p.z + p.mz * R.dOut, [ix, iz] = O.toward(ox, oz), dep = Math.hypot(ox - ix, oz - iz);
      return [ix + (ox - ix) * t, hOut + slope * dep * (1 - t), iz + (oz - iz) * t];
    };
    const depOf = (p) => { const a = at(p, 0), b = at(p, 1); return Math.hypot(b[0] - a[0], b[2] - a[2]); };
    const TX = wembleyRoofTexture(), map = new THREE.CanvasTexture(TX.canvas), nmap = new THREE.CanvasTexture(TX.normal);
    for (const t of [map, nmap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
    map.colorSpace = THREE.SRGBColorSpace;
    deckMat = new THREE.MeshStandardMaterial({ map, normalMap: nmap, roughness: 0.45, metalness: 0.12, side: THREE.DoubleSide });
    skinRoof(deckMat, TX.tileU, TX.tileV);
    const fascia = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0.15, side: THREE.DoubleSide });
    tints.push([fascia, 'roof']);
    own.push(map, nmap, deckMat, fascia);
    const ROWS = 6, pos = [], uv = [], idx = [], fpos = [], fidx = [], bandP = [], bandI = [], every = (P, L, step) => {
      const out = [];
      for (let i = 0, next = 0; i < P.length; i++) if (L[i] >= next) { out.push(i); next = L[i] + step; }
      return out;
    };
    for (const run of roofRuns) {
      const P = run.closed ? [...run.pts, run.pts[0]] : run.pts, L = [0];
      for (let i = 1; i < P.length; i++) { const a = at(P[i - 1], 1), b = at(P[i], 1); L.push(L[i - 1] + Math.hypot(b[0] - a[0], b[2] - a[2])); }
      // falde: righe dal bordo dell'apertura a quello fuori (la texture va a metri: lungo il bordo fuori e verso dentro);
      // sopra le curve la falda si stringe a zero
      const base = pos.length / 3;
      P.forEach((p, i) => {
        const dep = depOf(p);
        for (let r = 0; r <= ROWS; r++) { const t = r / ROWS; pos.push(...at(p, t)); uv.push(L[i] / TX.tileU, (1 - t) * dep / TX.tileV); }
      });
      for (let i = 0; i < P.length - 1; i++) {
        if (depOf(P[i]) < 0.05 && depOf(P[i + 1]) < 0.05) continue; // sopra le curve non c'è tetto
        for (let r = 0; r < ROWS; r++) { const a = base + i * (ROWS + 1) + r, b = a + ROWS + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      }
      // bordo fuori spesso (la fascia chiara del tetto)
      const fb = fpos.length / 3;
      P.forEach(p => { const [x, y, z] = at(p, 1); fpos.push(x, y - 1.9, z, x, y + 0.35, z); });
      for (let i = 0; i < P.length - 1; i++) { const a = fb + i * 2; fidx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      // sotto: travi reticolari scure dal bordo dell'apertura a quello fuori, più alte verso fuori
      for (const i of every(P, L, TRUSS_EVERY).filter(i => depOf(P[i]) > 4)) {
        let prev = null;
        for (let k = 0; k <= 6; k++) {
          const t = k / 6, [x, y, z] = at(P[i], t), yt = y - 0.3, yb = y - 1.4 - 3.8 * t;
          beam(beams, x, yt, z, x, yb, z, 0.16);
          if (prev) { beam(beams, ...prev.t, x, yt, z, 0.22); beam(beams, ...prev.b, x, yb, z, 0.22); beam(beams, ...prev.t, x, yb, z, 0.14); }
          prev = { t: [x, yt, z], b: [x, yb, z] };
        }
      }
      // bordo dell'apertura: trave bianca (solo dove c'è tetto) e, sotto, le batterie di fari
      for (let i = 0; i < P.length - 1; i++) {
        if (depOf(P[i]) < 1 || depOf(P[i + 1]) < 1) continue;
        const a = at(P[i], 0), b = at(P[i + 1], 0);
        if (Math.hypot(b[0] - a[0], b[2] - a[2]) > 0.01) beam(girderBeams, a[0], a[1] - 0.7, a[2], b[0], b[1] - 0.7, b[2], 1.2);
      }
      if (lights === 'roof') {
        for (const i of every(P, L, 22).filter(i => depOf(P[i]) > 8)) { const [x, y, z] = at(P[i], 0.05); lampBank(lamps, frames, x, y - 3.4, z, 4, 3); }
      }
      // fascia reticolare bianca a zig-zag tra il bordo del tetto e la cima della facciata, davanti al muro grigio che
      // chiude lo spazio fin sotto il tetto
      const wallTop = wallTopOf(run), o = runOuter(run) + 0.8, K = every(P, L, 5.5), bb = bandP.length / 3;
      P.forEach(p => { const x = p.x + p.mx * (o - 0.6), z = p.z + p.mz * (o - 0.6); bandP.push(x, wallTop - 0.2, z, x, hOut + 0.6, z); });
      for (let i = 0; i < P.length - 1; i++) { const a = bb + i * 2; bandI.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      const top = (i) => { const [x, y, z] = at(P[i], 0.985); return [x, y - 1.9, z]; };
      const bot = (i) => [P[i].x + P[i].mx * o, wallTop + 0.4, P[i].z + P[i].mz * o];
      for (let k = 0; k < K.length - 1; k++) {
        const i = K[k], j = K[k + 1];
        beam(girderBeams, ...top(i), ...top(j), 0.6); beam(girderBeams, ...bot(i), ...bot(j), 0.6);
        if (k % 2) beam(girderBeams, ...top(i), ...bot(j), 0.55); else beam(girderBeams, ...bot(i), ...top(j), 0.55);
      }
      // sopra: diagonali reticolari bianche dal bordo dell'apertura al bordo fuori, verso le curve (dove c'è tetto)
      for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
        const cand = run.pts.filter(q => Math.sign(q.mx) === sx && Math.sign(q.mz) === sz && Math.abs(q.mx * q.mz) > 0.4 && depOf(q) > 10);
        if (!cand.length) continue;
        const q = cand.reduce((m, c) => (Math.abs(c.mx) > Math.abs(m.mx) ? c : m));
        const [x0, , z0] = at(q, 0), [x1, , z1] = at(q, 0.94), yb = (f) => at(q, 0.94 * f)[1] + 0.3;
        latticeGirder(girderBeams, x0, z0, x1, z1, yb, (f) => yb(f) + 0.3 + 3.4 * Math.min(1, f * 3, (1 - f) * 3), 9, 0.32, 0.16);
      }
    }
    // su ogni tribuna (uguali): denti triangolari sul bordo davanti e pannelli scorrevoli, solo dove sopra la tribuna
    // il tetto è profondo almeno need metri dal bordo dell'apertura
    const depthAt = (x, sz) => {
      const q = shape.path.filter(p => p.z * sz > 0).reduce((m, p) => (Math.abs(at(p, 1)[0] - x) < Math.abs(at(m, 1)[0] - x) ? p : m));
      return Math.abs(at(q, 1)[2]) - O.edge(x);
    };
    const span = (sz, need) => {
      const xs = roofRuns.flatMap(r => r.pts.filter(q => q.mz * sz > 0.3).map(q => at(q, 1)[0])).filter(x => Math.abs(x) < O.X * 0.8 && depthAt(x, sz) >= need);
      return xs.length ? [Math.min(...xs), Math.max(...xs)] : null;
    };
    const slabs = [];
    for (const sz of [1, -1]) {
      const st = span(sz, 9);
      if (st && st[1] - st[0] > 12) {
        const n = Math.max(1, Math.round((st[1] - st[0] - 2) / 10)), w = (st[1] - st[0] - 2) / n;
        for (let k = 0; k < n; k++) {
          const x = st[0] + 1 + w * (k + 0.5), xa = x - w / 2, xb = x + w / 2, e = O.edge(x), y = (xx) => hEdge(depthAt(xx, sz));
          const base = [[xa, y(xa) + 0.4, sz * O.edge(xa)], [xb, y(xb) + 0.4, sz * O.edge(xb)]], apex = [x, y(x) + 6.5, sz * (e + 1.2)], back = [x, y(x) - slope * 8 + 0.6, sz * (e + 8)];
          beam(girderBeams, ...base[0], ...apex, 0.5); beam(girderBeams, ...apex, ...base[1], 0.5); beam(girderBeams, ...apex, ...back, 0.32);
        }
      }
      // pannelli scorrevoli: grandi lastre dal bordo dell'apertura fin quasi al bordo fuori, tutte lunghe uguali e
      // dentro il tetto (la misura sul punto più corto)
      const sp = span(sz, Math.max(16, depthAt(0, sz) * 0.85));
      if (!sp || sp[1] - sp[0] <= 12) continue;
      const n = Math.max(2, Math.round((sp[1] - sp[0]) / 22)), gap = 0.6, w = (sp[1] - sp[0] - 3 - gap * (n - 1)) / n;
      const dep0 = Math.min(depthAt(sp[0] + 1.5, sz), depthAt(sp[1] - 1.5, sz)), f = Math.min(0.8, (dep0 - 2) / dep0);
      for (let k = 0; k < n; k++) {
        const cx = sp[0] + 1.5 + w / 2 + k * (w + gap), near = Math.min(Math.abs(cx - w / 2), Math.abs(cx + w / 2)) * (Math.sign(cx - w / 2) === Math.sign(cx + w / 2) ? 1 : 0);
        const z0 = O.edge(near) + 0.4, z1 = z0 + dep0 * f - 0.4, y0 = hEdge(dep0) + 1.4, y1 = hEdge(dep0) - slope * dep0 * f + 1.4;
        boxAt(slabs, cx, (y0 + y1) / 2 + 0.4, sz * (z0 + z1) / 2, [w, 0, 0], [0, 0.8, 0], [0, y1 - y0, sz * (z1 - z0)]);
        // carrelli sotto la lastra, sui binari
        for (const fz of [0.15, 0.5, 0.85]) boxAt(beams, cx, y0 + (y1 - y0) * fz - 0.3, sz * (z0 + (z1 - z0) * fz), [w * 0.9, 0, 0], [0, 1.2, 0], [0, 0, 0.5]);
      }
    }
    if (slabs.length) {
      const panelMat = new THREE.MeshStandardMaterial({ roughness: 0.38, metalness: 0.12 });
      tints.push([panelMat, 'girder']);
      own.push(panelMat);
      inst(panelMat, slabs);
    }
    for (const [P2, I2, mat] of [[pos, idx, deckMat], [fpos, fidx, fascia], [bandP, bandI, structMat]]) {
      if (!P2.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3));
      if (mat === deckMat) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(I2);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat);
      m.castShadow = m.receiveShadow = true;
      group.add(m);
      own.push(g);
    }
    if (lights === 'roof') {
      // di notte: sei luci lungo il bordo dell'apertura
      for (let k = 0; k < 6; k++) { const q = shape.path[Math.floor((k + 0.5) / 6 * shape.path.length)], [x, y, z] = at(q, 0); spots.push([x, y - 2, z]); }
    }
  }
  /**
   * Tetto apribile (Amsterdam ArenA, vedi retractOf): cupola di lamiera aggraffata con la fascia di pannelli solari vicino
   * al bordo fuori (chiaro), sotto le travi radiali; intorno all'apertura la trave reticolare con i fari; sopra le due
   * grandi travi ad arco da una tribuna all'altra sui piloni (torre di cemento, palo bianco con i dischi) e i due pannelli
   * apribili di policarbonato nervato, raccolti sopra le tribune.
   */
  function arenaRoof() {
    const A = retractOf(shape, st), { at, atO, xc, Zt, yb, yt } = A;
    // lamiera aggraffata (coordinate della texture in metri); la texture scelta dall'utente la sostituisce
    const RT = arenaRoofTexture(), rmap = new THREE.CanvasTexture(RT.canvas), rnrm = new THREE.CanvasTexture(RT.normal);
    const PT = arenaPanelTexture(), pmap = new THREE.CanvasTexture(PT.canvas), pnrm = new THREE.CanvasTexture(PT.normal);
    for (const [t, T] of [[rmap, RT], [rnrm, RT], [pmap, PT], [pnrm, PT]]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.repeat.set(1 / T.tileU, 1 / T.tileV); }
    rmap.colorSpace = pmap.colorSpace = THREE.SRGBColorSpace;
    deckMat = new THREE.MeshStandardMaterial({ map: rmap, normalMap: rnrm, normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.74, metalness: 0.1, side: THREE.DoubleSide });
    skinRoof(deckMat, 1, 1);
    const sol = arenaSolarTexture(), smap = new THREE.CanvasTexture(sol.canvas), snrm = new THREE.CanvasTexture(sol.normal);
    for (const t of [smap, snrm]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
    smap.colorSpace = THREE.SRGBColorSpace;
    const solarMat = new THREE.MeshStandardMaterial({ map: smap, normalMap: snrm, roughness: 0.5, metalness: 0.2, side: THREE.DoubleSide });
    // sotto: pannelli chiari del soffitto (da dentro la copertura è chiara, con le travi a vista)
    const SB = domeSoffitTexture(), umap = new THREE.CanvasTexture(SB.canvas), unrm = new THREE.CanvasTexture(SB.normal);
    for (const t of [umap, unrm]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.repeat.set(1 / SB.tileU, 1 / SB.tileV); }
    umap.colorSpace = THREE.SRGBColorSpace;
    const underMat = new THREE.MeshStandardMaterial({ map: umap, normalMap: unrm, color: 0xe4e7ea, roughness: 0.7, emissive: 0xffffff, emissiveIntensity: 0.1 });
    nightGlow.push([underMat, 0.1, 0.2]);
    own.push(umap, unrm, underMat);
    const panelMat = new THREE.MeshStandardMaterial({ map: pmap, normalMap: pnrm, color: 0xe9ebec, roughness: 0.68, metalness: 0, side: THREE.DoubleSide });
    const pylonMat = new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.2 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xdcdedf, roughness: 0.75, metalness: 0, side: THREE.DoubleSide });
    tints.push([pylonMat, 'girder']);
    own.push(rmap, rnrm, pmap, pnrm, smap, snrm, solarMat, panelMat, pylonMat, rimMat, deckMat);
    const ROWS = 12, pos = [], uv = [], idx = [], fpos = [], fidx = [], spos = [], suv = [], sidx = [], pylons = [];
    const every = (P, L, step) => { const out = []; for (let i = 0, next = 0; i < P.length; i++) if (L[i] >= next) { out.push(i); next = L[i] + step; } return out; };
    const grid = (P2, U2, I2, cols, rows, f) => {
      // griglia (cols + 1) x (rows + 1): f(i, j) → [x, y, z, u, v]
      const b = P2.length / 3;
      for (let i = 0; i <= cols; i++) for (let j = 0; j <= rows; j++) { const q = f(i, j); P2.push(q[0], q[1], q[2]); U2.push(q[3], q[4]); }
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const a = b + i * (rows + 1) + j, c = a + rows + 1; I2.push(a, c, a + 1, a + 1, c, c + 1); }
    };
    for (const run of roofRuns) {
      // punti del bordo fuori, fitti (anche sui tratti dritti): ogni punto è [x, z]
      const raw = (run.closed ? [...run.pts, run.pts[0]] : run.pts).map(p => [p.x + p.mx * R.dOut, p.z + p.mz * R.dOut]), P = [raw[0]];
      for (let i = 1; i < raw.length; i++) {
        const [x0, z0] = raw[i - 1], [x1, z1] = raw[i], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 2.5));
        for (let k = 1; k <= n; k++) P.push([x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n]);
      }
      const on = (o, t) => atO(o[0], o[1], t), L = [0];
      for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
      const depOf = (o) => { const a = on(o, 0); return Math.hypot(o[0] - a[0], o[1] - a[2]); };
      // cupola: righe dall'apertura al bordo fuori (texture a metri: lungo il bordo e verso dentro)
      grid(pos, uv, idx, P.length - 1, ROWS, (i, j) => { const t = j / ROWS, q = on(P[i], t); return [...q, L[i], (1 - t) * depOf(P[i])]; });
      // bordo fuori spesso e chiaro
      const fb = fpos.length / 3;
      P.forEach(o => { const [x, y, z] = on(o, 1); fpos.push(x, y - 2.2, z, x, y + 0.3, z); });
      for (let i = 0; i < P.length - 1; i++) { const a = fb + i * 2; fidx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      // pannelli solari: fascia vicino al bordo fuori, blocchi da 8 m (0,8 m di stacco) su due file
      const total = L[L.length - 1];
      for (let u0 = 0.5; u0 + 8 <= total; u0 += 8.8) {
        const I = P.map((_, i) => i).filter(i => L[i] >= u0 && L[i] <= u0 + 8);
        if (I.length < 2) continue;
        for (const [t0, t1] of [[0.5, 0.69], [0.71, 0.9]]) {
          grid(spos, suv, sidx, I.length - 1, 2, (i, j) => {
            const o = P[I[i]], t = t0 + (t1 - t0) * j / 2, q = on(o, t);
            return [q[0], q[1] + 0.15, q[2], (L[I[i]] - u0) / sol.tileU, t * depOf(o) / sol.tileV];
          });
        }
      }
      // sotto: travi radiali scure, più alte verso fuori
      for (const i of every(P, L, 9)) {
        let prev = null;
        for (let k = 0; k <= 8; k++) {
          const t = k / 8, [x, y, z] = on(P[i], t), ty = y - 0.35, by = y - 1.4 - 2.6 * t;
          beam(beams, x, ty, z, x, by, z, 0.16);
          if (prev) { beam(beams, ...prev.t, x, ty, z, 0.22); beam(beams, ...prev.b, x, by, z, 0.22); beam(beams, ...prev.t, x, by, z, 0.14); }
          prev = { t: [x, ty, z], b: [x, by, z] };
        }
      }
      // trave reticolare intorno all'apertura (due correnti sopra, uno sotto) con i fari
      const K = every(P, L, 4.5), node = (i) => { const a = on(P[i], 0), b = on(P[i], Math.min(0.2, 3 / depOf(P[i]))); return [[a[0], a[1] - 0.4, a[2]], [b[0], b[1] - 0.4, b[2]], [a[0], a[1] - 4.2, a[2]]]; };
      for (let k = 0; k < K.length; k++) {
        const [a, b, c] = node(K[k]);
        beam(girderBeams, ...a, ...b, 0.18); beam(girderBeams, ...a, ...c, 0.2); beam(girderBeams, ...b, ...c, 0.2);
        if (k === K.length - 1) break;
        const [a2, b2, c2] = node(K[k + 1]);
        beam(girderBeams, ...a, ...a2, 0.42); beam(girderBeams, ...b, ...b2, 0.36); beam(girderBeams, ...c, ...c2, 0.42);
        beam(girderBeams, ...(k % 2 ? a : c), ...(k % 2 ? c2 : a2), 0.16);
      }
      if (lights === 'roof') for (const i of every(P, L, 20)) { const [x, y, z] = on(P[i], 0.02); lampBank(lamps, frames, x, y - 5.6, z, 4, 3); }
    }
    // le due grandi travi ad arco da una tribuna all'altra: corrente sopra al centro, due sotto ai lati, montanti,
    // diagonali e controventi
    for (const sx of [1, -1]) {
      const x = sx * xc, N = Math.max(8, Math.round(2 * Zt / 6)), zs = Array.from({ length: N + 1 }, (_, k) => -Zt + 2 * Zt * k / N);
      const nd = (z) => [[x, yt(z), z], [x - 1.8, yb(z), z], [x + 1.8, yb(z), z]];
      zs.forEach((z, k) => {
        const [t, b1, b2] = nd(z);
        beam(girderBeams, ...t, ...b1, 0.32); beam(girderBeams, ...t, ...b2, 0.32); beam(girderBeams, ...b1, ...b2, 0.26);
        if (k === N) return;
        const [t2, c1, c2] = nd(zs[k + 1]);
        beam(girderBeams, ...t, ...t2, 0.85); beam(girderBeams, ...b1, ...c1, 0.7); beam(girderBeams, ...b2, ...c2, 0.7);
        // diagonali alternate sui due lati
        if (k % 2) { beam(girderBeams, ...b1, ...t2, 0.26); beam(girderBeams, ...b2, ...t2, 0.26); }
        else { beam(girderBeams, ...c1, ...t, 0.26); beam(girderBeams, ...c2, ...t, 0.26); }
        beam(girderBeams, ...b1, ...c2, 0.16);
      });
      // piloni fuori dalle tribune: torre di cemento fin sotto la trave, palo bianco più alto con i due dischi in cima
      for (const sz of [1, -1]) {
        const z = sz * Zt, h0 = yb(Zt) - 1.2, top = yt(Zt) + 9;
        boxAt(pilasters, x, h0 / 2, z, [7.5, 0, 0], [0, h0, 0], [0, 0, 7.5]);
        boxAt(pylons, x, (h0 - 1 + top) / 2, z, [1.6, 0, 0], [0, top - h0 + 1, 0], [0, 0, 1.6]);
        for (const [y, r] of [[top + 0.3, 3.6], [top - 2.6, 3]]) boxAt(pylons, x, y, z, [r, 0, 0], [0, 0.55, 0], [0, 0, r]);
      }
    }
    // pannelli apribili (aperti): due volte nervate tra le travi, sopra le tribune
    const Xp = xc - 2.2, PP = [], PU = [], PI = [];
    for (const sz of [1, -1]) {
      const NU = Math.max(2, Math.ceil((A.p1 - A.p0) / 3)), NV = 20, pz = (i) => sz * (A.p0 + (A.p1 - A.p0) * i / NU), px = (j) => -Xp + 2 * Xp * j / NV;
      const py = (x, z) => yb(Math.abs(z)) + 0.7 + 4.2 * (1 - (x / Xp) ** 2);
      grid(PP, PU, PI, NU, NV, (i, j) => { const z = pz(i), x = px(j); return [x, py(x, z), z, x, z]; });
      // striscia di pannelli solari sul lato verso fuori (l'ultimo terzo del pannello)
      const NS = Math.max(2, Math.round(NU / 3));
      grid(spos, suv, sidx, NS, NV, (i, j) => {
        const z = sz * (A.p1 - (A.p1 - A.p0) * 0.33 * (1 - i / NS)), x = px(j) * 0.94;
        return [x, py(x, z) + 0.18, z, (x + Xp) / sol.tileU, Math.abs(z) / sol.tileV];
      });
      for (let i = 0; i <= NU; i++) {
        // nervature ad arco e i due binari sulle travi
        const z = pz(i);
        for (let j = 0; j < NV; j++) beam(girderBeams, px(j), py(px(j), z) + 0.25, z, px(j + 1), py(px(j + 1), z) + 0.25, z, 0.32);
        if (i < NU) for (const x of [-Xp, Xp]) beam(girderBeams, x, py(x, z) + 0.2, z, x, py(x, pz(i + 1)) + 0.2, pz(i + 1), 0.5);
      }
    }
    for (const [P2, U2, I2, mat, cast] of [[pos, uv, idx, deckMat, true], [fpos, null, fidx, rimMat, true], [spos, suv, sidx, solarMat, false], [PP, PU, PI, panelMat, true]]) {
      if (!P2.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3));
      if (U2) g.setAttribute('uv', new THREE.Float32BufferAttribute(U2, 2));
      g.setIndex(I2);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat);
      m.castShadow = cast; m.receiveShadow = true;
      group.add(m);
      own.push(g);
      if (mat === deckMat && !deckMat.transparent) { // (con il vetro scelto come texture si vede attraverso)
        // la cupola: sopra la lamiera, sotto il soffitto chiaro (la faccia che guarda in su dipende dal verso della griglia)
        let up = 0;
        const nr = g.getAttribute('normal');
        for (let i = 0; i < nr.count; i += 7) up += nr.getY(i);
        deckMat.side = up >= 0 ? THREE.FrontSide : THREE.BackSide;
        underMat.side = up >= 0 ? THREE.BackSide : THREE.FrontSide;
        const u = new THREE.Mesh(g, underMat);
        u.receiveShadow = true;
        group.add(u);
      }
    }
    inst(pylonMat, pylons, cylinder);
    if (lights === 'roof') {
      for (let k = 0; k < 6; k++) { const q = shape.path[Math.floor((k + 0.5) / 6 * shape.path.length)], [x, y, z] = at(q, 0); spots.push([x, y - 5, z]); }
    }
  }
  if (R && st.roof === 'retract') arenaRoof();
  else if (R && st.roof === 'sliding') wembleyRoof();
  else if (R && st.roof !== 'retract') {
    const truss = st.roof === 'truss';
    const girders = st.roof === 'girders', ribbed = truss || girders; // girders: struttura nera sotto, come il reticolare
    const RT = roofTexture(truss ? 'corrugated' : girders ? 'barrel' : 'plain');
    const tex = new THREE.CanvasTexture(RT.canvas), rtn = new THREE.CanvasTexture(RT.normal);
    for (const t of [tex, rtn]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
    tex.colorSpace = THREE.SRGBColorSpace;
    own.push(rtn);
    deckMat = new THREE.MeshStandardMaterial({ map: tex, normalMap: rtn, roughness: truss ? 0.45 : girders ? 0.35 : 0.55, metalness: truss ? 0.3 : 0.1, side: THREE.DoubleSide });
    skinRoof(deckMat, ROOF_PANEL, ROOF_PANEL);
    const deck = new THREE.Mesh(deckGeometry(THREE, { ...shape, runs: roofRuns }, R), deckMat);
    deck.castShadow = deck.receiveShadow = true;
    group.add(deck);
    own.push(tex, deckMat, deck.geometry);

    // travi lungo tutto il tetto: bordo davanti e, nel reticolare, i correnti inferiori
    const N = Math.max(2, Math.round((R.dOut - R.dIn) / 3.5));
    const pos = [], idx = [[], [], []];
    const bar = (d, h, w, t) => [{ d: d - w / 2, h: h - t / 2, m: 0 }, { d: d + w / 2, h: h - t / 2, m: 0 }, { d: d + w / 2, h: h + t / 2, m: 0 }, { d: d - w / 2, h: h + t / 2, m: 0 }];
    const PD = pylonDist(R), PH = pylonHeight(R), chordLow = R.h(R.dOut) - 1, chordHigh = PH - 1.2;
    for (const run of roofRuns) {
      extrude(THREE, run, bar(R.dIn, R.h(R.dIn) - 0.7, 0.5, 1.4), pos, idx);
      if (!ribbed) continue;
      for (let k = 1; k <= N; k++) { const d = R.dIn + k * (R.dOut - R.dIn) / N; extrude(THREE, run, bar(d, R.h(d) - R.depth(d), 0.3, 0.3), pos, idx); }
      if (!truss) continue;
      // trave reticolare che corre tutto intorno sui piloni: quattro correnti (dentro/fuori, sopra/sotto)
      for (const dd of [PD - 1.2, PD + 1.2]) for (const hh of [chordLow, chordHigh]) extrude(THREE, run, bar(dd, hh, 0.45, 0.45), pos, idx);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx.flat());
    g.computeVertexNormals();
    const rails = new THREE.Mesh(g, steel);
    rails.castShadow = true;
    group.add(rails);
    own.push(g);

    for (const run of roofRuns) {
      const cum = runLengths(run);
      for (const u of stations(run, cum, ribbed ? TRUSS_EVERY : TRUSS_EVERY * 1.5, R.dOut)) {
        if (!ribbed) {
          // moderna: una costola sotto il tetto
          const [x0, z0] = pointAt(run, cum, u, R.dIn), [x1, z1] = pointAt(run, cum, u, R.dOut);
          beam(beams, x0, R.h(R.dIn) - 0.45, z0, x1, R.h(R.dOut) - 0.45, z1, 0.4);
          continue;
        }
        // reticolare: traliccio dal bordo davanti fino ai pilastri esterni (più alto verso fuori)
        let prev = null;
        for (let k = 0; k <= N; k++) {
          const d = R.dIn + k * (R.dOut - R.dIn) / N;
          const [x, z] = pointAt(run, cum, u, d);
          const yt = R.h(d) - 0.25, yb = R.h(d) - R.depth(d);
          beam(beams, x, yt, z, x, yb, z, 0.16);
          if (prev) {
            beam(beams, prev.x, prev.yt, prev.z, x, yt, z, 0.22);
            beam(beams, prev.x, prev.yb, prev.z, x, yb, z, 0.22);
            beam(beams, prev.x, prev.yt, prev.z, x, yb, z, 0.14);
          }
          prev = { x, z, yt, yb };
        }
      }
      if (truss) {
        const total = cum[cum.length - 1];
        // piloni a traliccio che reggono il tetto da fuori, e croci della trave perimetrale tra un pilone e l'altro
        // niente piloni addosso alle torri delle rampe (se ci sono)
        const towersAt = st.ramps ? rampStations(run, cum) : [];
        const nearTower = (u) => towersAt.some(t => Math.min(Math.abs(u - t), run.closed ? total - Math.abs(u - t) : Infinity) < 8)
          || nearEntrance(shape, st, ...pointAt(run, cum, u, 0), 4);
        let pyl = stations(run, cum, PYLON_EVERY, PD);
        if (st.facade === 'stairs') {
          // scalinate e recinzione (Maradona): niente pilone davanti al cancello al centro del lato; al suo posto due
          // piloni ai lati del cancello (come allo stadio vero) e via quelli rimasti troppo vicini
          const room = GATE_HALF + 3, flanks = [], rest = [];
          for (const u of pyl) {
            const [x0, z0] = pointAt(run, cum, u, 0), [tx0, tz0] = tangentAt(run, cum, u, 0);
            const onLong = Math.abs(z0) > shape.b * 0.5 && Math.abs(x0) < room + 2, onEnd = Math.abs(x0) > shape.a * 0.5 && Math.abs(z0) < room + 2;
            if (!onLong && !onEnd) { rest.push(u); continue; }
            const c = onLong ? x0 : z0, t = (onLong ? tx0 : tz0) || 1, ug = u - c / t;
            for (const k of [-1, 1]) flanks.push(wrapU(run, total, ug + k * room / Math.abs(t)));
          }
          const gap = (a, b) => { const dl = Math.abs(a - b); return run.closed ? Math.min(dl, total - dl) : dl; };
          pyl = [...flanks, ...rest.filter(u => flanks.every(f => gap(u, f) > 10))].filter((u, i, all) => all.findIndex(v => gap(u, v) < 1) === i);
        }
        for (const u of pyl) {
          if (nearTower(u)) continue;
          pylon(beams, run, cum, u, PD, PH);
          const [x, z] = pointAt(run, cum, u, PD), [tx, tz] = tangentAt(run, cum, u, PD);
          pylonXZ.push([x, z]);
          drumAt(drums, x, PH + 0.9, z, tz, -tx, 1.25, 5.2);
        }
        // diagonali della trave reticolare a zig-zag tra posizioni a passo regolare (misurato sulla trave)
        const S = stations(run, cum, 4, PD), last = run.closed ? S.length : S.length - 1;
        for (let i = 0; i < last; i++) {
          const ua = S[i], ub = i + 1 < S.length ? S[i + 1] : S[0] + total, um = wrapU(run, total, (ua + ub) / 2);
          for (const dd of [PD - 1.2, PD + 1.2]) {
            const [x0, z0] = pointAt(run, cum, ua, dd), [x1, z1] = pointAt(run, cum, um, dd), [x2, z2] = pointAt(run, cum, wrapU(run, total, ub), dd);
            beam(beams, x0, chordLow, z0, x1, chordHigh, z1, 0.18);
            beam(beams, x1, chordHigh, z1, x2, chordLow, z2, 0.18);
          }
        }
        // costole in rilievo sopra la lamiera
        for (const u of stations(run, cum, RIB_EVERY, PD)) {
          const [x0, z0] = pointAt(run, cum, u, R.dIn), [x1, z1] = pointAt(run, cum, u, PD);
          beam(beams, x0, R.h(R.dIn) + 0.45, z0, x1, R.h(PD) + 0.45, z1, 0.9);
        }
      } else if (!girders) {
        // moderna: pilastri che reggono il tetto da fuori (con le travi rosse il tetto è appeso a loro)
        for (const u of stations(run, cum, SUPPORT_EVERY, R.dOut - 1.5)) {
          if (nearEntrance(shape, st, ...pointAt(run, cum, u, 0), 2)) continue;
          const d = R.dOut - 1.5, [x, z] = pointAt(run, cum, u, d);
          beam(beams, x, 0, z, x, R.h(d) - 0.1, z, 0.7);
        }
      }
      if (lights === 'roof') {
        if (ribbed) {
          // reticolare e travi rosse: grandi batterie di fari appese al bordo davanti, a distanza regolare
          for (const u of stations(run, cum, 22, R.dIn + 1.4)) {
            const [x, z] = pointAt(run, cum, u, R.dIn + 1.4);
            lampBank(lamps, frames, x, R.h(R.dIn) - 3.4, z, 4, 3);
          }
        } else {
          for (const u of stations(run, cum, LAMP_EVERY, R.dIn + 0.6)) {
            const [x, z] = pointAt(run, cum, u, R.dIn + 0.6);
            lampAt(lamps, x, R.h(R.dIn) - 2.1, z, 2.4, 1.3);
          }
        }
      }
    }
    if (lights === 'roof') {
      // di notte: sei luci lungo il bordo del tetto
      const run = { pts: shape.path, closed: true }, cum = runLengths(run), total = cum[cum.length - 1];
      for (let k = 0; k < 6; k++) { const [x, z] = pointAt(run, cum, (k + 0.5) * total / 6, R.dIn); spots.push([x, R.h(R.dIn) - 2, z]); }
    }
  }

  // torre faro: fusto che si assottiglia, testata rivolta verso il centro con file di fari, telaio scuro e passerella
  const towersAt = []; // dove stanno le torri faro (l'ondulazione della copertura non le tocca)
  const floodTower = (x, z, H) => {
    towersAt.push([x, z]);
    for (const [y0, y1, r] of [[0, H * 0.45, 1.25], [H * 0.45 - 0.2, H * 0.8, 0.95], [H * 0.8 - 0.2, H, 0.7]]) {
      boxAt(drums, x, (y0 + y1) / 2, z, [r, 0, 0], [0, y1 - y0, 0], [0, 0, r]);
    }
    const l = Math.hypot(x, z) || 1, fx = -x / l, fz = -z / l, rx = -fz, rz = fx, hy = H + 3, W = 11, Hh = 7;
    boxAt(frames, x, hy, z, [rx * W, 0, rz * W], [0, Hh, 0], [-fx * 0.6, 0, -fz * 0.6]);
    boxAt(frames, x + fx * 0.6, hy - Hh / 2 - 0.25, z + fz * 0.6, [rx * W, 0, rz * W], [0, 0.25, 0], [-fx * 1.8, 0, -fz * 1.8]);
    for (let i = 0; i < 6; i++) {
      for (let j = 0; j < 4; j++) {
        const a = (i - 2.5) * 1.75, b = (j - 1.5) * 1.65;
        lampAt(lamps, x + rx * a + fx * 0.45, hy + b, z + rz * a + fz * 0.45, 1.5, 1.25);
      }
    }
    spots.push([x, hy, z]);
  };
  if (lights === 'towers' && G) {
    for (const [x, z] of G.towers) { lampBank(lamps, frames, x, G.towerTop + 7, z, 6, 4); spots.push([x, G.towerTop + 7, z]); }
  } else if (lights === 'towers') {
    const d = towerDist(shape, st), H = towerHeight(shape, st);
    for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
      // punto del bordo più vicino alla diagonale di questo quarto
      let best = null, err = Infinity;
      for (const p of shape.path) {
        if (p.x * sx <= 0 || p.z * sz <= 0) continue;
        const e = Math.abs(Math.atan2(Math.abs(p.z) / shape.b, Math.abs(p.x) / shape.a) - Math.PI / 4);
        if (e < err) { err = e; best = p; }
      }
      // con le coperture che avvolgono lo stadio la torre sta fuori dall'involucro
      const env = envelopeRow(shape, st), l = Math.hypot(best.mx, best.mz) || 1;
      const dd = env ? Math.max(d, beyondRow(env, best.x, best.z, best.mx / l, best.mz / l) / l + 4) : d;
      floodTower(best.x + best.mx * dd, best.z + best.mz * dd, H);
    }
  }

  if (st.facade === 'struts') {
    // struttura in cemento a vista: grande anello sul bordo in alto, sotto inclinato degli spalti con travi e pilastri,
    // ballatoio chiaro a metà, piattaforma tutto intorno (pavimento e bordo colorati, ringhiera chiara);
    // sotto la piattaforma il basamento bianco con le finestre solo sui lati lunghi, sulle curve i pilastri
    const tiers = shape.tiers;
    const rect = (d0, d1, h0, h1, m) => [[d0, h0], [d1, h0], [d1, h1], [d0, h1]].map(([d, h]) => ({ d, h, m }));
    const Hw = Math.max(8.5, tiers[0].top * 0.6);                       // ballatoio
    const pos = [], idx = [[], [], [], []];
    for (const run of shape.runs) {
      const T = runTop(run), o = runOuter(run);
      const walk = [[tiers[0].back - 1, Hw - 0.5], [o + 0.4, Hw - 0.5], [o + 0.4, Hw + 1.1], [o + 0.15, Hw + 1.1], [o + 0.15, Hw], [tiers[0].back - 1, Hw]].map(([d, h]) => ({ d, h, m: 1 }));
      extrude(THREE, run, rect(o, o + 0.9, T.top + 2.2 - 4.5, T.top + 2.2, 0), pos, idx); // anello in alto
      extrude(THREE, run, walk, pos, idx);
      const Hp = PLATFORM_H, po = o + PLATFORM_OUT;
      extrude(THREE, run, [[o + 0.2, Hp - 0.6, 0], [po, Hp - 0.6, 3], [po, Hp, 3], [o + 0.2, Hp, 3]].map(([d, h, m]) => ({ d, h, m })), pos, idx); // piattaforma
      extrude(THREE, run, rect(po - 0.14, po, Hp, Hp + 1.1, 1), pos, idx);              // ringhiera
      for (const side of subRuns(run, onLongSide)) {
        // basamento fino al bordo della piattaforma (le finestre si vedono sotto il bordo blu)
        extrude(THREE, side, rect(o + 0.5, po - 0.3, 0, Hp - 0.6, 1), pos, idx);
        extrude(THREE, side, rect(po - 0.4, po - 0.15, 0, 0.55, 3), pos, idx);          // fascia a terra
        // finestre del basamento
        const scum = runLengths(side), stotal = scum[scum.length - 1];
        for (const u of stations(side, scum, 4.5, po - 0.25)) {
          if (u < 1.8 || u > stotal - 1.8) continue;
          const [x, z] = pointAt(side, scum, u, po - 0.25), [tx, tz] = tangentAt(side, scum, u, po - 0.25);
          boxAt(windows, x, 2.2, z, [tx * 2.6, 0, tz * 2.6], [0, 2.4, 0], [-tz * 0.16, 0, tx * 0.16]);
          boxAt(windows, x, 4.15, z, [tx * 2.6, 0, tz * 2.6], [0, 0.8, 0], [-tz * 0.16, 0, tx * 0.16]);
        }
      }
      // sulle curve la piattaforma poggia su pilastri (sotto è aperto)
      for (const curve of subRuns(run, (p) => !onLongSide(p))) {
        const ccum = runLengths(curve);
        for (const u of stations(curve, ccum, PILASTER_EVERY, po - 0.6)) {
          for (const dd of [o + 2.4, po - 0.6]) { const [x, z] = pointAt(curve, ccum, u, dd); beam(pilasters, x, 0, z, x, Hp - 0.6, z, 0.75); }
        }
      }
      const cum = runLengths(run);
      for (const t of run.tiers) {
        const d0 = t.i === 0 ? t.D + 6 : t.D, d1 = t.back + WALL;
        const prevBack = t.i === 0 ? t.D + 6 : tiers[t.i - 1].back + WALL;
        for (const u of stations(run, cum, PILASTER_EVERY, o)) {
          // trave inclinata sotto l'anello e pilastri che la reggono (dove sotto non c'è l'anello di sotto)
          const [x0, z0] = pointAt(run, cum, u, d0), [x1, z1] = pointAt(run, cum, u, d1);
          beam(pilasters, x0, t.under(d0) - 0.6, z0, x1, t.under(d1) - 0.6, z1, 0.9);
          for (const dc of [t.back - 0.5, (prevBack + t.back) / 2]) {
            if (dc <= prevBack + 0.5 || t.under(dc) < 3) continue;
            const [xc, zc] = pointAt(run, cum, u, dc);
            beam(pilasters, xc, 0, zc, xc, t.under(dc) - 1, zc, 1.1);
          }
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    let start = 0;
    idx.forEach((list, m) => { g.addGroup(start, list.length, m); start += list.length; });
    g.setIndex(idx.flat());
    g.computeVertexNormals();
    const facade = new THREE.Mesh(g, [structMat, parapetMat, structMat, accent]); // 2 = tappi dei tratti aperti
    facade.castShadow = facade.receiveShadow = true;
    group.add(facade);
    own.push(g);
  }

  let cubePanel = null, cubeDiscs = null; // pannello sul cubo e dischi del logo (Amsterdam ArenA): tele e texture
  if (st.facade === 'arena') {
    // Amsterdam ArenA: l'anello di sopra a sbalzo (da fuori il sotto a gradoni) retto da grandi travi inclinate chiare,
    // da terra fino al bordo, a forcella in cima; a metà la fascia bianca con le righe rosse davanti al ballatoio; sotto le
    // vetrate (su una tribuna il basamento con lo zig-zag giallo); sul bordo del tetto apribile le righe rosse; su una
    // curva il cubo bianco coi cerchi e il pannello (nome, logo o immagine), tra le due torri cilindriche delle scale;
    // sulle tribune l'ingresso principale (edificio a strisce gialle, torri e disco del logo)
    const rect = (d0, d1, h0, h1, m) => [[d0, h0], [d1, h0], [d1, h1], [d0, h1]].map(([d, h]) => ({ d, h, m }));
    const pos = [], idx = [[], [], [], [], []], ribs = [], reds = [], poles = [], slitsCyl = [], frameW = [], cubeBox = [], discs = [], rims = [], drumsA = [], slits = [];
    const podium = { pos: [], uv: [], idx: [] }, C = arenaCubeOf(shape, st), cubeAt = (x, z) => x * C.sgn > 0 && Math.abs(z) < C.W / 2 + 2;
    for (const run of shape.runs) {
      const rt = run.tiers, up = rt.length > 1 ? rt[rt.length - 1] : null, lo = up ? rt[rt.length - 2] : rt[0];
      const o = runOuter(run), cum = runLengths(run), total = cum[cum.length - 1], lb = lo.back + WALL;
      const hDeck = up ? lo.top + 1.2 : wallTopOf(run) - 3.4, sof = (d) => (up ? up.under(d) : wallTopOf(run));
      const hUnder = Math.max(3, lo.under(lo.back) + 0.2);
      // trave inclinata: da terra vicino al muro fino sotto il bordo dell'anello di sopra
      const dB0 = lb + 0.6, dT = up ? o - 0.6 : o + 0.3, hT = up ? sof(dT) - 0.3 : hDeck, strutD = (h) => dB0 + (dT - dB0) * h / hT;
      const dBand = up ? strutD(hDeck + 1.6) + 0.95 : o + 0.45;
      // vetrate in basso (sotto l'anello di sotto) e, sulla tribuna +z, il basamento colorato (dietro l'edificio d'ingresso)
      const pod = (p) => p.z > 0 && p.mz > 0.55;
      for (const sub of subRuns(run, (p) => !pod(p))) extrude(THREE, sub, rect(lb, lb + 0.08, 0, hUnder, 2), pos, idx);
      for (const sub of subRuns(run, pod)) stripUV(sub, [{ d: lb + 0.1, h: 0 }, { d: lb + 0.1, h: hUnder }], podium, 16, hUnder);
      // ballatoio e fascia bianca davanti; dietro il ballatoio il muro chiude fin sotto l'anello di sopra (da fuori non si
      // vede il campo), del colore del sotto degli spalti e con le righe scure dei gradoni (sembra che il sotto continui)
      if (up) {
        extrude(THREE, run, rect(lb - 0.2, dBand, hDeck - 0.5, hDeck, 1), pos, idx);
        for (let i = 1; i < rt.length; i++) {
          const d = rt[i - 1].back + WALL - 0.15, h0 = i === 1 ? hDeck - 0.5 : rt[i - 1].under(d) - 0.3, h1 = rt[i].under(d) + 0.4;
          extrude(THREE, run, rect(d, d + 0.12, h0, h1, 1), pos, idx);
          for (let h = h0 + 1.6; h < h1 - 0.5; h += 1.05) extrude(THREE, run, rect(d + 0.12, d + 0.2, h, h + 0.16, 4), pos, idx);
        }
      }
      extrude(THREE, run, rect(dBand - 0.35, dBand, hDeck - 1.2, hDeck + 1.8, 0), pos, idx);
      for (const u of stations(run, cum, 9, o)) {
        const [xo, zo] = pointAt(run, cum, u, o);
        if (cubeAt(xo, zo) || nearEntrance(shape, st, xo, zo, 3)) continue;
        // riga rossa sulla fascia e, sopra, sul bordo del tetto apribile
        const [xb, zb] = pointAt(run, cum, u, dBand + 0.04), [tx, tz] = tangentAt(run, cum, u, dBand);
        boxAt(reds, xb, hDeck + 0.3, zb, [tx * 0.9, 0, tz * 0.9], [0, 3, 0], [-tz * 0.08, 0, tx * 0.08]);
        if (st.roof === 'retract' && R) {
          const [xr, zr] = pointAt(run, cum, u, R.dOut + 0.08), y = R.h(R.dOut);
          boxAt(reds, xr, y - 0.95, zr, [tx * 1.1, 0, tz * 1.1], [0, 2.5, 0], [-tz * 0.08, 0, tx * 0.08]);
        }
        if (!up) { const [x1, z1] = pointAt(run, cum, u, o + 0.4); beam(ribs, x1, 0, z1, x1, hDeck - 1.2, z1, 0.8); continue; }
        // trave inclinata a forcella in cima (due braccia fino al bordo)
        const [x0, z0] = pointAt(run, cum, u, dB0), hm = hT * 0.74, [xm, zm] = pointAt(run, cum, u, strutD(hm));
        beam(ribs, x0, 0, z0, xm, hm, zm, 1.15);
        for (const k of [-1, 1]) { const [x2, z2] = pointAt(run, cum, wrapU(run, total, u + k * 1.7), dT); beam(ribs, xm, hm, zm, x2, hT, z2, 0.75); }
      }
    }
    // cubo bianco coi cerchi al centro della curva, con la vetrata d'ingresso e il pannello rosso col nome
    if (shape.runs.some(r => r.pts.some(p => p.x * C.sgn > shape.a - 1)) && !nearEntrance(shape, st, C.sgn * shape.a, 0, C.W / 2)) {
      const sg = C.sgn, X = (d) => sg * (shape.a + d), Dm = (C.d0 + C.d1) / 2, Dd = C.d1 - C.d0;
      boxAt(cubeBox, X(Dm), C.H / 2, 0, [Dd, 0, 0], [0, C.H, 0], [0, 0, C.W]);
      boxAt(slits, X(Dm + 0.2), C.H + 0.2, 0, [Dd + 0.6, 0, 0], [0, 0.4, 0], [0, 0, C.W + 0.6]);         // cornice in cima
      boxAt(slits, X(C.d1 + 0.05), 2.2, 0, [0.12, 0, 0], [0, 3.6, 0], [0, 0, C.W - 2]);                  // vetrata
      for (let k = -6; k <= 6; k++) boxAt(frameW, X(C.d1 + 0.12), 2.2, k * (C.W - 2) / 13, [0.1, 0, 0], [0, 3.6, 0], [0, 0, 0.12]);
      const rr = Math.min((C.H - C.base) / 7, C.W * 0.11);
      for (const zc of [-C.W * 0.33, C.W * 0.33]) for (let j = 0; j < 3; j++) {
        const y = C.base + (C.H - C.base) * (j + 0.5) / 3;
        boxAt(rims, X(C.d1 + 0.1), y, zc, [0, 0, rr + 0.45], [0.3 * sg, 0, 0], [0, rr + 0.45, 0]);
        boxAt(discs, X(C.d1 + 0.2), y, zc, [0, 0, rr], [0.3 * sg, 0, 0], [0, rr, 0]);
      }
      // pannello (nome dello stadio, logo o immagine: lo dipinge buildStadium, vedi paintCube) con la cornice scura
      const pw = C.panelW, [h0, h1] = C.red, aspect = pw / (h1 - h0), cv = document.createElement('canvas');
      cv.width = 1024; cv.height = Math.max(64, Math.round(1024 / aspect));
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      const g = new THREE.PlaneGeometry(pw, h1 - h0), pm = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.05 }), m = new THREE.Mesh(g, pm);
      m.position.set(X(C.d1 + 0.07), (h0 + h1) / 2, 0);
      m.rotation.y = sg * Math.PI / 2;
      boxAt(slits, X(C.d1 + 0.03), (h0 + h1) / 2, 0, [0.06, 0, 0], [0, h1 - h0 + 0.5, 0], [0, 0, pw + 0.5]);
      nightGlow.push([pm, 0.05, 0.5]);
      group.add(m);
      own.push(tex, g, pm);
      cubePanel = { canvas: cv, tex, aspect };
      // le due torri cilindriche delle scale ai lati del cubo
      const run = shape.runs.find(r => r.pts.some(p => p.x * sg > shape.a - 1));
      for (const zt of [-1, 1]) {
        const q = shape.path.filter(p => p.x * sg > 0).reduce((m2, p) => (Math.abs(p.z + p.mz * (shape.outer + 6) - zt * (C.W / 2 + 13)) < Math.abs(m2.z + m2.mz * (shape.outer + 6) - zt * (C.W / 2 + 13)) ? p : m2));
        const x = q.x + q.mx * (shape.outer + 6), z = q.z + q.mz * (shape.outer + 6), Ht = (run && run.tiers.length > 1 ? run.tiers[run.tiers.length - 2].top : 8) + 2.4;
        if (nearEntrance(shape, st, q.x, q.z, 6)) continue;
        boxAt(drumsA, x, Ht / 2, z, [4.6, 0, 0], [0, Ht, 0], [0, 0, 4.6]);
        for (let y = 2.6; y < Ht - 1; y += 2.8) boxAt(slits, x, y, z, [4.65, 0, 0], [0, 0.35, 0], [0, 0, 4.65]);
      }
    }
    // ingresso principale sulle due tribune (come all'ArenA): l'edificio basso davanti, a pannelli grigi con le strisce
    // gialle e il piano terra vetrato con l'ingresso; accanto le due torri di cemento (con i pali bianchi) e, tra le due, il
    // muro col grande disco del logo e la pensilina curva sotto. Con il tetto apribile una delle torri è il suo pilone
    const AR = st.roof === 'retract' ? retractOf(shape, st) : null, lowT = shape.tiers.length > 1 ? shape.tiers[shape.tiers.length - 2] : shape.tiers[0];
    const Hb = Math.min(15, lowT.top + 3.7), Db = 12, L = 2 * Math.max(10, Math.min(shape.a - 4, (AR ? AR.xc : shape.a) - 7));
    const officeT = new THREE.CanvasTexture(arenaOfficeCanvas());
    officeT.wrapS = officeT.wrapT = THREE.RepeatWrapping; officeT.colorSpace = THREE.SRGBColorSpace; officeT.anisotropy = 8;
    officeT.repeat.set(L / 16, Hb / 14);
    const officeMat = new THREE.MeshStandardMaterial({ map: officeT, roughness: 0.6 });
    own.push(officeT, officeMat);
    for (const sz of [1, -1]) {
      if (!shape.runs.some(r => r.pts.some(p => sideOfPoint(p) === (sz > 0 ? 0 : 2) && Math.abs(p.x) < 2))) continue;
      if (nearEntrance(shape, st, 0, sz * shape.b, L / 2)) continue;
      const zf = shape.b + shape.outer + 0.6, zc = sz * (zf + Db / 2), Z = (dz) => sz * (zf + dz);
      boxAt(cubeBox, 0, Hb / 2, zc, [L, 0, 0], [0, Hb, 0], [0, 0, Db]);
      boxAt(slits, 0, Hb + 0.25, zc, [L + 0.6, 0, 0], [0, 0.5, 0], [0, 0, Db + 0.6]);                   // cornice
      const fg = new THREE.PlaneGeometry(L, Hb), fm = new THREE.Mesh(fg, officeMat);
      fm.position.set(0, Hb / 2, Z(Db + 0.03)); fm.rotation.y = sz > 0 ? 0 : Math.PI;
      group.add(fm); own.push(fg);
      // ingresso: vano scuro sul lato verso le torri, con i gradini davanti
      const xe = -sz * (L / 2 - 7);
      boxAt(slits, xe, 2.1, Z(Db + 0.05), [9, 0, 0], [0, 4.2, 0], [0, 0, 0.3]);
      for (let k = 0; k < 4; k++) { const hk = 0.18 * (4 - k); boxAt(cubeBox, xe, hk / 2, Z(Db + 0.25 + k * 0.45), [11, 0, 0], [0, hk, 0], [0, 0, 0.45]); }
      // le due torri (una è il pilone del tetto apribile, se c'è) e il muro col disco tra le due
      const tA = AR ? [-sz * AR.xc, sz * AR.Zt] : [-sz * (L / 2 + 5.5), Z(4)], tB = [tA[0] - sz * 17, tA[1]];
      const hT = AR ? AR.yb(AR.Zt) - 1.2 : Hb + 14, top = hT + 9;
      for (const [x, z, own2] of [[...tA, !!AR], [...tB, false]]) {
        if (own2) continue;
        boxAt(pilasters, x, hT / 2, z, [7.5, 0, 0], [0, hT, 0], [0, 0, 7.5]);
        boxAt(poles, x, (hT - 1 + top) / 2, z, [1.6, 0, 0], [0, top - hT + 1, 0], [0, 0, 1.6]);
        for (const [y, r] of [[top + 0.3, 3.6], [top - 2.6, 3]]) boxAt(poles, x, y, z, [r, 0, 0], [0, 0.55, 0], [0, 0, r]);
      }
      const xm = (tA[0] + tB[0]) / 2, zw = tA[1] + sz * 2.6, hW = Math.min(hT - 2, 24), hD = Math.min(hW - 5, 16);
      boxAt(pilasters, xm, hW / 2, tA[1], [17, 0, 0], [0, hW, 0], [0, 0, 5]);
      // disco del logo: corona bianca e il disco dipinto (logo o nome, vedi paintCube)
      boxAt(poles, xm, hD, zw + sz * 0.25, [4.3, 0, 0], [0, 0, 0.5 * sz], [0, 4.3, 0]);
      const dcv = document.createElement('canvas');
      dcv.width = dcv.height = 512;
      const dtex = new THREE.CanvasTexture(dcv);
      dtex.colorSpace = THREE.SRGBColorSpace; dtex.anisotropy = 8;
      const dg = new THREE.CircleGeometry(3.9, 48), dm = new THREE.MeshStandardMaterial({ map: dtex, roughness: 0.5, emissive: 0xffffff, emissiveMap: dtex, emissiveIntensity: 0.05 });
      const disc = new THREE.Mesh(dg, dm);
      disc.position.set(xm, hD, zw + sz * 0.52); disc.rotation.y = sz > 0 ? 0 : Math.PI;
      nightGlow.push([dm, 0.05, 0.55]);
      group.add(disc); own.push(dtex, dg, dm);
      (cubeDiscs || (cubeDiscs = [])).push({ canvas: dcv, tex: dtex });
      // pensilina curva sotto il disco (metà dentro il muro) con la fascia scura
      boxAt(poles, xm, 6.4, zw, [8, 0, 0], [0, 0.9, 0], [0, 0, 8]);
      boxAt(slitsCyl, xm, 6.95, zw, [8.15, 0, 0], [0, 0.35, 0], [0, 0, 8.15]);
      for (const k of [-1, 1]) beam(frameW, xm + k * 5.5, 0, zw + sz * 4.2, xm + k * 5.5, 6, zw + sz * 4.2, 0.35);
    }
    inst(dark, slitsCyl, cylinder);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    let start = 0;
    idx.forEach((list, m) => { g.addGroup(start, list.length, m); start += list.length; });
    g.setIndex(idx.flat());
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, [cladMat, structMat, winMat, accent, dark]);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    own.push(g);
    const pg = uvGeometry(THREE, podium);
    if (pg) {
      const pt = new THREE.CanvasTexture(arenaPodiumCanvas());
      pt.wrapS = pt.wrapT = THREE.RepeatWrapping; pt.colorSpace = THREE.SRGBColorSpace; pt.anisotropy = 8;
      const pm = new THREE.MeshStandardMaterial({ map: pt, roughness: 0.55, side: THREE.DoubleSide, emissive: 0xffd9a0, emissiveIntensity: 0 });
      nightGlow.push([pm, 0, 0.12]);
      const m = new THREE.Mesh(pg, pm);
      m.receiveShadow = true;
      group.add(m);
      own.push(pt, pm, pg);
    }
    inst(stoneLight, ribs);
    inst(accent, reds);
    inst(sculptMat, poles, cylinder);
    inst(sculptMat, frameW);
    inst(cladMat, cubeBox);
    inst(dark, slits);
    inst(steel, rims, cylinder);
    inst(winMat, discs, cylinder);
    inst(stoneLight, drumsA, cylinder);
  }

  if (st.facade === 'stairs') {
    // Maradona: sotto lo sbalzo dell'anello di sopra, in ogni campata, le scale a forbice in cemento grigio: due rampe
    // parallele alla facciata che si incrociano a X (una sale verso destra, l'altra verso sinistra un po' più dentro), col
    // sotto a dente di sega e i pianerottoli alle estremità; da terra al ballatoio e dal ballatoio a quello alto. Tra una
    // campata e l'altra le grandi travi inclinate che reggono lo sbalzo; dietro il muro scuro chiude fin sotto l'anello di
    // sopra (da fuori non si vede il campo); davanti la fascia del ballatoio in cemento a pannelli; a terra il muretto con
    // la ringhiera e, più fuori, la recinzione gialla con i cancelli al centro di ogni lato e le insegne blu dei settori
    const rect = (d0, d1, h0, h1, m) => [[d0, h0], [d1, h0], [d1, h1], [d0, h1]].map(([d, h]) => ({ d, h, m }));
    const pos = [], idx = [[], [], [], []], steps = [], slabs = [], struts = [], joints = [], rails = [], rails2 = [], idx2 = [[], [], [], []], fence = [], fIdx = [[], [], []], greenRails = [];
    // cemento: fasce più chiare, scale e travi grigie, di notte appena illuminati dai lampioni sotto lo sbalzo
    const concrete = (f, glow) => {
      const m = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide, emissive: 0xffc98a, emissiveIntensity: 0 });
      triplanar(m, stoneTex, 0.25);
      repaint.push((s2) => m.color.set(shade(s2.colors.structure, f)));
      nightGlow.push([m, 0, glow]);
      own.push(m);
      return m;
    };
    const lightMat = concrete(1.08, 0.14), stairMat = concrete(0.86, 0.1), beamMat = concrete(0.86, 0.1);
    const paintMat = concrete(1.18, 0.12); // torri delle scale: cemento dipinto, più chiaro delle costole e del sotto
    const towerPos = [], ribPos = [];
    const prismPos = [];
    // prisma da una faccia (punti 3D, poligono convesso) a un'altra uguale spostata: tappi a ventaglio e lati piani
    const prism = (front, back, buf = prismPos) => {
      const tri = (a, b, c) => buf.push(...a, ...b, ...c), n = front.length;
      for (let i = 1; i < n - 1; i++) { tri(front[0], front[i], front[i + 1]); tri(back[0], back[i + 1], back[i]); }
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(front[i], back[i], back[j]); tri(front[i], back[j], front[j]); }
    };
    // pezzo della clessidra: poligono convesso nel piano della facciata (punti [u, h], u lungo il giro dal centro um)
    // spinto in profondità da d0 a d1
    const piece = (run, cum, um, pts, d0, d1, lean = null, buf = prismPos) => {
      // lean(h): spostamento verso fuori a quell'altezza (torri delle scale inclinate come il sotto degli spalti)
      const face = (d) => pts.map(([u, h]) => { const [x, z] = pointAt(run, cum, um + u, d + (lean ? lean(h) : 0)); return [x, h, z]; });
      prism(face(d1), face(d0), buf);
    };
    // gradinata dritta che sale verso dentro (all'ingresso dei cancelli): da (dA, 0) a (dB, hB), larga w, coi muri ai lati
    const grand = (run, cum, u, w, dA, dB, hB) => {
      const n = Math.max(2, Math.round(hB / STAIR_RISE)), rise = hB / n, dd = (dB - dA) / n, [tx, tz] = tangentAt(run, cum, u, (dA + dB) / 2);
      for (let k = 0; k < n; k++) {
        const [x, z] = pointAt(run, cum, u, dA + dd * (k + 0.5)), h = rise * (k + 1);
        boxAt(steps, x, h / 2, z, [tx * w, 0, tz * w], [0, h, 0], [-tz * Math.abs(dd), 0, tx * Math.abs(dd)]);
      }
      for (const k of [-1, 1]) {
        const [x0, z0] = pointAt(run, cum, u + k * w / 2, dA), [x1, z1] = pointAt(run, cum, u + k * w / 2, dB);
        beam(struts, x0, 0.6, z0, x1, hB + 0.6, z1, 0.5);
      }
    };
    for (const run of shape.runs) {
      const T = runTop(run), o = runOuter(run), cum = runLengths(run), total = cum[cum.length - 1], rt = run.tiers;
      // zona delle scale: sotto lo sbalzo (dal muro al bordo) se c'è posto, se no davanti al muro
      const inner = rt.length > 1 ? rt[rt.length - 2].back + WALL + 0.4 : o, room = o - inner > 5.5;
      const dIn = room ? inner + 0.2 : o + 0.4, dOut = room ? o : o + 6.4, top = rt.length > 1 ? rt[rt.length - 1].under(o) : T.top;
      // come al Maradona, sotto lo sbalzo dell'anello di sopra (allungato di EXT verso fuori, fin quasi ai piloni del
      // tetto) si vede il suo sotto inclinato a strisce, che scende da sopra il bordo fin quasi a terra contro il muro
      // dell'anello di sotto: le costole e le torri delle scale ci stanno appoggiate e sono inclinate come lui
      const L = rt.length - 1, two = room && L >= 1;
      const dW = two ? rt[L - 1].back + WALL + 0.05 : o, h0L = L <= 1 ? 0 : rt[L - 1].under(dW) - 0.3;
      const EXT = two ? 2.8 : 0, oX = o + EXT, hb = T.top + 2.2 - 4.5, hW = two ? h0L + 2.5 : 0;
      const sl = two ? (oX - 0.1 - dW) / Math.max(1, hb - hW) : 0;                 // metri verso fuori per metro di salita
      const S = (h) => dW + Math.max(0, h - hW) * sl;                               // sotto inclinato a quell'altezza
      // muri che chiudono da un anello all'altro (dietro l'anello di sotto fin sotto quello di sopra); l'ultimo è il
      // sotto inclinato, con le righe orizzontali dei gradoni
      for (let i = 1; i < rt.length; i++) {
        const d = rt[i - 1].back + WALL + 0.05, h0 = i === 1 ? 0 : rt[i - 1].under(d) - 0.3, h1 = rt[i].under(d) + 0.4;
        if (i === L && two) {
          extrude(THREE, run, rect(d, d + 0.35, h0, hW + 0.2, 2), pos, idx);
          extrude(THREE, run, [[dW, hW], [oX - 0.1, hb], [oX + 0.22, hb - 0.2], [dW + 0.33, hW - 0.2]].map(([dd, hh]) => ({ d: dd, h: hh, m: 2 })), pos, idx);
          for (let h = hW + 1.0; h < hb - 0.6; h += 1.05) {
            const dd = S(h) + 0.3 + 0.2 * sl; // sulla faccia di fuori del sotto inclinato
            extrude(THREE, run, [[dd, h], [dd + 0.26, h], [dd + 0.26 + 0.14 * sl, h + 0.14], [dd + 0.14 * sl, h + 0.14]].map(([q, hh]) => ({ d: q, h: hh, m: 3 })), pos, idx);
          }
          continue;
        }
        extrude(THREE, run, rect(d, d + 0.35, h0, h1, 2), pos, idx);
        for (let h = h0 + 1.2; h < h1 - 0.4; h += 1.1) extrude(THREE, run, rect(d + 0.35, d + 0.5, h, h + 0.14, 3), pos, idx);
      }
      // sbalzo allungato (piano in cima) e fascia sul bordo
      if (EXT) extrude(THREE, run, rect(o - 0.2, oX, T.top - 0.5, T.top, 0), pos, idx);
      extrude(THREE, run, rect(oX, oX + 0.9, hb, T.top + 2.2, 0), pos, idx);
      // quota della grande gradinata dei cancelli (sale fino a un ingresso nel sotto inclinato)
      const Hg = two ? Math.min(7.5, Math.max(5, top * 0.3)) : Math.max(8.5, Math.min(top * 0.5, top - 9));
      // cancelli su questo tratto (al centro dei lati): lì la grande gradinata dritta al posto delle scale
      const gates = [];
      run.pts.forEach((p, i) => {
        const side = sideOfPoint(p), c = onLongSide(p) ? Math.abs(p.x) : Math.abs(p.z), prev = run.pts[i - 1], next = run.pts[i + 1];
        const cOf = (q) => (q && sideOfPoint(q) === side ? (onLongSide(q) ? Math.abs(q.x) : Math.abs(q.z)) : Infinity);
        // un cancello solo per lato (sul tratto chiuso il primo e l'ultimo punto possono essere lo stesso posto)
        const dup = gates.some(g => { const dl = Math.abs(g - cum[i]); return Math.min(dl, run.closed ? total - dl : Infinity) < GATE_HALF; });
        if (c < 3 && c <= cOf(prev) && c <= cOf(next) && !dup) gates.push(cum[i]);
      });
      for (const ug of gates) {
        const [xg, zg] = pointAt(run, cum, ug, 0);
        if (nearEntrance(shape, st, xg, zg, 3)) continue;
        const dEnd = two ? S(Hg) + 1.6 : dIn + 2;
        grand(run, cum, ug, 2 * GATE_HALF - 4, dOut + FENCE_OUT - 1.5, dEnd, Hg - 0.6);
        // pianerottolo in cima alla gradinata e l'ingresso scuro nel sotto inclinato
        piece(run, cum, ug, [[-(GATE_HALF - 2), Hg - 1.2], [GATE_HALF - 2, Hg - 1.2], [GATE_HALF - 2, Hg - 0.6], [-(GATE_HALF - 2), Hg - 0.6]], (two ? S(Hg) : dIn) - 0.3, dEnd + 0.2);
        if (two) {
          const [ox, oz] = pointAt(run, cum, ug, S(Hg) + 0.5), [gx, gz] = tangentAt(run, cum, ug, S(Hg)), wo = 2 * GATE_HALF - 7;
          boxAt(windows, ox, Hg + 0.7, oz, [gx * wo, 0, gz * wo], [0, 2.6, 0], [-gz * 1.4, 0, gx * 1.4]);
        }
      }
      const nearGate = (u) => gates.some(ug => { const dl = Math.abs(u - ug); return Math.min(dl, run.closed ? total - dl : Infinity) < GATE_HALF + 1; });
      // giro chiuso con i quattro cancelli (al centro dei lati): campate in multipli di 4, così i cancelli cadono sulle
      // costole e le campate sono simmetriche rispetto a ogni cancello (otto torri uguali e simmetriche)
      const four = run.closed && gates.length === 4;
      const n = four ? 4 * Math.max(1, Math.round(total / (4 * STAIR_BAY))) : Math.max(1, Math.round(total / STAIR_BAY)), bay = total / n;
      // torri delle scale: due per settore, a destra e a sinistra del cancello (a circa 3/10 della lunghezza del settore),
      // nella campata più vicina
      const stairBays = new Set();
      const blockedAt = (kk) => {
        const uc = (kk + 0.5) * bay, [cx, cz] = pointAt(run, cum, uc, oX), [ttx, ttz] = tangentAt(run, cum, uc, oX);
        return pylonXZ.some(([px, pz]) => Math.hypot(px - cx, pz - cz) < 25 && Math.abs((px - cx) * ttx + (pz - cz) * ttz) < 4.5);
      };
      if (four) {
        // due torri per lato, nella seconda campata da ogni parte del cancello (o la prima o la terza se lì c'è un pilone
        // del tetto davanti): stessa scelta ai due lati, quindi sempre simmetriche
        for (const ug of gates) {
          const kg = Math.round(ug / bay), j = [1, 0, 2].find(jj => !blockedAt(((kg + jj) % n + n) % n) && !blockedAt(((kg - 1 - jj) % n + n) % n)) ?? 1;
          stairBays.add(((kg + j) % n + n) % n); stairBays.add(((kg - 1 - j) % n + n) % n);
        }
      }
      for (const ug of four ? [] : gates) {
        const side = sideOfPoint(run.pts[cum.findIndex(c => Math.abs(c - ug) < 1e-6)] || run.pts[0]);
        let len = 0;
        for (let i = 0; i < run.pts.length - (run.closed ? 0 : 1); i++) {
          const p = run.pts[i], q = run.pts[(i + 1) % run.pts.length];
          if (sideOfPoint(p) === side && sideOfPoint(q) === side) len += Math.hypot(q.x - p.x, q.z - p.z);
        }
        for (const sg of [-1, 1]) {
          const ut = ug + sg * Math.max(GATE_HALF + bay * 0.6, len * 0.3);
          if (!run.closed && (ut < 0 || ut > total)) continue;
          let kb = ((Math.floor(wrapU(run, total, ut) / bay) % n) + n) % n;
          // non con un pilone d'acciaio del tetto proprio davanti al centro: si prova la campata accanto
          const blocked = (kk) => {
            const uc = (kk + 0.5) * bay, [cx, cz] = pointAt(run, cum, uc, oX), [ttx, ttz] = tangentAt(run, cum, uc, oX);
            return pylonXZ.some(([px, pz]) => Math.hypot(px - cx, pz - cz) < 25 && Math.abs((px - cx) * ttx + (pz - cz) * ttz) < 4.5);
          };
          // e mai due torri vicine: almeno due campate libere tra l'una e l'altra
          const apart = (kk) => [...stairBays].every(o2 => { const dl = Math.abs(o2 - kk); return Math.min(dl, run.closed ? n - dl : Infinity) >= 3; });
          // ...e non attaccate al cancello
          const offGate = (kk) => { const dl = Math.abs((kk + 0.5) * bay - ug); return Math.min(dl, run.closed ? total - dl : Infinity) >= GATE_HALF + bay / 2 + 2; };
          const cand = [0, sg, -sg, 2 * sg].map(step => (run.closed ? (kb + step + n) % n : kb + step)).filter(kk => kk >= 0 && kk < n && apart(kk) && offGate(kk));
          const pick = cand.find(kk => !blocked(kk)) ?? cand[0];
          if (pick !== undefined) stairBays.add(pick);
        }
      }
      // torri: dietro (in alto ad altezza h) appoggiate al sotto inclinato con 2,4 m liberi sopra ogni pianerottolo, profonde
      // Td; senza sbalzo (un anello solo) davanti al muro, appena inclinate
      const Td = 2.4, PW = 0.25, back0 = two ? (h) => Math.max(dW + 0.3, S(h) + 2.4 * sl) : (h) => o + 0.4 + 0.22 * h;
      // in cima il ballatoio sta subito sotto la fascia sul bordo dello sbalzo
      const Gt = two ? Math.max(7, Math.min(hb - 1.7, hW + (oX + 0.9 - Td - 2.4 * sl - dW) / Math.max(0.05, sl))) : Math.max(7, T.top - 3);
      // tutta la torre viene in avanti salendo (più in alto, più avanti): in cima il ballatoio arriva a filo del bordo
      // dello sbalzo, come al Maradona; da lì una passerella porta dentro, sotto gli spalti
      const Etop = two ? Math.max(0, oX + 0.9 - (back0(Gt) + Td)) : 0;
      const back = (h) => back0(h) + Etop * Math.min(1, Math.max(0, h / Gt));
      const H1 = Gt + 1.1, p = 1.1 / H1; // altezza del parapetto del pianerottolo in cima; parapetto (frazione)
      for (let k = 0; k < n; k++) {
        const ua = k * bay, um = ua + bay / 2;
        if (!run.closed && (ua < 0.5 || ua + bay > total - 0.5)) continue;
        // costola di cemento tra una campata e l'altra, perpendicolare alla facciata: da terra contro il muro sale lungo
        // il sotto inclinato fino alla fascia sul bordo dello sbalzo
        if (!nearGate(ua)) {
          const rw = 0.8, ribD = 2.1;
          const prof = two
            ? [[dW, 0], [dW + ribD, 0], [oX + 0.9, (oX + 0.9 - dW - ribD) / Math.max(0.05, sl)], [oX + 0.9, hb], [oX - 0.1, hb], [dW, hW]]
            : [[o, 0], [o + 3.2, 0], [o + 0.6, T.top + 2.2], [o, T.top + 2.2]];
          const clip = prof.map(([dd, hh]) => [dd, Math.min(hh, hb)]);
          // (come al Maradona: strette a terra, sempre più larghe salendo fino alla fascia dello sbalzo)
          const wAt = (hh) => rw * (0.85 + 1.4 * Math.min(1, Math.max(0, hh / hb)) ** 1.4);
          const face = (k2, inset = 0) => clip.map(([dd, hh]) => { const [x, z] = pointAt(run, cum, wrapU(run, total, ua + k2 * (wAt(hh) - inset)), dd); return [x, hh, z]; });
          prism(face(1), face(-1), ribPos);
          // spigolo di fuori smussato: sul fronte una faccia più stretta che sporge un poco
          if (two) {
            const fr = (k2) => [[oX + 0.9, hb], [dW + ribD, 0]].map(([dd, hh]) => { const [x, z] = pointAt(run, cum, wrapU(run, total, ua + k2 * (wAt(hh) - 0.35)), dd + 0.3); return [x, hh, z]; });
            const bk = (k2) => [[oX + 0.9, hb], [dW + ribD, 0]].map(([dd, hh]) => { const [x, z] = pointAt(run, cum, wrapU(run, total, ua + k2 * wAt(hh)), dd - 0.02); return [x, hh, z]; });
            const [a1, a2] = fr(1), [b1, b2] = fr(-1), [c1, c2] = bk(1), [d1, d2] = bk(-1);
            prism([a1, a2, b2, b1], [c1, c2, d2, d1], ribPos);
          }
        }
        const [xa, za] = pointAt(run, cum, um, 0);
        if (!stairBays.has(k) || nearEntrance(shape, st, xa, za, 3)) continue;
        // torre delle scale (come al Maradona, dal disegno in sezione): tra due costole, inclinata come loro, con le rampe
        // che si incrociano in profondità (a X, viste di lato). Coordinate locali: u lungo la facciata dal centro della
        // campata, h altezza, d profondità dal sotto inclinato verso fuori (lo zero segue l'inclinazione: back). Percorso:
        // da terra la scalinata centrale sale verso dentro e le due rampe basse (corrimano verdi) salgono verso i lati e
        // verso dentro fino ai ballatoi bassi; le gambe salgono verso fuori fino ai pianerottoli laterali (con le insegne
        // del settore, sporgono); le rampe di mezzo salgono verso il centro e verso dentro fino al nodo; la rampa centrale
        // (il "pilastro", che da fuori si vede da sotto) sale verso fuori fino al pianerottolo centrale in alto; da lì le
        // rampe a V salgono verso i lati e verso dentro fino ai pianerottoli in cima, contro le costole, da cui si entra
        const U = bay / 2 - 0.8 - 0.05, DZ = 4.2, Hs = Gt / 0.905, TH = 0.65, PWt = 0.22, RAIL = 1.1;
        const hLow = Math.max(1.8, 0.19 * Hs), hB = 0.28 * Hs, hS = 0.42 * Hs, hN = 0.53 * Hs, hT = 0.84 * Hs, hTop = Gt;
        // punto locale [u, h, d, hr] nel mondo: la profondità parte dal sotto inclinato all'altezza hr (per ogni pezzo
        // quella del suo piano, così pareti e parapetti restano dritti e la torre sale inclinata a gradini)
        const Wl = ([u, h, d, hr = h]) => { const [x, z] = pointAt(run, cum, um + u, back(hr) + d); return [x, h, z]; };
        const hexa = (c, buf = towerPos) => prism(c.slice(0, 4).map(Wl), c.slice(4).map(Wl), buf);
        const box = (u0, u1, h0, h1, d0, d1, hr = h0, buf = towerPos) => {
          const [ua, ub] = u0 < u1 ? [u0, u1] : [u1, u0];
          hexa([[ua, h0, d0, hr], [ub, h0, d0, hr], [ub, h1, d0, hr], [ua, h1, d0, hr], [ua, h0, d1, hr], [ub, h0, d1, hr], [ub, h1, d1, hr], [ua, h1, d1, hr]], buf);
        };
        // blocco che si stringe verso il basso (mensole sotto i pianerottoli): sopra da u0 a u1, sotto da v0 a v1
        const corbel = (u0, u1, v0, v1, hTopB, drop, d0, d1) => {
          const s = u0 < u1 ? 1 : -1, [a0, a1, b0, b1] = s > 0 ? [u0, u1, v0, v1] : [u1, u0, v1, v0], hb2 = hTopB - drop;
          hexa([[b0, hb2, d0, hTopB], [b1, hb2, d0, hTopB], [a1, hTopB, d0, hTopB], [a0, hTopB, d0, hTopB], [b0, hb2, d1, hTopB], [b1, hb2, d1, hTopB], [a1, hTopB, d1, hTopB], [a0, hTopB, d1, hTopB]]);
        };
        // pianerottolo al piano h, da u0 a u1 e da d0 a d1, con i parapetti pieni sui lati scelti (f fuori, b dietro)
        const landing = (u0, u1, d0, d1, h, edges = 'f') => {
          box(u0, u1, h - TH, h, d0, d1, h);
          if (edges.includes('f')) box(u0, u1, h - TH, h + RAIL, d1 - PWt, d1, h);
          if (edges.includes('b')) box(u0, u1, h - TH, h + RAIL, d0, d0 + PWt, h);
        };
        // rampa da A = [u, h, d] (in basso, sul pavimento) a B (in alto), larga w: soletta sotto il filo dei gradini,
        // gradini tra i due parapetti pieni (o, con green, cosciali bassi e corrimano verdi)
        const flight = (A, B, w, green = false, solid = false) => {
          let tu = B[0] - A[0], td = B[2] - A[2];
          const len = Math.hypot(tu, td) || 1, rise = B[1] - A[1];
          tu /= len; td /= len;
          const nu = -td * w / 2, nd = tu * w / 2;
          const at = (f, s, dh) => [A[0] + (B[0] - A[0]) * f + nu * s, A[1] + rise * f + dh, A[2] + (B[2] - A[2]) * f + nd * s, A[1] + rise * f];
          hexa([at(0, -1, -0.2 - TH), at(1, -1, -0.2 - TH), at(1, 1, -0.2 - TH), at(0, 1, -0.2 - TH), at(0, -1, -0.2), at(1, -1, -0.2), at(1, 1, -0.2), at(0, 1, -0.2)]);
          // braccio pieno (come al Maradona, le rampe di mezzo da fuori sono un unico blocco di cemento): un solo prisma dal
          // sotto al filo del parapetto, un poco più lungo per entrare nei pianerottoli
          if (solid) {
            // braccio a vasca (come al Maradona): soletta sotto e parapetti pieni ai lati alti quanto le scatole, dentro i
            // gradini (da sopra e di sbieco si vedono le scale); dal fronte ha la stessa sezione dei pianerottoli
            const b = -TH - 0.7, si = 1 - 2 * PWt / w;
            hexa([at(0, -1, b), at(1, -1, b), at(1, 1, b), at(0, 1, b), at(0, -1, -0.2), at(1, -1, -0.2), at(1, 1, -0.2), at(0, 1, -0.2)]);
            for (const k of [-1, 1]) hexa([at(0, k * si, b), at(1, k * si, b), at(1, k * si, RAIL), at(0, k * si, RAIL), at(0, k, b), at(1, k, b), at(1, k, RAIL), at(0, k, RAIL)]);
            const N = Math.max(2, Math.round(rise / 0.18));
            for (let j = 0; j < N; j++) {
              const f0 = j / N, f1 = (j + 1) / N, r = rise / N;
              hexa([at(f0, -si, -0.2), at(f1, -si, -0.2), at(f1, si, -0.2), at(f0, si, -0.2), at(f0, -si, r), at(f1, -si, 0), at(f1, si, 0), at(f0, si, r)], prismPos);
            }
            return;
          }
          const sIn = 1 - 2 * PWt / w, top = green ? 0.25 : RAIL;
          for (const s of [-1, 1]) {
            const si = s * sIn;
            hexa([at(0, si, -0.2 - TH), at(1, si, -0.2 - TH), at(1, si, top), at(0, si, top), at(0, s, -0.2 - TH), at(1, s, -0.2 - TH), at(1, s, top), at(0, s, top)]);
            if (green) {
              const sr = s * (1 - PWt / w), n2 = Math.max(2, Math.round(len / 1.6));
              const [x0, y0, z0] = Wl(at(0, sr, 1.0)), [x1, y1, z1] = Wl(at(1, sr, 1.0));
              beam(greenRails, x0, y0, z0, x1, y1, z1, 0.09);
              for (let j = 0; j <= n2; j++) { const [px, py, pz] = Wl(at(j / n2, sr, 0.25)), [qx, qy, qz] = Wl(at(j / n2, sr, 1.0)); beam(greenRails, px, py, pz, qx, qy, qz, 0.06); }
            }
          }
          const N = Math.max(2, Math.round(rise / 0.18));
          for (let j = 0; j < N; j++) {
            const f0 = j / N, f1 = (j + 1) / N, r = rise / N;
            hexa([at(f0, -sIn, -0.2), at(f1, -sIn, -0.2), at(f1, sIn, -0.2), at(f0, sIn, -0.2), at(f0, -sIn, r), at(f1, -sIn, 0), at(f1, sIn, 0), at(f0, sIn, r)], prismPos);
          }
        };
        // come al Maradona la torre è fatta di pezzi con la stessa sezione: scatole (pianerottoli, col parapetto pieno
        // davanti) e bracci a vasca (rampe con i gradini tra i parapetti pieni), con le teste verticali che entrano nelle
        // scatole. Il giro: da terra la scalinata centrale sale verso dentro fino al pianerottolo basso; da lì le rampe basse
        // salgono verso i lati fino ai piedi delle gambe; le gambe salgono verso fuori fino ai pianerottoli laterali (con le
        // insegne); i bracci di mezzo salgono verso il centro fino al piede della colonna; la colonna (rampa centrale) sale
        // verso fuori fino al pianerottolo centrale in alto; i bracci a V salgono ai pianerottoli in cima contro le costole
        const blk = (u0, u1, fl, d0, d1) => {
          box(u0 * U, u1 * U, fl - TH - 0.7, fl, d0, d1, fl);
          box(u0 * U, u1 * U, fl - TH - 0.7, fl + RAIL, d1 - PWt, d1, fl);
        };
        const arm = (A, B, w) => flight(A, B, w, false, true);
        arm([0, 0, DZ + 1.6], [0, hLow, 1.6], 0.32 * U);
        blk(-0.2, 0.2, hLow, -0.4, 2.2);
        {
          const [dx, , dz] = Wl([0, hLow + 1.2, -0.35, hLow]), [gx, gz] = tangentAt(run, cum, um, back(hLow));
          boxAt(windows, dx, hLow + 1.2, dz, [gx * 0.3 * U, 0, gz * 0.3 * U], [0, 2.4, 0], [-gz * 0.3, 0, gx * 0.3]);
        }
        for (const s of [-1, 1]) {
          arm([s * 0.18 * U, hLow, 1.2], [s * 0.5 * U, hB, 1.2], 2.0);
          blk(s * 0.5, s * 0.8, hB, 0.2, 2.4);
          // (gamba, pianerottolo e bracci allineati come in una scala da studio: ogni braccio dritto in pianta, con le teste
          // sulle facce delle scatole; gamba larga quanto il suo piede e a filo col lato interno del pianerottolo)
          arm([s * 0.65 * U, hB, 1.3], [s * 0.65 * U, hS, DZ - 0.2], 0.3 * U);
          blk(s * 0.5, s * 0.95, hS, 0.3, DZ + 0.8);
          arm([s * 0.5 * U, hS, 1.4], [s * 0.19 * U, hN, 1.4], 2.2);
          arm([s * 0.22 * U, hT, DZ - 0.4], [s * 0.58 * U, hTop, DZ - 0.4], 2.2);
          blk(s * 0.56, s * 1.0, hTop, -0.3, DZ + 0.7);
        }
        blk(-0.19, 0.19, hN, -0.4, 2.6);
        arm([0, hN, 1.4], [0, hT, DZ - 0.2], 0.38 * U);
        blk(-0.25, 0.25, hT, DZ - 2.0, DZ + 0.7);
        // passerella dai pianerottoli in cima fin dentro, sotto gli spalti
        if (two) piece(run, cum, um, [[-U, Gt - 0.5], [U, Gt - 0.5], [U, Gt], [-U, Gt]], S(Gt) - 0.6, back(Gt) + 0.3, null, towerPos);
      }
      // muretto con la ringhiera ai piedi della facciata
      const dr = dOut + 1.6;
      extrude(THREE, run, rect(dr, dr + 0.3, 0, 0.9, 0), pos, idx);
      for (const u of stations(run, cum, 2.2, dr + 0.15)) { const [x, z] = pointAt(run, cum, u, dr + 0.15); boxAt(rails, x, 1.45, z, [0.07, 0, 0], [0, 1.1, 0], [0, 0, 0.07]); }
      for (const h of [1.95, 1.45]) extrude(THREE, run, rect(dr + 0.12, dr + 0.18, h - 0.03, h + 0.03, 3), rails2, idx2);
      // sotto l'anello di sopra: travi inclinate (le nervature) ogni 8 m
      for (const t of rt) {
        if (t.i === 0) continue;
        for (const u of stations(run, cum, PILASTER_EVERY, o)) {
          const [x0, z0] = pointAt(run, cum, u, t.D), [x1, z1] = pointAt(run, cum, u, t.back + WALL);
          beam(pilasters, x0, t.under(t.D) - 0.6, z0, x1, t.under(t.back + WALL) - 0.6, z1, 0.8);
        }
      }
      // recinzione gialla con i montanti, aperta ai cancelli (al centro di ogni lato)
      const df = stairFence(shape, run), gate = (p) => (onLongSide(p) ? Math.abs(p.x) < GATE_HALF : Math.abs(p.z) < GATE_HALF);
      for (const sub of subRuns(run, p => !gate(p))) {
        extrude(THREE, sub, rect(df, df + 0.06, 0.12, 2.4, 0), fence, fIdx);
        const sc = runLengths(sub);
        for (const u of stations(sub, sc, 2.5, df)) { const [x, z] = pointAt(sub, sc, u, df); boxAt(frames, x, 1.3, z, [0.12, 0, 0], [0, 2.6, 0], [0, 0, 0.12]); }
      }
    }
    // cancelli: due pali, la trave in alto con le insegne del settore (sopra e sotto), i tornelli ai lati
    const signs = [];
    for (const side of [0, 1, 2, 3]) {
      const sz = side === 0 ? 1 : side === 2 ? -1 : 0;
      const run = shape.runs.find(r => r.pts.some(p => sideOfPoint(p) === side && (sz ? Math.abs(p.x) < 2 : Math.abs(p.z) < 2)));
      if (!run) continue;
      const p = run.pts.reduce((m, q) => (sideOfPoint(q) === side && (sz ? Math.abs(q.x) < Math.abs(m.x) : Math.abs(q.z) < Math.abs(m.z)) ? q : m), run.pts.find(q => sideOfPoint(q) === side));
      const df = stairFence(shape, run), cx = p.x + p.mx * df, cz = p.z + p.mz * df, rx = -p.mz, rz = p.mx;
      if (nearEntrance(shape, st, p.x, p.z, 2)) continue;
      for (const k of [-1, 1]) {
        boxAt(frames, cx + rx * k * GATE_HALF, 2.1, cz + rz * k * GATE_HALF, [0.3, 0, 0], [0, 4.2, 0], [0, 0, 0.3]);
        // tornelli: casotti scuri ai lati del cancello, dentro la recinzione
        const bx = cx + rx * k * (GATE_HALF - 2.2) - p.mx * 2, bz = cz + rz * k * (GATE_HALF - 2.2) - p.mz * 2;
        boxAt(windows, bx, 1.3, bz, [rx * 2.6, 0, rz * 2.6], [0, 2.6, 0], [p.mx * 2, 0, p.mz * 2]);
      }
      boxAt(frames, cx, 4.35, cz, [rx * (2 * GATE_HALF + 0.3), 0, rz * (2 * GATE_HALF + 0.3)], [0, 0.35, 0], [p.mx * 0.3, 0, p.mz * 0.3]);
      const name = ['TRIBUNA', 'CURVA B', 'DISTINTI', 'CURVA A'][side];
      [['SUPERIORE', -1], ['INFERIORE', 1]].forEach(([lv, k]) => signs.push({ text: `${name} ${lv}`, x: cx + rx * k * GATE_HALF * 0.5 + p.mx * 0.2, z: cz + rz * k * GATE_HALF * 0.5 + p.mz * 0.2, rx, rz, nx: p.mx, nz: p.mz }));
    }
    if (signs.length) {
      const W = 512, Hc = 72, canvas = document.createElement('canvas');
      canvas.width = W; canvas.height = Hc * signs.length;
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      const paint = (s) => {
        const ctx = canvas.getContext('2d');
        signs.forEach((sg, i) => {
          ctx.fillStyle = s.colors.accent; ctx.fillRect(0, i * Hc, W, Hc);
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.strokeRect(6, i * Hc + 6, W - 12, Hc - 12);
          ctx.fillStyle = '#ffffff'; ctx.font = '900 34px "Arial Black", Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(sg.text, W / 2, i * Hc + Hc / 2 + 1, W - 40);
        });
        tex.needsUpdate = true;
      };
      repaint.push(paint);
      const sp = [], su = [], si = [], sw0 = 7.4;
      signs.forEach((sg, i) => {
        const b = sp.length / 3, y0 = sg.y ?? 4.6, sw = sg.w ?? sw0, sh = sw * Hc / W * 1.25 * (sg.hk || 1), v0 = 1 - (i + 1) / signs.length, v1 = 1 - i / signs.length;
        // da fuori la destra del cartello è verso −r
        for (const [a, h, u, v] of [[-1, 0, 0, v0], [1, 0, 1, v0], [1, sh, 1, v1], [-1, sh, 0, v1]]) {
          sp.push(sg.x - sg.rx * a * sw / 2, y0 + h, sg.z - sg.rz * a * sw / 2); su.push(u, v);
        }
        si.push(b, b + 1, b + 2, b, b + 2, b + 3);
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(su, 2));
      g.setIndex(si);
      g.computeVertexNormals();
      const signMat = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.15, roughness: 0.5, side: THREE.DoubleSide });
      nightGlow.push([signMat, 0.15, 0.8]);
      group.add(new THREE.Mesh(g, signMat));
      own.push(tex, g, signMat);
    }
    for (const [P2, I2, mats2] of [[pos, idx, [lightMat, lightMat, dark, beamMat]], [rails2, idx2, [steel, steel, steel, steel]], [fence, fIdx, [fenceMat, fenceMat, fenceMat]]]) {
      if (!P2.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3));
      let start = 0;
      I2.forEach((list, m) => { g.addGroup(start, list.length, m); start += list.length; });
      g.setIndex(I2.flat());
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, mats2);
      m.castShadow = m.receiveShadow = true;
      group.add(m);
      own.push(g);
    }
    inst(stairMat, steps);
    inst(stairMat, slabs);
    if (greenRails.length) {
      const gm = new THREE.MeshStandardMaterial({ color: 0x5f9e8f, roughness: 0.5, metalness: 0.3 });
      own.push(gm);
      inst(gm, greenRails);
    }
    for (const [buf, mat] of [[prismPos, stairMat], [towerPos, paintMat], [ribPos, beamMat]]) {
      if (!buf.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(buf, 3));
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat);
      m.castShadow = m.receiveShadow = true;
      group.add(m);
      own.push(g);
    }
    inst(beamMat, struts);
    inst(dark, joints);
    inst(steel, rails);
  }

  if (isStands(st.roof)) {
    const anf = st.roof === 'anfield'; // Anfield: tetti chiari con la trave reticolare lungo il davanti, niente tiranti
    // stile inglese (Stamford Bridge): ogni tribuna ha il suo tetto alla sua altezza, anche sugli angoli. Sopra lamiera
    // scura con la struttura a vista (travi reticolari a sbalzo, più alte dietro, e correnti lungo la tribuna), davanti
    // la fascia chiara con la riga colorata e le luci, sotto pannelli chiari; agli angoli i piloni con i tiranti
    const pos = [], idx = [[], [], []], under = [], underUv = [], underIdx = [], covered = [], top = { pos: [], uv: [], idx: [] };
    const anfSides = [], clearPos = [], clearIdx = [[], [], []], roofRibs = [], endPos = [], endIdx = [], endWins = []; // Anfield: tratti dritti (travi lungo il davanti), lastre chiare e travi scure sotto
    // Anfield: la tribuna più alta (Main Stand) ha il tetto liscio, senza le travi a sbalzo sopra
    const hRoofMax = anf ? Math.max(...roofRuns.map(r => { const R2 = standsRoofOf(shape, st, r); return R2.h(R2.dIn); })) : Infinity;
    const rect = (d0, d1, h0, h1, m) => [[d0, h0], [d1, h0], [d1, h1], [d0, h1]].map(([d, h]) => ({ d, h, m }));
    // tratti dritti dei lati (fuori dagli angoli): lì stanno le travi sopra il tetto
    const gapA = shape.a - Math.max(shape.r, 4), gapB = shape.b - Math.max(shape.r, 4);
    const straight = (p) => (Math.abs(p.mz) > 0.995 && Math.abs(p.x) < gapA) || (Math.abs(p.mx) > 0.995 && Math.abs(p.z) < gapB);
    // logo dipinto sul tetto: lì niente travi sopra (si vede intero dall'alto)
    const logos = logoSpots(shape, st).filter(l => l.place === 'roof');
    const onLogo = (x, z) => logos.some(l => Math.sign(z) === l.side && Math.abs(z) > shape.b - 1 && Math.abs(x) < l.s / 2 + 1.5);
    for (const run0 of roofRuns) {
      const Rs = standsRoofOf(shape, st, run0), hI = Rs.h(Rs.dIn);
      // Anfield, Main Stand: il tetto è un rettangolo dritto lungo tutta la tribuna, fino a filo delle sue pareti di
      // testa (anche sopra gli angoli), invece di girare l'angolo come gli altri
      let run = run0;
      if (Rs.main) {
        // (a filo della galleria vetrata inclinata, che sulla testata resta coperta dalla parete grigia)
        const sz = Math.sign(run0.pts.find(q => onLongSide(q)).z) || 1, xE = shape.a + runOuter(run0) + ANF_END, n2 = Math.ceil(2 * xE / 2.5);
        const asc = run0.pts[0].x < run0.pts[run0.pts.length - 1].x;
        const pts = Array.from({ length: n2 + 1 }, (_, i) => { const x = (asc ? -1 : 1) * (-xE + 2 * xE * i / n2); return { x, z: sz * shape.b, mx: 0, mz: sz }; });
        run = { pts, closed: false, tiers: run0.tiers };
      }
      const d0 = Rs.dIn + 0.6, span = Rs.dOut - 0.5 - d0, yb = (d) => Rs.h(d) + 0.1;
      const yt = (d) => yb(d) + 1 + 4.5 * (d - d0) / span; // sopra le travi: 1 m sulla punta, 5,5 m sull'appoggio dietro
      // lastra (bordi chiari), sopra la lamiera con la texture, e fascia davanti
      { const ds = anf ? Rs.dIn + Math.min(11, (Rs.dOut - 0.5 - Rs.dIn - 0.6) * 0.34) : Rs.dIn;
        extrude(THREE, run, [[ds, Rs.h(ds) - 0.25, 1], [Rs.dOut, Rs.h(Rs.dOut) - 0.25, 1], [Rs.dOut, Rs.h(Rs.dOut), 1], [ds, Rs.h(ds), 1]]
          .map(([d, h, m]) => ({ d, h, m })), pos, idx); }
      // Anfield: davanti una larga fascia di lastre traslucide (dal campo si vede il cielo tra le travi), dietro il tetto bianco
      const dGl = anf ? Rs.dIn + Math.min(11, span * 0.34) : Rs.dIn;
      stripUV(run, [{ d: dGl, h: Rs.h(dGl) + 0.02 }, { d: Rs.dOut, h: Rs.h(Rs.dOut) + 0.02 }], top, ROOF_TILE, ROOF_TILE);
      // fascia davanti (Anfield: sottile, così da sotto si vedono le lastre e le travi)
      const FAS = anf ? 0.9 : STANDS_FASCIA;
      extrude(THREE, run, rect(Rs.dIn - 0.05, Rs.dIn + 0.35, hI - FAS, hI + 0.15, 1), pos, idx);
      if (!anf) extrude(THREE, run, rect(Rs.dIn - 0.1, Rs.dIn + 0.35, hI - STANDS_FASCIA - 0.5, hI - STANDS_FASCIA, 0), glowPos, glowIdx);
      extrude(THREE, run, rect(Rs.dOut, Rs.dOut + 0.08, Rs.h(Rs.dOut) - 1.05, Rs.h(Rs.dOut) - 0.3, 0), glowPos, glowIdx);
      if (anf) {
        // lastre traslucide, sotto le travi scure verso il campo ogni 4,5 m (dal campo si vedono le strisce di luce) e
        // i traversi lungo la tribuna
        const dc = Rs.dIn + 0.4, rc = runLengths(run);
        extrude(THREE, run, [[dc, Rs.h(dc) + 0.04], [dGl, Rs.h(dGl) + 0.04], [dGl, Rs.h(dGl) + 0.1], [dc, Rs.h(dc) + 0.1]].map(([d, h]) => ({ d, h, m: 0 })), clearPos, clearIdx);
        for (let dd = dc + 3.5; dd < dGl - 1; dd += 3.5) extrude(THREE, run, rect(dd - 0.1, dd + 0.1, Rs.h(dd) - 0.15, Rs.h(dd) + 0.02, 2), pos, idx);
        for (const u of stations(run, rc, 4.5, dc)) {
          const [x0, z0] = pointAt(run, rc, u, Rs.dIn + 0.3), [x1, z1] = pointAt(run, rc, u, dGl + 0.6);
          beam(roofRibs, x0, Rs.h(Rs.dIn + 0.3) - 0.55, z0, x1, Rs.h(dGl + 0.6) - 0.55, z1, 0.8);
        }
        // Main Stand: sotto la sporgenza oltre il muro il soffitto chiaro (dalla galleria al bordo) e la grossa fascia
        if (Rs.main) {
          const oW = runOuter(run) + 0.3;
          // bordo esterno: la grossa fascia bianca che segue il tetto (sotto, il soffitto chiaro fino alla galleria)
          extrude(THREE, run, rect(Rs.dOut - 0.05, Rs.dOut + 0.3, Rs.h(Rs.dOut) - 3.4, Rs.h(Rs.dOut) + 0.25, 1), pos, idx);
          extrude(THREE, run, [[oW + 3.4, Rs.h(oW + 3.4) - 0.55], [Rs.dOut, Rs.h(Rs.dOut) - 3.4], [Rs.dOut, Rs.h(Rs.dOut) - 3.2], [oW + 3.4, Rs.h(oW + 3.4) - 0.35]].map(([d, h]) => ({ d, h, m: 1 })), pos, idx);
        }
        // Main Stand: alle due estremità la testata, una parete grigia rivestita a filo della parete di testa: in alto
        // segue il tetto (più alta verso fuori), in basso arriva sul tetto della tribuna vicina o, fuori da questa, fino
        // al basamento (verso il campo) e ai mattoni della Main Stand (verso fuori); con le finestre verticali in alto
        if (Rs.main) {
          const mainRun = run0, H0 = wallTopOf(mainRun), PH0 = cladPodium(H0, st), HG0 = Math.max(PH0 + 8, H0 - 9), sz = run.pts[0].mz;
          for (const pe of [run.pts[0], run.pts[run.pts.length - 1]]) {
            const ex = Math.sign(pe.x), nb = roofRuns.find(r => r !== run0 && r.pts.some(q => !onLongSide(q) && Math.sign(q.x) === ex));
            const Rn = nb ? standsRoofOf(shape, st, nb) : null, dn = Math.abs(pe.x) - shape.a, oN = nb ? runOuter(nb) : 0;
            const N2 = 12, top2 = [], bot2 = [];
            for (let i = 0; i <= N2; i++) {
              const d = Rs.dIn + (Rs.dOut - Rs.dIn) * i / N2, hT = Rs.h(d) + 0.2;
              const over = d < 0 && Rn && dn <= oN ? Rn.h(Math.min(Math.max(dn, Rn.dIn), Rn.dOut)) - 0.3 : d < 0 ? PH0 : HG0;
              const x = pe.x + ex * 0.15, z = sz * (shape.b + d);
              top2.push([x, hT, z]); bot2.push([x, Math.min(over, hT - 0.5), z]);
            }
            for (let i = 0; i < N2; i++) {
              const k = endPos.length / 3;
              endPos.push(...bot2[i], ...bot2[i + 1], ...top2[i + 1], ...top2[i]);
              endIdx.push(k, k + 1, k + 2, k, k + 2, k + 3);
            }
            for (let j = 0; j < 7; j++) {
              const d = Rs.dIn + 4 + j * 1.9, hT = Rs.h(d) - 1.4, hB = hT - 7.5;
              if (d > runOuter(mainRun) - 4) break;
              boxAt(endWins, pe.x + ex * 0.3, (hT + hB) / 2, sz * (shape.b + d), [0.15, 0, 0], [0, hT - hB, 0], [0, 0, 0.8]);
            }
          }
        }
      }
      // correnti lungo il tetto: in cima alle travi sulla punta, a metà e sull'appoggio, più quelli in basso
      for (const f of [0, 0.5, 1]) {
        const d = d0 + span * f;
        // (Anfield: le travi a sbalzo sono solo sulle curve, i correnti in alto si fermano lì)
        for (const part of anf ? subRuns(run, p => !onLongSide(p) && straight(p)) : f === 0.5 ? subRuns(run, p => !onLogo(p.x, p.z) || !onLongSide(p)) : [run]) extrude(THREE, part, rect(d - 0.18, d + 0.18, yt(d) - 0.36, yt(d), 1), pos, idx);
        if (f > 0) extrude(THREE, run, rect(d - 0.15, d + 0.15, yb(d), yb(d) + 0.3, 1), pos, idx);
      }
      const cum = runLengths(run), total = cum[cum.length - 1];
      // pannelli chiari sotto il tetto (con coordinate per la griglia)
      const P = run.pts, n = P.length, b0 = under.length / 3, dU = anf ? dGl : Rs.dIn + 0.35;
      for (let k = 0; k < n; k++) {
        for (const d of [dU, Rs.dOut]) { under.push(P[k].x + P[k].mx * d, Rs.h(d) - 0.3, P[k].z + P[k].mz * d); underUv.push(cum[k] / 6, (d - dU) / 6); }
        if (k) { const a = b0 + (k - 1) * 2, c = a + 2; underIdx.push(a, c, a + 1, a + 1, c, c + 1); }
      }
      if (run.closed) { const a = b0 + (n - 1) * 2; underIdx.push(a, b0, a + 1, a + 1, b0, b0 + 1); }
      // travi a sbalzo sopra il tetto, dal muro alla punta: sui lati ogni 9 m, sugli angoli una sola lungo la diagonale
      const across = (side, sc, u) => {
        const [xa, za] = pointAt(side, sc, u, d0), [xb, zb] = pointAt(side, sc, u, d0 + span);
        truss(girderBeams, xa, za, xb, zb, (f) => yb(d0 + span * f), (f) => yt(d0 + span * f), Math.max(2, Math.round(span / 3.4)), 0.36, 0.22);
      };
      for (const side of subRuns(run, straight)) {
        const sc = runLengths(side), len = sc[sc.length - 1];
        // Anfield: la reticolare a sbalzo sopra il tetto solo sulle curve (Kop e Anfield Road), sulle tribune il tetto è liscio
        const sd = sideOfPoint(side.pts[Math.floor(side.pts.length / 2)]);
        if (!(anf && (hI > hRoofMax - 0.5 || sd % 2 === 0))) for (const u of stations(side, sc, anf ? 6 : 9)) { const [x, z] = pointAt(side, sc, u, 0); if (!onLogo(x, z)) across(side, sc, u); }
        covered.push({ side: sideOfPoint(side.pts[Math.floor(side.pts.length / 2)]), Rs, d0, span, yt });
        if (anf) anfSides.push({ side, sc, len, Rs, d0, span, yb, hI, sd: sideOfPoint(side.pts[Math.floor(side.pts.length / 2)]) });
        if (lights === 'roof') for (const f of [0.25, 0.75]) { const [x, z] = pointAt(side, sc, len * f, Rs.dIn); spots.push([x, hI - 3, z]); }
      }
      for (const corner of anf ? [] : subRuns(run, (p) => !straight(p))) {
        const p = corner.pts.reduce((m, q) => (Math.abs(q.mx * q.mz) > Math.abs(m.mx * m.mz) ? q : m));
        if (Math.abs(p.mx * p.mz) > 0.1) across({ pts: [p, p], closed: false }, [0, 0], 0);
      }
      if (lights === 'roof') {
        for (const u of stations(run, cum, 4)) { const [x, z] = pointAt(run, cum, Math.min(u, total - 0.01), Rs.dIn + 0.9); lampAt(lamps, x, hI - (anf ? 1.6 : STANDS_FASCIA + 0.9), z, 1.4, 0.8); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    let start = 0;
    idx.forEach((list, m) => { g.addGroup(start, list.length, m); start += list.length; });
    g.setIndex(idx.flat());
    g.computeVertexNormals();
    const roof = new THREE.Mesh(g, [girderMat, girderMat, girderMat]);
    roof.castShadow = true;
    roof.receiveShadow = true;
    // lamiera aggraffata con i lucernari (la tela si ridipinge col colore del tetto) e il rilievo delle costole
    const metalC = document.createElement('canvas'); metalC.width = metalC.height = 512;
    const metal = canvasTex(THREE, metalC), ribs = canvasTex(THREE, roofBumpCanvas(), false);
    const topMat = new THREE.MeshStandardMaterial({ map: metal, bumpMap: ribs, bumpScale: 2, roughness: 0.45, metalness: 0.35, side: THREE.DoubleSide });
    const tg = uvGeometry(THREE, top), roofTop = new THREE.Mesh(tg, topMat);
    roofTop.receiveShadow = true;
    group.add(roof, roofTop);
    own.push(metal, ribs, topMat, tg);
    let metalKey = '';
    repaint.push((s) => {
      if (s.colors.roof === metalKey) return;
      metalKey = s.colors.roof;
      paintRoofMetal(metalC, metalKey);
      metal.needsUpdate = true;
    });
    // pannelli chiari sotto, con la griglia delle travi
    const gridC = document.createElement('canvas'); gridC.width = gridC.height = 128;
    const gx = gridC.getContext('2d');
    gx.fillStyle = '#e3e6ea'; gx.fillRect(0, 0, 128, 128);
    gx.fillStyle = 'rgba(0,0,0,.06)'; for (let i = 0; i < 128; i += 16) gx.fillRect(i, 0, 2, 128);
    gx.fillStyle = '#8a95a3'; gx.fillRect(0, 0, 128, 6); gx.fillRect(0, 0, 6, 128);
    const gridTex = new THREE.CanvasTexture(gridC);
    gridTex.wrapS = gridTex.wrapT = THREE.RepeatWrapping; gridTex.colorSpace = THREE.SRGBColorSpace; gridTex.anisotropy = 4;
    const underMat = new THREE.MeshStandardMaterial({ map: gridTex, emissive: 0xffffff, emissiveMap: gridTex, emissiveIntensity: 0.12, roughness: 0.6, side: THREE.DoubleSide });
    const ug = new THREE.BufferGeometry();
    ug.setAttribute('position', new THREE.Float32BufferAttribute(under, 3));
    ug.setAttribute('uv', new THREE.Float32BufferAttribute(underUv, 2));
    ug.setIndex(underIdx);
    ug.computeVertexNormals();
    group.add(new THREE.Mesh(ug, underMat));
    own.push(g, ug, underMat, gridTex);
    if (roofRibs.length) { const rm = new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 0.6, metalness: 0.3 }); own.push(rm); inst(rm, roofRibs); }
    if (endPos.length) {
      // testate grigie della Main Stand (rivestimento a doghe verticali)
      const eg = new THREE.BufferGeometry();
      eg.setAttribute('position', new THREE.Float32BufferAttribute(endPos, 3));
      // coordinate della texture in metri: lungo la parete (z) e in alto (y)
      const euv = [];
      for (let i = 0; i < endPos.length; i += 3) euv.push(endPos[i + 2] / 4, endPos[i + 1] / 4);
      eg.setAttribute('uv', new THREE.Float32BufferAttribute(euv, 2));
      eg.setIndex(endIdx);
      eg.computeVertexNormals();
      // lamiera argento a doghe verticali (ogni 0,5 m), con le giunte orizzontali ogni 4 m
      const dc2 = document.createElement('canvas'); dc2.width = dc2.height = 256;
      const dx2 = dc2.getContext('2d');
      dx2.fillStyle = '#c4c9ce'; dx2.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 8; i++) {
        const x = i * 32, g = dx2.createLinearGradient(x, 0, x + 32, 0);
        g.addColorStop(0, '#a9afb5'); g.addColorStop(0.18, '#d7dbdf'); g.addColorStop(0.55, '#c7ccd1'); g.addColorStop(1, '#b3b9bf');
        dx2.fillStyle = g; dx2.fillRect(x, 0, 32, 256);
      }
      dx2.fillStyle = 'rgba(70,76,84,.55)'; dx2.fillRect(0, 0, 256, 3);
      const etex = new THREE.CanvasTexture(dc2);
      etex.wrapS = etex.wrapT = THREE.RepeatWrapping; etex.colorSpace = THREE.SRGBColorSpace; etex.anisotropy = 8;
      own.push(etex);
      const em = new THREE.MeshStandardMaterial({ map: etex, roughness: 0.4, metalness: 0.45, side: THREE.DoubleSide });
      const wm = new THREE.MeshStandardMaterial({ color: 0x2b333c, roughness: 0.3, metalness: 0.4, emissive: 0xffd7a0, emissiveIntensity: 0 });
      own.push(eg, em, wm);
      nightGlow.push([wm, 0, 0.6]);
      group.add(new THREE.Mesh(eg, em));
      inst(wm, endWins);
    }
    if (clearPos.length) {
      const cg = new THREE.BufferGeometry();
      cg.setAttribute('position', new THREE.Float32BufferAttribute(clearPos, 3));
      cg.setIndex(clearIdx.flat());
      cg.computeVertexNormals();
      // lastre traslucide: di giorno lasciano passare la luce (chiare anche viste da sotto), di notte si spengono
      const cm = new THREE.MeshStandardMaterial({ color: 0xf2f6fa, emissive: 0xffffff, emissiveIntensity: 1.1, transparent: true, opacity: 0.93, roughness: 0.25, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false });
      group.add(new THREE.Mesh(cg, cm));
      own.push(cg, cm);
      nightGlow.push([cm, 1.1, 0.15]);
    }
    if (anf && anfSides.length) {
      // Anfield: lungo il davanti di ogni tribuna la grande trave reticolare a sezione triangolare sopra il tetto, dove
      // finiscono le lastre traslucide. Sulla tribuna più alta (Main Stand) è enorme, va oltre le curve e alle due
      // estremità scende a terra con due grandi gambe a traliccio inclinate (fuori dallo stadio); sulle altre è più bassa
      // e alle estremità scende sul tetto
      const hMax = Math.max(...anfSides.map(a => a.hI));
      for (const A of anfSides) {
        const main = A.hI > hMax - 0.5 && A.len > 30 && A.sd % 2 === 0;
        const d = A.d0 + A.span * (main ? 0.3 : 0.26), w = main ? 2.6 : 1.4, Ht = main ? 9 : 4;
        const [tx, tz] = tangentAt(A.side, A.sc, A.len / 2, d);
        const at = (u, dd) => {
          // oltre le estremità del tratto si prosegue dritto
          const uu = Math.min(A.len, Math.max(0, u)), [x, z] = pointAt(A.side, A.sc, uu, dd);
          return [x + tx * (u - uu), z + tz * (u - uu)];
        };
        // la Main Stand va fin sopra i muri delle curve; gli altri si fermano sul loro tetto
        const ext = main ? Math.max(4, (A.sd === 0 || A.sd === 2 ? shape.a : shape.b) + (shape.outer + 3) - (A.len / 2)) : 0;
        const u0 = -ext, u1 = A.len + ext, n = Math.max(4, Math.round((u1 - u0) / (main ? 5.5 : 4.5))), roofAt = (u, dd) => (u < 0 || u > A.len ? null : A.yb(dd) + 0.3);
        const th = main ? 0.55 : 0.34, tm = main ? 0.28 : 0.17, yb0 = A.yb(d) + 0.3, ytop = yb0 + Ht;
        // estremità degli altri: la trave scende sul tetto (sagoma a trapezio)
        const topAt = (u) => (main ? ytop : yb0 + Ht * Math.min(1, Math.min(u - u0, u1 - u) / 6));
        let prev = null;
        for (let k = 0; k <= n; k++) {
          const u = u0 + (u1 - u0) * k / n, [xt, zt] = at(u, d), [xa, za] = at(u, d - w), [xb, zb] = at(u, d + w), yt = topAt(u);
          const ya = main ? (roofAt(u, d - w) ?? yb0) : roofAt(u, d - w) ?? yb0, ybb = main ? (roofAt(u, d + w) ?? yb0) : roofAt(u, d + w) ?? yb0;
          beam(girderBeams, xa, ya, za, xt, yt, zt, tm); beam(girderBeams, xb, ybb, zb, xt, yt, zt, tm); beam(girderBeams, xa, ya, za, xb, ybb, zb, tm);
          if (prev) {
            beam(girderBeams, ...prev.t, xt, yt, zt, th); beam(girderBeams, ...prev.a, xa, ya, za, th); beam(girderBeams, ...prev.b, xb, ybb, zb, th);
            if (k % 2) { beam(girderBeams, ...prev.a, xt, yt, zt, tm); beam(girderBeams, ...prev.b, xt, yt, zt, tm); }
            else { beam(girderBeams, ...prev.t, xa, ya, za, tm); beam(girderBeams, ...prev.t, xb, ybb, zb, tm); }
          }
          prev = { t: [xt, yt, zt], a: [xa, ya, za], b: [xb, ybb, zb] };
        }
        if (!main) continue;
        // gambe a traliccio: dalla trave a ogni estremità scendono a terra inclinate verso fuori (quattro montanti che si
        // allargano verso il basso, con i traversi e le diagonali)
        for (const [u, sgn] of [[u0, -1], [u1, 1]]) {
          const [xt, zt] = at(u, d), [xf, zf] = at(u + sgn * 7, d + 3), hw0 = 1.6, hw1 = 2.6, nx = tz, nz = -tx;
          const ring = (cx, cz, y, hw) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a2, b2]) => [cx + tx * a2 * hw + nx * b2 * hw, y, cz + tz * a2 * hw + nz * b2 * hw]);
          const lv = 7, rings = Array.from({ length: lv + 1 }, (_, j) => { const f = j / lv; return ring(xf + (xt - xf) * f, zf + (zt - zf) * f, (ytop + 0.5) * f, hw1 + (hw0 - hw1) * f); });
          for (let j = 0; j < lv; j++) for (let c = 0; c < 4; c++) {
            const A0 = rings[j][c], A1 = rings[j + 1][c], B1 = rings[j + 1][(c + 1) % 4];
            beam(girderBeams, ...A0, ...A1, 0.42); beam(girderBeams, ...A1, ...B1, 0.2); beam(girderBeams, ...A0, ...B1, 0.16);
          }
        }
      }
    }
    // piloni tubolari agli angoli, fuori dagli spalti, con i tiranti verso le travi dei due tetti vicini e il puntone dietro
    const M = anf ? [] : mastsOf(shape, st);
    for (const m of M) {
      const near = covered.filter(c => c.side === m.long || c.side === m.end);
      if (!near.length) continue;
      boxAt(drums, m.x, m.top / 2, m.z, [STANDS_MAST_R, 0, 0], [0, m.top, 0], [0, 0, STANDS_MAST_R]);
      beam(beams, m.x, m.top - 1, m.z, m.x + m.sx * 7, 0, m.z + m.sz * 7, 0.3);
      for (const c of near) {
        const d = c.d0 + c.span * 0.15;
        for (const f of [0.35, 0.7]) {
          const [x, z] = c.side === m.long ? [m.sx * (shape.a - shape.r) * (1 - f), m.sz * (shape.b + d)] : [m.sx * (shape.a + d), m.sz * (shape.b - shape.r) * (1 - f)];
          beam(beams, m.x, m.top - 0.5, m.z, x, c.yt(d), z, 0.14);
        }
      }
    }
  }

  if (isClad(st.facade)) {
    const anf = st.facade === 'brick'; // Anfield: basamento di mattoni rossi, niente manifesti né torri d'angolo
    // stile inglese (Stamford Bridge): sopra la parete chiara a pannelli con i nastri di vetrate tra un anello e l'altro e il
    // cornicione colorato con la riga luminosa; sotto il basamento sporgente con la terrazza, le vetrine al piano terra, i
    // manifesti tra le pinne colorate e i tornelli; torri cilindriche agli angoli e l'ingresso principale al centro della
    // tribuna vicina
    const rect = (d0, d1, h0, h1, m) => [[d0, h0], [d1, h0], [d1, h1], [d0, h1]].map(([d, h]) => ({ d, h, m }));
    const pos = [], idx = [[], [], []], winPos = [], winIdx = [[], [], []], poster = { pos: [], uv: [], idx: [] };
    const panelFace = { pos: [], uv: [], idx: [] }, stoneFace = { pos: [], uv: [], idx: [] }, glassFace = { pos: [], uv: [], idx: [] };
    const accentBoxes = [], whiteBoxes = [], winBoxes = [], paveBoxes = [], flatLamps = [], drumBody = [], drumWin = [], drumTop = [], cladEnds = [], brickPiers = [], mullions = [];
    const deckFace = { pos: [], uv: [], idx: [] }, stairBoxes = [], cornerWins = [], cornerCaps = [], BTc = anf ? wallTexture('brick') : null;
    let cornerGeo = null; // Anfield: pavimento chiaro della terrazza rialzata e scalinate
    // ingresso principale: centro del lato lungo verso z+ (davanti al basamento)
    const E = entranceOf(shape, st), mid = E && E.run, z0 = E ? E.z0 : 0;
    const inEntrance = (x, z) => mid && z > 0 && Math.abs(x) < CLAD_ENTRANCE / 2 + 2.5 && Math.abs(z - z0) < 3;
    const Hmain = Math.max(...shape.runs.map(wallTopOf));
    for (const run of shape.runs) {
      const o = runOuter(run), H = wallTopOf(run), PH = cladPodium(H, st), CH = cladCornice(H), W = o + CLAD_PODIUM_W;
      // Anfield, Main Stand (la più alta, su un lato lungo): mattoni fin quasi in cima, con i pilastri alti e il nastro
      // vetrato sotto il cornicione; le altre tribune hanno sopra il basamento la parete bianca con le vetrate
      const mainBrick = anf && H > Hmain - 0.5 && run.pts.some(p => onLongSide(p) && Math.abs(p.x) < 3), HB = H - CH - 3.4;
      // sotto il tetto della tribuna (Anfield: il muro sale fino al tetto, niente buco tra muro e copertura)
      const Rr = anf && isStands(st.roof) ? standsRoofOf(shape, st, run) : null, roofUnder = (d) => (Rr ? Rr.h(Math.min(d, Rr.dOut)) - 0.28 : H);
      // Main Stand: in alto la galleria vetrata inclinata verso fuori fin sotto il tetto (con i montanti grigi)
      const HG = mainBrick ? Math.max(PH + 8, H - 9) : H, GO = 3.4, hG = roofUnder(o + 0.3 + GO);
      extrude(THREE, run, rect(o - 0.1, o + 0.3, 0, Math.max(H, anf ? roofUnder(o + 0.3) : H), 0), pos, idx);   // parete chiara
      if (mainBrick) {
        // la galleria solo sul fronte lungo (fino all'angolo); sulle testate c'è la parete grigia del tetto
        const sz0 = Math.sign(run.pts.find(q => onLongSide(q)).z) || 1;
        const gal = subRuns(run, (q) => Math.sign(q.z) === sz0 && (onLongSide(q) || Math.abs(q.mx * q.mz) > 0.3))[0] || run;
        extrude(THREE, gal, [[o + 0.3, HG], [o + 0.3 + GO, hG], [o + 0.42 + GO, hG], [o + 0.42, HG]].map(([d, h]) => ({ d, h, m: 0 })), winPos, winIdx);
        stripUV(gal, [{ d: o + 0.44, h: HG }, { d: o + 0.44 + GO, h: hG }], glassFace, GLASS_TILE, Math.hypot(GO, hG - HG));
        extrude(THREE, run, rect(o + 0.3, o + 0.9, HG - 0.6, HG, 0), pos, idx);                // davanzale chiaro
        const mc = runLengths(gal);
        // montanti a V (come ad Anfield): da un piede in basso salgono in diagonale ai due nodi in alto vicini
        const st2 = stations(gal, mc, 6, o + 0.5), tot = mc[mc.length - 1];
        for (const u of st2) for (const k of [-1, 1]) {
          const ut = Math.min(tot, Math.max(0, u + k * 3));
          const [x0, z0] = pointAt(gal, mc, u, o + 0.48), [x1, z1] = pointAt(gal, mc, ut, o + 0.48 + GO);
          beam(mullions, x0, HG, z0, x1, hG, z1, 0.22);
        }
        extrude(THREE, gal, rect(o + 0.3 + GO - 0.2, o + 0.45 + GO, hG - 0.5, hG, 0), pos, idx);   // trave in cima alla galleria
      } else extrude(THREE, run, rect(o + 0.3, o + 0.6, H - CH, H, anf ? 0 : 1), pos, idx);     // cornicione
      if (!anf) extrude(THREE, run, rect(o + 0.6, o + 0.68, H - CH - 1, H - CH - 0.1, 0), glowPos, glowIdx);
      for (const [h0, h1] of mainBrick ? [] : cladBands(run.tiers)) {
        if (h0 <= PH + 1) continue;
        extrude(THREE, run, rect(o + 0.3, o + 0.4, h0, h1, 0), winPos, winIdx);
        stripUV(run, [{ d: o + 0.41, h: h0 }, { d: o + 0.41, h: h1 }], glassFace, GLASS_TILE, h1 - h0);
      }
      extrude(THREE, run, rect(o + 0.3, W, 0, PH, 2), pos, idx);                               // basamento
      extrude(THREE, run, rect(W - 0.3, W + 0.05, PH, PH + 1.1, anf ? 1 : 0), pos, idx);        // parapetto della terrazza
      extrude(THREE, run, rect(W, W + 0.15, 3.6, 4.2, 1), pos, idx);                           // fascia tra i due piani
      extrude(THREE, run, rect(W, W + 0.06, 0.5, 3.6, 0), winPos, winIdx);                     // vetrine al piano terra
      // facce con le texture: pannelli della parete, pietra del basamento (fronte, zoccolo e terrazza), vetrine
      if (mainBrick) stripUV(run, [{ d: o + 0.32, h: PH }, { d: o + 0.32, h: HG }], stoneFace, STONE_TILE, STONE_TILE);
      else stripUV(run, [{ d: o + 0.32, h: PH }, { d: o + 0.32, h: anf ? roofUnder(o + 0.3) : H - CH }], panelFace, CLAD_TILE[0], CLAD_TILE[1]);
      stripUV(run, [{ d: W + 0.01, h: 4.2 }, { d: W + 0.01, h: PH }], stoneFace, STONE_TILE, STONE_TILE);
      stripUV(run, [{ d: W + 0.01, h: 0 }, { d: W + 0.01, h: 0.5 }], stoneFace, STONE_TILE, STONE_TILE);
      stripUV(run, [{ d: o + 0.3, h: PH + 0.01 }, { d: W - 0.3, h: PH + 0.01 }], anf ? deckFace : stoneFace, STONE_TILE, STONE_TILE);
      stripUV(run, [{ d: W + 0.07, h: 0.5 }, { d: W + 0.07, h: 3.6 }], glassFace, GLASS_TILE, 3.1);
      // moduli del basamento: pinna colorata ogni CLAD_MODULE metri, manifesto al centro e tornelli un modulo sì e uno no
      // (solo dove il basamento è dritto: non sugli spigoli degli angoli)
      const front = offsetRun(run, W), cum = runLengths(front), total = cum[cum.length - 1];
      const flat = (u, half) => {
        if (!run.closed && (u < half || u > total - half)) return false;
        const [ax, az] = tangentAt(front, cum, u - half, 0), [bx, bz] = tangentAt(front, cum, u + half, 0);
        return ax * bx + az * bz > 0.985;
      };
      const n = Math.max(1, Math.round(total / CLAD_MODULE)), step = total / n;
      for (let k = 0; k <= (run.closed ? n - 1 : n); k++) {
        const u = k * step, [x, z] = pointAt(front, cum, u, 0), [tx, tz] = tangentAt(front, cum, u, 0), nx = tz, nz = -tx;
        if (!flat(u, 1) || inEntrance(x, z)) continue;
        if (anf) {
          // Anfield: pilastri di mattoni sporgenti sul basamento; sulla Main Stand salgono fin sotto il nastro vetrato,
          // a coppie con la fessura scura in mezzo
          boxAt(brickPiers, x + nx * 0.35, (PH + 0.6) / 2, z + nz * 0.35, [tx * 1.4, 0, tz * 1.4], [0, PH + 0.6, 0], [-tz * 0.7, 0, tx * 0.7]);
          if (mainBrick) {
            // pilastri alti a coppie (sporgono di 1,2 m) con in mezzo la fessura vetrata, rossa in alto; tra un modulo e
            // l'altro, a metà, i pannelli di vetro rosso nella parte alta del muro
            const back = CLAD_PODIUM_W - 0.9, h0 = PH + 1.1, hm = h0 + (HG - h0) * 0.45;
            for (const k2 of [-1, 1]) boxAt(brickPiers, x - nx * back + tx * k2 * 0.9, (h0 + HG) / 2, z - nz * back + tz * k2 * 0.9, [tx * 1.1, 0, tz * 1.1], [0, HG - h0, 0], [-tz * 1.2, 0, tx * 1.2]);
            boxAt(winBoxes, x - nx * (back + 0.4), (h0 + hm) / 2, z - nz * (back + 0.4), [tx * 0.7, 0, tz * 0.7], [0, hm - h0, 0], [-tz * 0.3, 0, tx * 0.3]);
            boxAt(accentBoxes, x - nx * (back + 0.4), (hm + HG) / 2, z - nz * (back + 0.4), [tx * 0.7, 0, tz * 0.7], [0, HG - hm, 0], [-tz * 0.3, 0, tx * 0.3]);
            const [mx2, mz2] = pointAt(front, cum, u + step / 2, 0), [ttx, ttz] = tangentAt(front, cum, u + step / 2, 0), nnx = ttz, nnz = -ttx;
            if (flat(u + step / 2, 3)) boxAt(accentBoxes, mx2 - nnx * (CLAD_PODIUM_W - 0.32), (hm + HG - 0.6) / 2, mz2 - nnz * (CLAD_PODIUM_W - 0.32), [ttx * (step - 4.6), 0, ttz * (step - 4.6)], [0, HG - 0.6 - hm, 0], [-ttz * 0.08, 0, ttx * 0.08]);
          }
          continue;
        }
        boxAt(accentBoxes, x + nx * 0.45, (PH + 0.6) / 2, z + nz * 0.45, [tx * 0.7, 0, tz * 0.7], [0, PH + 0.6, 0], [-tz * 0.9, 0, tx * 0.9]);
        // ogni due pinne una lesena colorata sale sulla parete chiara fino al cornicione
        const back = CLAD_PODIUM_W - 0.55, h0 = PH + 1.1, h1 = H - CH;
        if (k % 2 === 0 && h1 - h0 > 3) boxAt(accentBoxes, x - nx * back, (h0 + h1) / 2, z - nz * back, [tx * 0.9, 0, tz * 0.9], [0, h1 - h0, 0], [-tz * 0.5, 0, tx * 0.5]);
      }
      for (let k = 0; k < n; k++) {
        const u = (k + 0.5) * step, [x, z] = pointAt(front, cum, u, 0), [tx, tz] = tangentAt(front, cum, u, 0);
        if (!flat(u, 3.5) || inEntrance(x, z)) continue;
        const nx = tz, nz = -tx; // verso fuori (da fuori la destra è verso -t)
        if (PH > 6.5 && !anf) {
          const w = Math.min(step - 2.6, 7.5) / 2, h0 = 4.6, h1 = PH - 0.5, v = k % 3, b = poster.pos.length / 3, d = 0.05;
          for (const [s, h] of [[-w, h0], [w, h0], [w, h1], [-w, h1]]) poster.pos.push(x + tx * s + nx * d, h, z + tz * s + nz * d);
          poster.uv.push((v + 1) / 3, 0, v / 3, 0, v / 3, 1, (v + 1) / 3, 1);
          poster.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
        }
        if (k % 2) {
          boxAt(accentBoxes, x + nx * 0.2, 1.55, z + nz * 0.2, [tx * 4.4, 0, tz * 4.4], [0, 3.1, 0], [-nx * 0.4, 0, -nz * 0.4]);
          boxAt(flatLamps, x + nx * 0.25, 3.35, z + nz * 0.25, [tx * 3.2, 0, tz * 3.2], [0, 0.4, 0], [-nx * 0.3, 0, -nz * 0.3]);
        }
      }
    }
    if (anf && mid) {
      // Main Stand: dalla terrazza rialzata scendono a terra, verso le due estremità, due grandi scalinate parallele alla
      // facciata, coi muretti rossi ai lati e il pianerottolo a metà
      const PHm = E.PH, zf = z0, w = 5.5, L = PHm / 0.17 * 0.3 / 2;
      for (const sgn of [-1, 1]) {
        const xs = sgn * (shape.a - 14);
        for (let j = 0; j < 2; j++) {
          const n2 = Math.round(PHm / 2 / 0.17), x0 = xs + sgn * j * (L + 2.5);
          for (let k = 0; k < n2; k++) {
            const hTop = PHm - (j * PHm / 2) - k * PHm / 2 / n2, xm = x0 + sgn * (k + 0.5) * 0.3;
            boxAt(stairBoxes, xm, hTop / 2, zf + w / 2 + 0.3, [0.3, 0, 0], [0, hTop, 0], [0, 0, w]);
          }
          const xe = x0 + sgn * L, hA = PHm - j * PHm / 2, hB = hA - PHm / 2;
          for (const zz of [zf + 0.15, zf + w + 0.45]) beam(accentBoxes, x0, hA + 0.5, zz, xe, hB + 0.5, zz, 0.3);
          if (j === 0) boxAt(stairBoxes, xe + sgn * 1.25, hB / 2, zf + w / 2 + 0.3, [2.5, 0, 0], [0, hB, 0], [0, 0, w]);
        }
      }
    }
    if (anf) {
      // blocchi di mattoni sugli spigoli della Main Stand, con la faccia smussata a 45° e le finestre alte scure
      const bp = [], buv = [], bi = [];
      for (const K of anfCornersOf(shape, st)) {
        const P = K.poly, N = P.length;
        let acc = 0;
        for (let i = 0; i < N; i++) {
          const [ax, az] = P[i], [bx, bz] = P[(i + 1) % N], l = Math.hypot(bx - ax, bz - az), k = bp.length / 3;
          bp.push(ax, 0, az, bx, 0, bz, bx, K.HB, bz, ax, K.HB, az);
          buv.push(acc, 0, acc + l, 0, acc + l, K.HB, acc, K.HB);
          bi.push(k, k + 1, k + 2, k, k + 2, k + 3);
          acc += l;
          // finestre alte scure sulle facce di fuori (non su quella smussata, che ha lo stemma)
          const nx = (bz - az) / l, nz = -(bx - ax) / l, out = (nx * K.sx > 0.5 || nz * K.sz > 0.5) && l > 7;
          if (out) for (const f of [0.3, 0.7]) boxAt(cornerWins, ax + (bx - ax) * f + nx * 0.05 * K.sx * K.sx, (K.PH + K.HB) / 2, az + (bz - az) * f + nz * 0.05, [(bx - ax) / l * 1.4, 0, (bz - az) / l * 1.4], [0, K.HB - K.PH - 3, 0], [nx * 0.2, 0, nz * 0.2]);
        }
        const tris = THREE.ShapeUtils.triangulateShape(P.map(([x, z]) => new THREE.Vector2(x, z)), []), k0 = bp.length / 3;
        P.forEach(([x, z]) => { bp.push(x, K.HB, z); buv.push(x, z); });
        // cornicione grigio scuro in cima al blocco (lo stacco tra i mattoni e la copertura)
        for (let i = 0; i < N; i++) {
          const [ax, az] = P[i], [bx, bz] = P[(i + 1) % N], l = Math.hypot(bx - ax, bz - az);
          if (l < 0.5) continue;
          const nx = (bz - az) / l, nz = -(bx - ax) / l;
          boxAt(cornerCaps, (ax + bx) / 2 + nx * 0.15 * K.sx * K.sz, K.HB + 0.6, (az + bz) / 2 + nz * 0.15 * K.sx * K.sz, [(bx - ax) + (bx - ax) / l * 0.3, 0, (bz - az) + (bz - az) / l * 0.3], [0, 1.2, 0], [nx * 0.5, 0, nz * 0.5]);
        }
        tris.forEach(([a, b, c]) => bi.push(k0 + a, k0 + b, k0 + c));
      }
      if (bp.length) {
        const bg = new THREE.BufferGeometry();
        bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3));
        bg.setAttribute('uv', new THREE.Float32BufferAttribute(buv.map((v, i) => v / (i % 2 ? BTc.tileV : BTc.tileU)), 2));
        bg.setIndex(bi); bg.computeVertexNormals();
        bg.userData.sq = true;
        cornerGeo = bg;
      }
    }
    // dove una tribuna più alta finisce su un settore più basso il gradino non resta a spigolo vivo: un mezzo cilindro
    // chiude la parete (con il cornicione) e uno il basamento
    for (const run of anf ? [] : shape.runs) {
      if (run.closed) continue;
      const o = runOuter(run), H = wallTopOf(run), PH = cladPodium(H, st), CH = cladCornice(H);
      for (const p of [run.pts[0], run.pts[run.pts.length - 1]]) {
        const low = shape.runs.filter(r => r !== run && r.pts.includes(p) && runOuter(r) < o - 0.5);
        if (!low.length) continue;
        const o2 = Math.max(...low.map(runOuter)), cyl = (list, d0, d1, h0, h1) => {
          const d = (d0 + d1) / 2, R = (d1 - d0) / 2;
          boxAt(list, p.x + p.mx * d, (h0 + h1) / 2, p.z + p.mz * d, [R, 0, 0], [0, h1 - h0, 0], [0, 0, R]);
        };
        cyl(cladEnds, o2 - 0.1, o + 0.3, PH, H - CH);
        cyl(drumTop, o2 + 0.2, o + 0.6, H - CH, H);
        cyl(drumBody, o2 + CLAD_PODIUM_W - 0.1, o + CLAD_PODIUM_W + 0.05, 0, PH);
      }
    }
    // torri cilindriche agli angoli (scale e ingressi): sabbia, due nastri di vetrate e l'anello colorato in cima
    for (const [sx, sz] of anf ? [] : [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
      const p = diagonalPoint(shape, sx, sz), runs = shape.runs.filter(r => r.pts.includes(p));
      if (!runs.length) continue;
      const run = runs.reduce((m, r) => (runOuter(r) > runOuter(m) ? r : m)), o = runOuter(run), PH = cladPodium(wallTopOf(run), st);
      const x = p.x + p.mx * (o + 2.4), z = p.z + p.mz * (o + 2.4), R = CLAD_DRUM_R, Hd = PH + 6;
      boxAt(drumBody, x, Hd / 2, z, [R, 0, 0], [0, Hd, 0], [0, 0, R]);
      for (const [y, h] of [[PH - 2, 2.6], [PH + 3, 2]]) boxAt(drumWin, x, y, z, [R + 0.06, 0, 0], [0, h, 0], [0, 0, R + 0.06]);
      boxAt(drumTop, x, Hd + 0.4, z, [R + 0.25, 0, 0], [0, 0.8, 0], [0, 0, R + 0.25]);
    }
    if (mid) {
      // ingresso principale: atrio vetrato dentro un portale colorato con lo stemma, pensilina, gradini e due pennoni
      const hw = CLAD_ENTRANCE / 2, top = E.top, box = (list, x0, x1, y0, y1, za, zb) => boxAt(list, (x0 + x1) / 2, (y0 + y1) / 2, (za + zb) / 2, [Math.abs(x1 - x0), 0, 0], [0, y1 - y0, 0], [0, 0, zb - za]);
      box(winBoxes, -hw + 1, hw - 1, 0, top, z0 - 0.5, z0 + 2.5);
      for (let x = -hw + 1; x <= hw - 1 + 1e-6; x += (CLAD_ENTRANCE - 2) / 8) box(whiteBoxes, x - 0.15, x + 0.15, 0, top, z0 + 2.45, z0 + 2.75);
      for (const y of [4.2, E.PH]) box(whiteBoxes, -hw + 1, hw - 1, y - 0.15, y + 0.15, z0 + 2.45, z0 + 2.75);
      for (const s of [-1, 1]) box(accentBoxes, s * hw - 1.2, s * hw + 1.2, 0, top + 2.5, z0 - 0.5, z0 + 4);
      box(accentBoxes, -hw - 1.2, hw + 1.2, top, top + 2.5, z0 - 0.5, z0 + 4);
      box(whiteBoxes, -hw - 2, hw + 2, 5.2, 5.6, z0 + 2.5, z0 + 8.5);                           // pensilina
      for (let x = -hw + 2; x <= hw - 2; x += 4) for (const zz of [z0 + 4.5, z0 + 7]) box(flatLamps, x - 0.4, x + 0.4, 5.12, 5.2, zz - 0.4, zz + 0.4);
      box(paveBoxes, -hw - 4, hw + 4, 0, 0.2, z0, z0 + 12);                                     // gradini
      box(paveBoxes, -hw - 2, hw + 2, 0.2, 0.4, z0, z0 + 10);
      for (const s of [-1, 1]) {
        const fx = s * (hw + 5), fz = z0 + 10;
        beam(whiteBoxes, fx, 0, fz, fx, 13, fz, 0.25);
        box(accentBoxes, fx - s * 0.1, fx - s * 2.8, 10.6, 12.6, fz - 0.03, fz + 0.03);
      }
      // stemma sul portale: tela rotonda (iniziali del nome dello stadio) davanti a un disco colorato
      const bc = document.createElement('canvas'); bc.width = bc.height = 256;
      const btex = new THREE.CanvasTexture(bc); btex.colorSpace = THREE.SRGBColorSpace; btex.anisotropy = 4;
      const bmat = new THREE.MeshStandardMaterial({ map: btex, emissive: 0xffffff, emissiveMap: btex, alphaTest: 0.5, roughness: 0.5, side: THREE.DoubleSide });
      const r = 2.3, bg = new THREE.BufferGeometry(), y = top + 1.25, zb = z0 + 4.38;
      bg.setAttribute('position', new THREE.Float32BufferAttribute([-r, y - r, zb, r, y - r, zb, r, y + r, zb, -r, y + r, zb], 3));
      bg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2));
      bg.setIndex([0, 1, 2, 0, 2, 3]);
      bg.computeVertexNormals();
      badge = new THREE.Mesh(bg, bmat);
      group.add(badge);
      boxAt(drumTop, 0, y, z0 + 4.15, [r + 0.3, 0, 0], [0, 0, 0.4], [0, -(r + 0.3), 0]);
      own.push(btex, bmat, bg);
      nightGlow.push([bmat, 0.15, 0.9]);
      let key = '';
      repaint.push((s) => {
        const k = s.name + '|' + s.colors.accent;
        if (k === key) return;
        key = k;
        paintBadge(bc, s.colors.accent, s.name);
        btex.needsUpdate = true;
      });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    let start = 0;
    idx.forEach((list, m) => { g.addGroup(start, list.length, m); start += list.length; });
    g.setIndex(idx.flat());
    g.computeVertexNormals();
    const wall = new THREE.Mesh(g, [cladMat, accent, podiumMat]);
    wall.castShadow = wall.receiveShadow = true;
    const wg = new THREE.BufferGeometry();
    wg.setAttribute('position', new THREE.Float32BufferAttribute(winPos, 3));
    wg.setIndex(winIdx.flat());
    wg.computeVertexNormals();
    group.add(wall, new THREE.Mesh(wg, winMat));
    own.push(g, wg);
    if (poster.pos.length) {
      // manifesti: tre disegni sulla stessa tela, ridipinta quando cambiano i colori
      const pc = document.createElement('canvas'); pc.width = 1536; pc.height = 384;
      const ptex = new THREE.CanvasTexture(pc); ptex.colorSpace = THREE.SRGBColorSpace; ptex.anisotropy = 4;
      const pmat = new THREE.MeshStandardMaterial({ map: ptex, emissive: 0xffffff, emissiveMap: ptex, roughness: 0.6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.Float32BufferAttribute(poster.pos, 3));
      pg.setAttribute('uv', new THREE.Float32BufferAttribute(poster.uv, 2));
      pg.setIndex(poster.idx);
      pg.computeVertexNormals();
      group.add(new THREE.Mesh(pg, pmat));
      own.push(ptex, pmat, pg);
      nightGlow.push([pmat, 0.08, 0.6]);
      let key = '';
      repaint.push((s) => {
        const k = s.colors.accent + '|' + s.colors.podium;
        if (k === key) return;
        key = k;
        paintPosters(pc, s.colors.accent, s.colors.podium);
        ptex.needsUpdate = true;
      });
    }
    const paveMat = new THREE.MeshStandardMaterial({ color: 0xd3d5d8, roughness: 0.95 });
    own.push(paveMat);
    inst(accent, accentBoxes);
    inst(cladMat, whiteBoxes);
    inst(winMat, winBoxes);
    inst(paveMat, paveBoxes);
    inst(lamp, flatLamps);
    // texture: pannelli, pietra e vetrate (le facce strisce hanno le coordinate in metri, i cilindri le ripetono)
    const [pc, pb] = claddingCanvases(), [sc, sb] = stoneCanvases(), [gc, ge] = glassCanvases();
    // una texture per tela (caricata una volta), copie con la loro ripetizione per i cilindri
    const base = new Map(), tex = (c, color, rep) => {
      if (!base.has(c)) { const t = canvasTex(THREE, c, color); base.set(c, t); own.push(t); }
      const t = base.get(c).clone();
      t.repeat.set(...rep);
      own.push(t);
      return t;
    };
    const panelMat = (rep) => new THREE.MeshStandardMaterial({ map: tex(pc, true, rep), bumpMap: tex(pb, false, rep), bumpScale: 0.7, roughness: 0.45, metalness: 0.1, side: THREE.DoubleSide });
    const stoneMat = (rep) => new THREE.MeshStandardMaterial({ map: tex(sc, true, rep), bumpMap: tex(sb, false, rep), bumpScale: 0.8, roughness: 0.85, side: THREE.DoubleSide });
    const glassMat = (rep) => new THREE.MeshStandardMaterial({ map: tex(gc, true, rep), emissive: 0xffffff, emissiveMap: tex(ge, true, rep), roughness: 0.12, metalness: 0.5, side: THREE.DoubleSide });
    // Anfield: il basamento è di mattoni (texture del muro "Mattoni", tinta col colore del basamento)
    const BT = anf ? wallTexture('brick') : null;
    const brickMat = (rep) => new THREE.MeshStandardMaterial({ map: tex(BT.canvas, true, rep), normalMap: tex(BT.normal, false, rep), roughness: 0.9, side: THREE.DoubleSide });
    const faces = [[panelFace, panelMat([1, 1]), 'cladding'], [stoneFace, anf ? brickMat([STONE_TILE / BT.tileU, STONE_TILE / BT.tileV]) : stoneMat([1, 1]), 'podium'], [glassFace, glassMat([1, 1]), null]];
    for (const [acc, mat, key] of faces) {
      const fg = uvGeometry(THREE, acc);
      own.push(mat);
      if (key) tints.push([mat, key]); else nightGlow.push([mat, 0.02, 1]);
      if (!fg) continue;
      const m = new THREE.Mesh(fg, mat);
      m.receiveShadow = true;
      group.add(m);
      own.push(fg);
    }
    const drumStone = stoneMat([2 * Math.PI * CLAD_DRUM_R / STONE_TILE, 2.6]), drumGlass = glassMat([5, 1]), endPanels = panelMat([1, 3]);
    own.push(drumStone, drumGlass, endPanels);
    tints.push([drumStone, 'podium'], [endPanels, 'cladding']);
    nightGlow.push([drumGlass, 0.02, 1]);
    inst(drumStone, drumBody, cylinder);
    inst(drumGlass, drumWin, cylinder);
    inst(accent, drumTop, cylinder);
    inst(endPanels, cladEnds, cylinder);
    if (brickPiers.length) { const pm = brickMat([0.4, 3]); own.push(pm); tints.push([pm, 'podium']); inst(pm, brickPiers); }
    if (mullions.length) inst(steel, mullions);
    if (cornerGeo) {
      const cm2 = brickMat([1, 1]); own.push(cm2, cornerGeo); tints.push([cm2, 'podium']);
      const cmesh = new THREE.Mesh(cornerGeo, cm2); cmesh.castShadow = cmesh.receiveShadow = true; group.add(cmesh);
    }
    if (cornerCaps.length) { const cc = new THREE.MeshStandardMaterial({ color: 0x4a4f56, roughness: 0.6, metalness: 0.3 }); own.push(cc); const im = inst(cc, cornerCaps); if (im) im.userData.noSq = true; }
    if (cornerWins.length) { const im = inst(winMat, cornerWins); if (im) im.userData.noSq = true; }
    if (stairBoxes.length) { const sm2 = new THREE.MeshStandardMaterial({ color: 0xb4554a, roughness: 0.85 }); own.push(sm2); inst(sm2, stairBoxes); }
    if (deckFace.pos.length) {
      const dm = stoneMat([1, 1]), fg = uvGeometry(THREE, deckFace);
      dm.color.set(0xe2d6c2);
      own.push(dm);
      if (fg) { const m = new THREE.Mesh(fg, dm); m.receiveShadow = true; group.add(m); own.push(fg); }
    }
  }

  if (st.facade === 'panels') {
    // rivestimento a pannelli del colore delle fasce, con le giunture verticali e la fascia luminosa in cima
    const pos = [], idx = [[], [], []];
    for (const ring of shape.runs) {
    const o = runOuter(ring), H = wallTopOf(ring);
    extrude(THREE, ring, [[o - 0.1, 0], [o + 0.3, 0], [o + 0.3, H], [o - 0.1, H]].map(([d, h]) => ({ d, h, m: 0 })), pos, idx);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx[0]);
    g.computeVertexNormals();
    const wall = new THREE.Mesh(g, accent);
    wall.receiveShadow = true;
    group.add(wall);
    own.push(g);
    // pannelli compositi con i giunti e il riflesso, tinti col colore del rivestimento
    const T = facadeTexture('panels'), map = new THREE.CanvasTexture(T.canvas), nmap = new THREE.CanvasTexture(T.normal);
    for (const t of [map, nmap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
    map.colorSpace = THREE.SRGBColorSpace;
    panelSkinMat = new THREE.MeshStandardMaterial({ map, normalMap: nmap, roughness: 0.35, metalness: 0.35, side: THREE.DoubleSide });
    const pg = outerSkin(THREE, shape, 0.32, T.tileU, T.tileV), skin = new THREE.Mesh(pg, panelSkinMat);
    skin.receiveShadow = true;
    group.add(skin);
    own.push(map, nmap, panelSkinMat, pg);
    for (const ring of shape.runs) {
    const cum = runLengths(ring), o = runOuter(ring), H = wallTopOf(ring);
    for (const u of stations(ring, cum, 4.5, o + 0.33)) {
      const [x, z] = pointAt(ring, cum, u, o + 0.33), [tx, tz] = tangentAt(ring, cum, u, o + 0.33);
      boxAt(windows, x, H / 2, z, [tx * 0.18, 0, tz * 0.18], [0, H, 0], [-tz * 0.08, 0, tx * 0.08]);
    }
    extrude(THREE, ring, [[o + 0.3, H - 1.6], [o + 0.5, H - 1.6], [o + 0.5, H - 0.9], [o + 0.3, H - 0.9]].map(([d, h]) => ({ d, h, m: 0 })), bandPos, bandIdx);
    }
  }


  if (st.facade === 'glass') {
    // vetrate scure tutto intorno, divise da montanti chiari
    const pos = [], idx = [[], [], []];
    for (const ring of shape.runs) {
    const o = runOuter(ring), H = wallTopOf(ring);
    extrude(THREE, ring, [[o - 0.1, 0], [o + 0.25, 0], [o + 0.25, H], [o - 0.1, H]].map(([d, h]) => ({ d, h, m: 0 })), pos, idx);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx[0]);
    g.computeVertexNormals();
    const wall = new THREE.Mesh(g, glassWall);
    wall.receiveShadow = true;
    group.add(wall);
    own.push(g);
    // vetro con il riflesso del cielo (più chiaro in alto in ogni piano) e il parapetto pieno in basso
    const T = facadeTexture('glass'), map = new THREE.CanvasTexture(T.canvas);
    map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = 8; map.colorSpace = THREE.SRGBColorSpace;
    const gm = new THREE.MeshStandardMaterial({ map, roughness: 0.15, metalness: 0.45, side: THREE.DoubleSide, emissive: 0xffd9a0, emissiveMap: map, emissiveIntensity: 0 });
    nightGlow.push([gm, 0, 0.35]); // di notte le vetrate si accendono un po'
    const gg = outerSkin(THREE, shape, 0.27, T.tileU, T.tileV), skin = new THREE.Mesh(gg, gm);
    group.add(skin);
    own.push(map, gm, gg);
    for (const ring of shape.runs) {
    const cum = runLengths(ring), o = runOuter(ring), H = wallTopOf(ring);
    for (const u of stations(ring, cum, 3.2, o + 0.3)) {
      const [x, z] = pointAt(ring, cum, u, o + 0.3), [tx, tz] = tangentAt(ring, cum, u, o + 0.3);
      boxAt(pilasters, x, H / 2, z, [tx * 0.25, 0, tz * 0.25], [0, H, 0], [-tz * 0.2, 0, tx * 0.2]);
    }
    for (let h = 4; h < H - 1; h += 4) extrude(THREE, ring, [[o + 0.25, h - 0.15], [o + 0.45, h - 0.15], [o + 0.45, h + 0.15], [o + 0.25, h + 0.15]].map(([d, hh]) => ({ d, h: hh, m: 0 })), bandPos, bandIdx);
    }
  }


  if (st.facade === 'curtain') {
    // Wembley: in basso il colonnato (muro scuro arretrato, pilastri bianchi sottili, torri cilindriche delle scale in
    // cemento), sopra le vetrate a piani con le solette chiare che sporgono e i montanti; di notte gli interni si accendono
    const T = curtainTexture(), map = new THREE.CanvasTexture(T.canvas), nmap = new THREE.CanvasTexture(T.normal), emap = new THREE.CanvasTexture(T.emissive);
    for (const t of [map, nmap, emap]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
    map.colorSpace = emap.colorSpace = THREE.SRGBColorSpace;
    const cw = new THREE.MeshStandardMaterial({ map, normalMap: nmap, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.14, metalness: 0.45, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: emap, emissiveIntensity: 0.05 });
    nightGlow.push([cw, 0.04, 0.85]);
    const slabMat = new THREE.MeshStandardMaterial({ color: 0xe9ebed, roughness: 0.55, side: THREE.DoubleSide });
    const coreMat = new THREE.MeshStandardMaterial({ color: 0xa7abaf, roughness: 0.9 });
    triplanar(coreMat, stoneTex, 0.25);
    const backMat = new THREE.MeshStandardMaterial({ color: 0x2b3138, roughness: 0.35, metalness: 0.3, side: THREE.DoubleSide, emissive: 0xffd9a0, emissiveIntensity: 0 });
    nightGlow.push([backMat, 0, 0.14]);
    own.push(map, nmap, emap, cw, slabMat, coreMat, backMat);
    const slabs = [], slabIdx = [[], [], []], back = [], backIdx = [[], [], []], cols = [], cores = [], fins = [];
    const rect = (d0, d1, h0, h1) => [[d0, h0], [d1, h0], [d1, h1], [d0, h1]].map(([d, h]) => ({ d, h, m: 0 }));
    for (const ring of shape.runs) {
      const o = runOuter(ring), H = wallTopOf(ring), B = Math.min(CURTAIN_BASE, H * 0.32), cum = runLengths(ring), total = cum[cum.length - 1];
      extrude(THREE, ring, rect(o - 3.2, o - 2.9, 0, B), back, backIdx);                        // muro scuro arretrato
      extrude(THREE, ring, rect(o - 3.2, o + CURTAIN_SLAB, B - 0.55, B), slabs, slabIdx);        // soletta sopra il colonnato
      extrude(THREE, ring, rect(o + CURTAIN_SLAB - 0.12, o + CURTAIN_SLAB, B, B + 1.1), slabs, slabIdx); // parapetto
      // solette dei piani, sotto le fasce argento della texture (un piano ogni 4 m da terra)
      for (let h = Math.ceil((B + 1) / 4) * 4; h < H - 1.5; h += 4) extrude(THREE, ring, rect(o + 0.2, o + 0.85, h - 0.22, h + 0.06), slabs, slabIdx);
      extrude(THREE, ring, rect(o - 0.1, o + 1.0, H - 0.6, H + 0.2), slabs, slabIdx);           // cornicione in cima
      // pilastri bianchi sottili del colonnato
      for (const u of stations(ring, cum, CURTAIN_COL, o + 0.5)) {
        const [x, z] = pointAt(ring, cum, u, o + 0.5);
        boxAt(cols, x, (B - 0.55) / 2, z, [0.36, 0, 0], [0, B - 0.55, 0], [0, 0, 0.36]);
      }
      // torri cilindriche delle scale, lontane dagli ingressi
      for (const u of stations(ring, cum, CURTAIN_CORE, o + CURTAIN_CORE_R)) {
        if (!ring.closed && (u < 8 || u > total - 8)) continue;
        if (nearEntrance(shape, st, ...pointAt(ring, cum, u, 0), CURTAIN_CORE_R + 6)) continue;
        const [x, z] = pointAt(ring, cum, u, o - 0.6 + CURTAIN_CORE_R);
        boxAt(cores, x, (B + 1.2) / 2, z, [CURTAIN_CORE_R, 0, 0], [0, B + 1.2, 0], [0, 0, CURTAIN_CORE_R]);
        boxAt(towerCores, x, B + 1.6, z, [CURTAIN_CORE_R + 0.05, 0, 0], [0, 0.8, 0], [0, 0, CURTAIN_CORE_R + 0.05]); // fascia scura in cima
      }
      // montanti in rilievo ogni 6 m (le lastre più sottili sono nella texture)
      for (const u of stations(ring, cum, 6, o + 0.32)) {
        const [x, z] = pointAt(ring, cum, u, o + 0.32), [tx, tz] = tangentAt(ring, cum, u, o + 0.32);
        boxAt(fins, x, (B + H) / 2, z, [tx * 0.12, 0, tz * 0.12], [0, H - B, 0], [-tz * 0.35, 0, tx * 0.35]);
      }
    }
    for (const [P2, I2, mat] of [[slabs, slabIdx, slabMat], [back, backIdx, backMat]]) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3));
      g.setIndex(I2[0]);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat);
      m.castShadow = m.receiveShadow = true;
      group.add(m);
      own.push(g);
    }
    // vetrate: dal colonnato in su (la texture parte da un piano intero sopra la soletta)
    const B0 = Math.min(CURTAIN_BASE, Math.min(...shape.runs.map(wallTopOf)) * 0.32);
    const gg = outerSkin(THREE, shape, 0.3, T.tileU, T.tileV, B0), skin = new THREE.Mesh(gg, cw);
    skin.receiveShadow = true;
    group.add(skin);
    own.push(gg);
    inst(slabMat, cols, cylinder);
    inst(coreMat, cores, cylinder);
    inst(slabMat, fins);
  }

  if (st.facade === 'esplanade' && st.roof === 'shell') {
    // sotto l'involucro a cuscini la spianata segue la sua pianta, tonda verso fuori (dal muro degli spalti al bordo)
    const S = shellOf(shape, st), o0 = Math.min(...shape.runs.map(runOuter)), H = ESPLANADE_H, D = shape.outer + esplanadeW(st);
    const strip = (prof, mat) => {
      const g = sweepAround(THREE, S.rowAt, prof.map(([d, h]) => ({ d, h })), 0, prof.length - 1), m = new THREE.Mesh(g, mat);
      m.castShadow = m.receiveShadow = true;
      group.add(m);
      own.push(g);
    };
    strip([[o0 - 0.1, H], [D, H]], structMat);                                         // piano
    strip([[D, H - 0.8], [o0 - 0.1, H - 0.8]], structMat);                              // sotto
    strip([[D, H - 0.8], [D, H + 1.05]], parapetMat);                                   // bordo e parapetto
    strip([[D - 0.35, H], [D - 0.35, H + 1.05]], parapetMat);
    strip([[D - 0.35, H + 1.05], [D, H + 1.05]], parapetMat);
    strip([[D - 6, 0], [D - 6, H - 0.8]], dark);                                        // fondo scuro sotto
    for (const d of [D - 1.2, D - 4.5]) {
      const row = S.rowAt(d), step = Math.max(1, Math.round((row.length - 1) * 9 / outlineLength(row)));
      for (let i = 0; i < row.length - 1; i += step) beam(pilasters, row[i][0], 0, row[i][1], row[i][0], H - 0.8, row[i][1], 0.8);
    }
  } else if (st.facade === 'esplanade') {
    // spianata rialzata tutto intorno (anche con le curve staccate): piano grigio, bordo chiaro,
    // pilastri sotto il bordo e il fondo scuro dei parcheggi sotto
    // dal muro del settore più basso (sotto i settori più alti resta nascosta dentro gli spalti)
    const o0 = Math.min(...shape.runs.map(runOuter)), o = shape.outer, H = ESPLANADE_H, W = esplanadeW(st), ring = { pts: shape.path, closed: true };
    const rect = (d0, d1, h0, h1, m) => [[d0, h0], [d1, h0], [d1, h1], [d0, h1]].map(([d, h]) => ({ d, h, m }));
    const pos = [], idx = [[], [], []];
    extrude(THREE, ring, rect(o0 - 0.1, o + W, H - 0.8, H, 0), pos, idx);          // piano
    extrude(THREE, ring, rect(o + W - 0.35, o + W, H, H + 1.05, 1), pos, idx);     // parapetto sul bordo
    extrude(THREE, ring, rect(o + W - 6, o + W - 5.7, 0, H - 0.8, 2), pos, idx);   // fondo scuro sotto
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    let start = 0;
    idx.forEach((list, m) => { g.addGroup(start, list.length, m); start += list.length; });
    g.setIndex(idx.flat());
    g.computeVertexNormals();
    const plaza = new THREE.Mesh(g, [structMat, parapetMat, dark]);
    plaza.castShadow = plaza.receiveShadow = true;
    group.add(plaza);
    own.push(g);
    const cum = runLengths(ring);
    for (const u of stations(ring, cum, 9, o + W - 1.2)) {
      for (const d of [o + W - 1.2, o + W - 4.5]) { const [x, z] = pointAt(ring, cum, u, d); beam(pilasters, x, 0, z, x, H - 0.8, z, 0.8); }
    }
  }

  if (st.facade === 'bands') {
    // fasce orizzontali chiare e sporgenti (come le rampe di San Siro) sul muro esterno più scuro
    const rect = (d0, d1, h0, h1, m) => [[d0, h0], [d1, h0], [d1, h1], [d0, h1]].map(([d, h]) => ({ d, h, m }));
    const pos = [], idx = [[], [], []];
    for (const run of shape.runs) {
      const o = runOuter(run), Ht = wallTopOf(run);
      extrude(THREE, run, rect(o - 0.05, o + 0.3, 0, Ht, 1), pos, idx);
      // cornicione in cima e zoccolo a terra: alti quanto una fascia, così le rampe tagliate finiscono dentro
      extrude(THREE, run, rect(o + 0.3, o + 1.9, Ht - RAMP_BAND - 0.15, Ht, 0), pos, idx);
      extrude(THREE, run, rect(o + 0.3, o + 1.9, 0, RAMP_BAND + 0.15, 0), pos, idx);
      // rampe che salgono inclinate tra una torre e l'altra e cambiano verso a ogni torre (zig-zag)
      const cum = runLengths(run), total = cum[cum.length - 1];
      const B = rampStations(run, cum);
      if (!run.closed) { if (B[0] > 1e-6) B.unshift(0); if (B[B.length - 1] < total - 1e-6) B.push(total); }
      if (B.length < 2) B.push(B[0] + total);
      else if (run.closed) B.push(B[0] + total);           // l'ultimo tratto riparte dalla prima torre
      const t = RAMP_BAND, d0 = o + 0.25, d1 = o + 1.7, ylo = 0.1 + t / 2, yhi = Ht - 0.1 - t / 2;
      const w = (u) => (u > total ? u - total : u);
      for (let j = 0; j < B.length - 1; j++) {
        const u0 = B[j], L = B[j + 1] - u0;
        for (let k = -1; k * RAMP_PITCH < Ht; k++) {
          const ya = 2.6 + (k + (j % 2)) * RAMP_PITCH, yb = 2.6 + (k + 1 - (j % 2)) * RAMP_PITCH; // quote alle due torri
          const sl = (ylo - ya) / (yb - ya), sh = (yhi - ya) / (yb - ya);
          const s0 = Math.max(0, Math.min(sl, sh)), s1 = Math.min(1, Math.max(sl, sh));
          if ((s1 - s0) * L < 0.8) continue;
          const n = Math.max(2, Math.ceil((s1 - s0) * L / 1.5) + 1), inner = [], outer = [], out = [];
          for (let i = 0; i < n; i++) {
            const sf = s0 + (s1 - s0) * i / (n - 1), u = w(Math.min(u0 + L * sf, u0 + L)), y = ya + (yb - ya) * sf;
            const [xi, zi] = pointAt(run, cum, Math.min(u, total), d0), [xo, zo] = pointAt(run, cum, Math.min(u, total), d1);
            const l = Math.hypot(xo - xi, zo - zi) || 1;
            inner.push([xi, y, zi]); outer.push([xo, y, zo]); out.push([(xo - xi) / l, 0, (zo - zi) / l]);
          }
          rampBand(ramps, inner, outer, out, t);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    let start = 0;
    idx.forEach((list, m) => { g.addGroup(start, list.length, m); start += list.length; });
    g.setIndex(idx.flat());
    g.computeVertexNormals();
    const bands = new THREE.Mesh(g, [stoneLight, stoneDark, structMat]); // 2 = tappi dei tratti aperti
    bands.castShadow = bands.receiveShadow = true;
    group.add(bands);
    own.push(g);
  }

  // torri cilindriche con la rampa a spirale (anima scura, fascia bianca che sale girando) fino a Hs;
  // le torri d'angolo continuano sopra con un cilindro bianco liscio fino a H
  let towerCount = 0;
  const spiralTower = (x, z, r, Hs, H = Hs) => {
    const core = r * 0.74, t = RAMP_BAND, SEG = 40, dir = towerCount++ % 2 ? 1 : -1; // le torri vicine girano in versi opposti
    // anima scura fino a 1 m dalla cima, poi la parte alta piena (parapetto in cima o fusto liscio fino a H)
    const top = Math.max(H, Hs), y1 = Hs - 1.1;
    boxAt(towerCores, x, y1 / 2, z, [core, 0, 0], [0, y1, 0], [0, 0, core]);
    boxAt(towerCaps, x, (y1 + top) / 2, z, [r, 0, 0], [0, top - y1, 0], [0, 0, r]);
    const y0 = 1.2 + t / 2, steps = Math.floor((y1 - 0.1 - t / 2 - y0) / RAMP_PITCH * SEG);
    if (steps < 2) return;
    const inner = [], outer = [], out = [];
    for (let k = 0; k <= steps; k++) {
      const a = dir * Math.PI * 2 * k / SEG, c = Math.cos(a), sn = Math.sin(a), y = y0 + RAMP_PITCH * k / SEG;
      inner.push([x + c * (core - 0.05), y, z + sn * (core - 0.05)]); outer.push([x + c * r, y, z + sn * r]); out.push([c, 0, sn]);
    }
    rampBand(ramps, inner, outer, out, t);
  };
  if (st.ramps) {
    for (const run of shape.runs) {
      // con la copertura le torri finiscono sotto il bordo del tetto
      const cum = runLengths(run), foot = footOf({ ...shape, outer: runOuter(run) }, st), H = wallTopOf(run) - (st.roof !== 'none' ? 2.6 : 0);
      for (const u of rampStations(run, cum)) {
        const [x, z] = rampTowerAt(shape, st, run, cum, u, foot);
        spiralTower(x, z, RAMP_R, H);
      }
    }
  }

  if (G) {
    // torri d'angolo: la rampa a spirale fino in cima alla facciata, poi il fusto liscio che sale oltre le travi rosse
    // (le travi si incrociano sulla torre); in cima il bordo bianco, il fondo scuro e il piccolo traliccio rosso
    const Hs = shape.tiers[shape.tiers.length - 1].top + 2.2, Ht = G.towerTop;
    for (const [x, z] of G.towers) {
      spiralTower(x, z, CORNER_R, Hs, Ht);
      boxAt(towerCaps, x, Ht + 0.15, z, [CORNER_R + 0.3, 0, 0], [0, 1.1, 0], [0, 0, CORNER_R + 0.3]);  // bordo
      boxAt(towerCores, x, Ht + 0.72, z, [CORNER_R - 0.35, 0, 0], [0, 0.06, 0], [0, 0, CORNER_R - 0.35]); // fondo scuro
      // traliccio: quattro gambe che salgono a una punta, un braccio inclinato verso il campo e i raggi sul fondo
      const y = Ht + 0.75, ap = [x, y + 4.2, z], l = Math.hypot(x, z) || 1, ix = -x / l, iz = -z / l;
      for (let k = 0; k < 4; k++) {
        const a = Math.PI / 4 + k * Math.PI / 2, f = [x + Math.cos(a) * CORNER_R * 0.55, y, z + Math.sin(a) * CORNER_R * 0.55];
        beam(girderBeams, ...f, ...ap, 0.32);
        const g = [x + Math.cos(a + Math.PI / 2) * CORNER_R * 0.55, y, z + Math.sin(a + Math.PI / 2) * CORNER_R * 0.55];
        beam(girderBeams, ...f, ...g, 0.22);
      }
      beam(girderBeams, ...ap, x + ix * CORNER_R * 0.8, y + 2.2, z + iz * CORNER_R * 0.8, 0.28);
      beam(girderBeams, x - ix * CORNER_R * 0.3, y, z - iz * CORNER_R * 0.3, x + ix * CORNER_R * 0.8, y + 2.2, z + iz * CORNER_R * 0.8, 0.22);
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4;
        beam(beams, x, y + 0.05, z, x + Math.cos(a) * (CORNER_R - 0.5), y + 0.05, z + Math.sin(a) * (CORNER_R - 0.5), 0.08);
      }
    }
    const planeTruss = (...a) => truss(girderBeams, ...a);
    // travi principali: trave a cassone (due pareti reticolari, piano sopra a traversi fitti, traversi sotto), da una
    // torre all'altra
    const girder = (x1, z1, x2, z2) => {
      const len = Math.hypot(x2 - x1, z2 - z1), nx = -(z2 - z1) / len, nz = (x2 - x1) / len;
      const n = Math.max(2, Math.round(len / GIRDER_PANEL)), y0 = G.y0, y1 = G.top;
      for (const side of [-1, 1]) {
        planeTruss(x1 + nx * GIRDER_W * side, z1 + nz * GIRDER_W * side, x2 + nx * GIRDER_W * side, z2 + nz * GIRDER_W * side, () => y0, () => y1, n, 0.85, 0.42);
      }
      for (let k = 0; k <= n * 2; k++) {
        const x = x1 + (x2 - x1) * k / (n * 2), z = z1 + (z2 - z1) * k / (n * 2);
        beam(girderBeams, x - nx * GIRDER_W, y1, z - nz * GIRDER_W, x + nx * GIRDER_W, y1, z + nz * GIRDER_W, 0.32);
        if (k % 2 === 0) beam(girderBeams, x - nx * GIRDER_W, y0, z - nz * GIRDER_W, x + nx * GIRDER_W, y0, z + nz * GIRDER_W, 0.36);
        if (k % 4 === 0 && k < n * 2) {
          // controventi sul piano di sopra
          const x2b = x1 + (x2 - x1) * (k + 2) / (n * 2), z2b = z1 + (z2 - z1) * (k + 2) / (n * 2);
          beam(girderBeams, x - nx * GIRDER_W, y1, z - nz * GIRDER_W, x2b + nx * GIRDER_W, y1, z2b + nz * GIRDER_W, 0.22);
        }
      }
    };
    girder(-G.X, G.Z, G.X, G.Z); girder(-G.X, -G.Z, G.X, -G.Z);
    girder(G.X, -G.Z, G.X, G.Z); girder(-G.X, -G.Z, -G.X, G.Z);

    // anello interno (due pareti lungo il bordo interno del tetto) e, tra l'anello e le travi principali, travi reticolari
    // a zig-zag che disegnano i grandi triangoli rossi sopra la copertura
    const R2 = roofOf(shape, st.roof, reachOf_(st)), ri = [R2.dIn + 1.2, R2.dIn + 4.2], hRing = 4.5;
    const Xi = G.X - GIRDER_W, Zi = G.Z - GIRDER_W;
    // dove la retta dal punto (px, pz) nella direzione (dx, dz) incontra il lato interno delle travi principali
    const toGirder = (px, pz, dx, dz) => {
      let t = Infinity;
      if (Math.abs(dx) > 1e-6) { const tx = ((dx > 0 ? Xi : -Xi) - px) / dx; if (tx > 0) t = Math.min(t, tx); }
      if (Math.abs(dz) > 1e-6) { const tz = ((dz > 0 ? Zi : -Zi) - pz) / dz; if (tz > 0) t = Math.min(t, tz); }
      return [px + dx * t, pz + dz * t];
    };
    const yb0 = R2.h(ri[1]) + 0.5, yt0 = yb0 + hRing;
    const ybZ = (f) => yb0 + (G.y0 - yb0) * f, ytZ = (f) => yt0 + (G.top - yt0) * f;
    // pianta a lati dritti con gli angoli tagliati (bordo esterno del tetto)
    const oct = (d) => {
      const ax = shape.a - shape.r, bz = shape.b - shape.r, R = shape.r + d, pts = [];
      for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
        const p1 = sx * sz > 0 ? [sx * (ax + R), sz * bz] : [sx * ax, sz * (bz + R)];
        const p2 = sx * sz > 0 ? [sx * ax, sz * (bz + R)] : [sx * (ax + R), sz * bz];
        for (const q of [p1, p2]) if (!pts.length || Math.hypot(q[0] - pts[pts.length - 1][0], q[1] - pts[pts.length - 1][1]) > 0.5) pts.push(q);
      }
      if (Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < 0.5) pts.pop();
      return pts;
    };
    const closedRoof = roofRuns.length === 1 && roofRuns[0].closed;
    // anello interno rettangolare con gli angoli dritti (come la griglia vera, sempre squadrata)
    const rectAt = (d) => { const X0 = shape.a + d, Z0 = shape.b + d; return [[X0, Z0], [-X0, Z0], [-X0, -Z0], [X0, -Z0]]; };
    if (closedRoof) {
      const A = rectAt(ri[0]), B = rectAt(ri[1]), n = A.length;
      // dagli angoli dell'anello una trave diagonale fino all'incrocio delle travi principali (sulla torre)
      for (const [cx, cz] of B) {
        const ex = Math.sign(cx) * Xi, ez = Math.sign(cz) * Zi;
        planeTruss(cx, cz, ex, ez, ybZ, ytZ, Math.max(2, Math.round(Math.hypot(ex - cx, ez - cz) / 4)), 0.55, 0.32);
      }
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, len = Math.hypot(B[j][0] - B[i][0], B[j][1] - B[i][1]), m = Math.max(1, Math.round(len / 5));
        for (const [P, d] of [[A, ri[0]], [B, ri[1]]]) planeTruss(P[i][0], P[i][1], P[j][0], P[j][1], () => R2.h(d) + 0.5, () => R2.h(d) + 0.5 + hRing, m, 0.55, 0.35);
        for (let k = 0; k <= m; k++) {
          const f = k / m, xa = A[i][0] + (A[j][0] - A[i][0]) * f, za = A[i][1] + (A[j][1] - A[i][1]) * f, xb = B[i][0] + (B[j][0] - B[i][0]) * f, zb = B[i][1] + (B[j][1] - B[i][1]) * f;
          beam(girderBeams, xa, R2.h(ri[0]) + 0.5 + hRing, za, xb, R2.h(ri[1]) + 0.5 + hRing, zb, 0.3);
        }
        // travi a zig-zag fino alle travi principali (triangoli rossi), simmetriche su ogni lato
        const nz = Math.max(1, Math.round(len / 18)), dx = (B[j][0] - B[i][0]) / len, dz = (B[j][1] - B[i][1]) / len;
        let ox = dz, oz = -dx;
        if (ox * (B[i][0] + B[j][0]) + oz * (B[i][1] + B[j][1]) < 0) { ox = -ox; oz = -oz; }
        for (let k = 0; k < nz; k++) {
          const pa = [B[i][0] + dx * len * k / nz, B[i][1] + dz * len * k / nz], pb = [B[i][0] + dx * len * (k + 1) / nz, B[i][1] + dz * len * (k + 1) / nz];
          const [gx, gz] = toGirder((pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2, ox, oz);
          for (const [px, pz] of [pa, pb]) planeTruss(px, pz, gx, gz, ybZ, ytZ, Math.max(2, Math.round(Math.hypot(gx - px, gz - pz) / 4)), 0.55, 0.32);
        }
      }
    }
    if (closedRoof) {
      // verso fuori: trave reticolare lungo il bordo esterno del tetto e travi dritte dalle travi principali fino al bordo
      const ro = R2.dOut - 1.5, E = oct(ro), n = E.length, yo = R2.h(ro) + 0.5, HE = 3;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, len = Math.hypot(E[j][0] - E[i][0], E[j][1] - E[i][1]);
        const alongX = Math.abs(E[j][1] - E[i][1]) < 1e-3, alongZ = Math.abs(E[j][0] - E[i][0]) < 1e-3;
        if (!alongX && !alongZ) continue; // solo i lati dritti (niente travi in diagonale agli angoli)
        planeTruss(E[i][0], E[i][1], E[j][0], E[j][1], () => yo, () => yo + HE, Math.max(1, Math.round(len / 5)), 0.5, 0.3);
        const m = Math.max(2, Math.round(len / 16));
        for (let k = 0; k <= m; k++) {
          const px = E[i][0] + (E[j][0] - E[i][0]) * k / m, pz = E[i][1] + (E[j][1] - E[i][1]) * k / m;
          const [gx, gz] = alongX ? [px, Math.sign(pz) * (G.Z + GIRDER_W)] : [Math.sign(px) * (G.X + GIRDER_W), pz];
          const span = Math.hypot(px - gx, pz - gz);
          if (span < 3) continue;
          planeTruss(gx, gz, px, pz, (f) => G.y0 + (yo - G.y0) * f, (f) => G.top + (yo + HE - G.top) * f, Math.max(2, Math.round(span / 4)), 0.5, 0.3);
        }
      }
    }
    for (const run of closedRoof ? [] : roofRuns) {
      const cum = runLengths(run), total = cum[cum.length - 1], st5 = stations(run, cum, 5, ri[1]), last = run.closed ? st5.length : st5.length - 1;
      for (let i = 0; i < last; i++) {
        const ua = st5[i], ub = i + 1 < st5.length ? st5[i + 1] : st5[0] + total;
        for (const d of ri) {
          const [xa, za] = pointAt(run, cum, ua, d), [xb, zb] = pointAt(run, cum, wrapU(run, total, ub), d);
          planeTruss(xa, za, xb, zb, () => R2.h(d) + 0.5, () => R2.h(d) + 0.5 + hRing, 1, 0.55, 0.35);
        }
        const [xa, za] = pointAt(run, cum, ua, ri[0]), [xb, zb] = pointAt(run, cum, ua, ri[1]);
        beam(girderBeams, xa, R2.h(ri[0]) + 0.5 + hRing, za, xb, R2.h(ri[1]) + 0.5 + hRing, zb, 0.35);
      }
      const S = stations(run, cum, 18, ri[1]), lastZ = run.closed ? S.length : S.length - 1, yb = ybZ, yt = ytZ;
      for (let i = 0; i < lastZ; i++) {
        const ua = S[i], ub = i + 1 < S.length ? S[i + 1] : S[0] + total, um = wrapU(run, total, (ua + ub) / 2);
        const [mx0, mz0] = pointAt(run, cum, um, ri[1]), [mx1, mz1] = pointAt(run, cum, um, ri[1] + 10);
        const l = Math.hypot(mx1 - mx0, mz1 - mz0) || 1, [gx, gz] = toGirder(mx0, mz0, (mx1 - mx0) / l, (mz1 - mz0) / l);
        for (const u of [ua, wrapU(run, total, ub)]) {
          const [px, pz] = pointAt(run, cum, u, ri[1]), span = Math.hypot(gx - px, gz - pz);
          planeTruss(px, pz, gx, gz, yb, yt, Math.max(2, Math.round(span / 4)), 0.55, 0.32);
        }
      }
    }

    // sbalzi: le travi escono dall'altra parte della torre e finiscono con un blocco rosso pieno (sopra piano, sotto inclinato)
    for (const [tx0, tz0] of G.towers) {
      for (const [dx, dz] of [[Math.sign(tx0), 0], [0, Math.sign(tz0)]]) {
        const nx = -dz, nz = dx, w = GIRDER_W + 0.3, s0 = CORNER_R + 3, s1 = s0 + GIRDER_L;
        // tratto reticolare tra l'incrocio e il blocco
        for (const side of [-1, 1]) planeTruss(tx0 + nx * GIRDER_W * side, tz0 + nz * GIRDER_W * side, tx0 + dx * s0 + nx * GIRDER_W * side, tz0 + dz * s0 + nz * GIRDER_W * side, () => G.y0, () => G.top, 1, 0.85, 0.42);
        const P = (sv, y, side) => [tx0 + dx * sv + nx * w * side, y, tz0 + dz * sv + nz * w * side];
        const nb = [s0, G.y0 - 0.3], nt = [s0, G.top + 0.3], tb = [s1, G.top - 2.6], tt = [s1, G.top + 0.3];
        const c = [tx0 + dx * (s0 + s1) / 2, (G.y0 + G.top) / 2, tz0 + dz * (s0 + s1) / 2];
        const v = (q, side) => P(q[0], q[1], side);
        for (const [a, b] of [[nb, tb], [tb, tt], [tt, nt], [nt, nb]]) wedges.quad(v(a, -1), v(b, -1), v(b, 1), v(a, 1), c);
        for (const side of [-1, 1]) wedges.quad(v(nb, side), v(tb, side), v(tt, side), v(nt, side), c);
      }
    }
  }

  let lawn = null;
  if (st.horseshoe && !roofOnly) {
    // curva aperta (come a Kaohsiung): dietro la pista il prato con il nome dello stadio a grandi lettere bianche (si
    // legge da fuori), più in là lo schermo su due pali e la fila di archi bianchi a onda in cemento
    const L0 = shape.a + LAWN[0], L1 = shape.a + LAWN[1], half = shape.b * 0.9;
    const lawnMat = new THREE.MeshStandardMaterial({ roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    tints.push([lawnMat, 'grass']);
    const lg = new THREE.PlaneGeometry(L1 - L0, half * 2);
    lg.rotateX(-Math.PI / 2); lg.translate(-(L0 + L1) / 2, 0.07, 0);
    const lawnMesh = new THREE.Mesh(lg, lawnMat);
    lawnMesh.receiveShadow = true;
    const canvas = document.createElement('canvas'), tex = new THREE.CanvasTexture(canvas);
    canvas.width = 2048; canvas.height = 256;
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const textMat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    // quad: lungo +z da sinistra a destra (guardando da fuori verso +x), l'alto delle lettere verso il campo
    const tw = half * 1.8, th = (L1 - L0) * 0.8, tg = new THREE.PlaneGeometry(tw, th);
    tg.rotateX(-Math.PI / 2); tg.rotateY(-Math.PI / 2); tg.translate(-(L0 + L1) / 2, 0.09, 0);
    const textMesh = new THREE.Mesh(tg, textMat);
    group.add(lawnMesh, textMesh);
    own.push(lg, lawnMat, tex, textMat, tg);
    lawn = { canvas, tex, aspect: tw / th, name: null };
    // archi a onda: sale dritto, gira in cima e scende lungo verso fuori fino a terra (nastro largo 1,4 m)
    const wave = [[0, 0], [0, 4], [0.1, 5.5], [0.6, 6.6], [1.6, 7.3], [2.8, 7.4], [3.9, 6.9], [5, 5.8], [7, 4], [9.5, 2.2], [12, 0.8], [13.5, 0]].map(([a, b]) => [a * 1.25, b * 1.35]);
    const A0 = shape.a + ARCH_X;
    for (let zz = -half; zz <= half + 0.01; zz += half * 2 / Math.max(1, Math.round(half * 2 / 10))) {
      for (let k = 0; k < wave.length - 1; k++) {
        const [s0, y0] = wave[k], [s1, y1] = wave[k + 1];
        slab(sculpt, -(A0 + s0), y0 + 0.4, zz, -(A0 + s1), y1 + 0.4, zz, 0, 1, 1.8, 0.8);
      }
    }
  }

  // maxischermo: anello a 360° (lungo i tratti) o due schermi sopra le curve, con la cornice scura e i tiranti
  let screen = null;
  if (st.screen !== 'none') {
    const Sc = screenOf(shape, st), ring = st.screen === 'ring', Hs = ring ? SCREEN_H : ENDS_H;
    const ht = Sc.hang ? Sc.y : Sc.y + Hs, hb = ht - Hs, htAll = ht, hbAll = hb;
    const canvas = document.createElement('canvas');
    canvas.width = 1024; canvas.height = ring ? 128 : Math.round(1024 * ENDS_H / ENDS_W);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    const faceMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1, side: THREE.DoubleSide });
    own.push(tex, faceMat);
    const facePos = [], faceUv = [], faceIdx = [], framePos = [], frameIdx = [[], [], []];
    const quad = (pts, uvs) => {
      const b = facePos.length / 3;
      pts.forEach(p => facePos.push(...p)); uvs.forEach(u => faceUv.push(...u));
      faceIdx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    };
    if (ring) {
      for (const run of shape.runs) {
        const P = run.pts, n = P.length, cnt = run.closed ? n + 1 : n, us = [0];
        const at = (k) => { const p = P[k % n]; return [p.x + p.mx * (Sc.ds - 0.04), p.z + p.mz * (Sc.ds - 0.04)]; };
        for (let k = 1; k < cnt; k++) { const a = at(k - 1), b = at(k); us.push(us[k - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
        const len = us[cnt - 1] || 1, cells = Math.max(1, Math.round(len / SCREEN_PANEL));
        for (let k = 1; k < cnt; k++) {
          const a = at(k - 1), b = at(k), ua = us[k - 1] / len * cells, ub = us[k] / len * cells;
          quad([[a[0], hb, a[1]], [b[0], hb, b[1]], [b[0], ht, b[1]], [a[0], ht, a[1]]], [[ua, 0], [ub, 0], [ub, 1], [ua, 1]]);
        }
        extrude(THREE, run, [[Sc.ds, hb - 0.25], [Sc.ds + 0.5, hb - 0.25], [Sc.ds + 0.5, ht + 0.25], [Sc.ds, ht + 0.25]].map(([d, h]) => ({ d, h, m: 0 })), framePos, frameIdx);
        if (Sc.hang) {
          const cum = runLengths(run);
          for (const u of stations(run, cum, 12)) { const [x, z] = pointAt(run, cum, u, Sc.ds + 0.25); beam(beams, x, ht + 0.2, z, x, Sc.roofY, z, 0.12); }
        }
      }
    } else {
      for (const sgn of [1, -1]) {
        // centro della curva: punto del bordo con la x più grande (o più piccola)
        const c0 = shape.path.reduce((m, p) => (p.x * sgn > m.x * sgn ? p : m), shape.path[0]);
        let x = sgn * (Math.abs(c0.x) + Sc.ds), hb = hbAll, ht = htAll;
        if (st.horseshoe && sgn < 0) {
          // curva aperta: schermo su due pali dietro il prato con il nome
          x = -(shape.a + LAWN[1] + 2); hb = 9; ht = hb + Hs;
          for (const zz of [-ENDS_W / 2 + 2, ENDS_W / 2 - 2]) beam(pilasters, x - 0.25, 0, zz, x - 0.25, hb, zz, 0.7);
        }
        const xf = x - sgn * 0.04, w = ENDS_W / 2;
        if (st.horseshoe && sgn < 0) {
          quad([[xf, hb, -sgn * w], [xf, hb, sgn * w], [xf, ht, sgn * w], [xf, ht, -sgn * w]], [[0, 0], [1, 0], [1, 1], [0, 1]]);
          boxAt(frames, x + sgn * 0.25, (hb + ht) / 2, 0, [0.5, 0, 0], [0, Hs + 0.5, 0], [0, 0, ENDS_W + 0.5]);
          continue;
        }
        // dal campo si legge da sinistra a destra: guardando verso +x la destra è +z
        quad([[xf, hb, -sgn * w], [xf, hb, sgn * w], [xf, ht, sgn * w], [xf, ht, -sgn * w]], [[0, 0], [1, 0], [1, 1], [0, 1]]);
        boxAt(frames, x + sgn * 0.25, (hb + ht) / 2, 0, [0.5, 0, 0], [0, Hs + 0.5, 0], [0, 0, ENDS_W + 0.5]);
        if (Sc.hang) for (const zz of [-w + 2, 0, w - 2]) beam(beams, x + sgn * 0.25, ht + 0.2, zz, x + sgn * 0.25, Sc.roofY, zz, 0.12);
        else for (const zz of [-w + 2, w - 2]) beam(pilasters, x + sgn * 0.25, Sc.y - 6, zz, x + sgn * 0.25, Sc.y, zz, 0.5);
      }
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(facePos, 3));
    fg.setAttribute('uv', new THREE.Float32BufferAttribute(faceUv, 2));
    fg.setIndex(faceIdx);
    fg.computeVertexNormals();
    const face = new THREE.Mesh(fg, faceMat);
    group.add(face);
    own.push(fg);
    if (framePos.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(framePos, 3));
      g.setIndex(frameIdx[0]);
      g.computeVertexNormals();
      const frame = new THREE.Mesh(g, screenFrame);
      frame.castShadow = true;
      group.add(frame);
      own.push(g);
    }
    screen = { canvas, tex, kind: st.screen };
  }

  if (st.facade === 'columns') {
    for (const run of shape.runs) {
      const cum = runLengths(run), total = cum[cum.length - 1], H = wallTopOf(run), d = runOuter(run) + 0.35;
      for (const u of stations(run, cum, PILASTER_EVERY, d)) {
        const [x, z] = pointAt(run, cum, u, d);
        const [xa, za] = pointAt(run, cum, Math.max(0, u - 0.5), d), [xb, zb] = pointAt(run, cum, Math.min(total, u + 0.5), d);
        const tl = Math.hypot(xb - xa, zb - za) || 1, tx = (xb - xa) / tl, tz = (zb - za) / tl;
        boxAt(pilasters, x + tz * 0.35, H / 2, z - tx * 0.35, [tx * 1.1, 0, tz * 1.1], [0, H, 0], [-tz * 0.7, 0, tx * 0.7]);
      }
    }
  }

  inst(steel, beams);
  inst(structMat, pilasters);
  inst(glass, windows);
  inst(screenFrame, frames);
  inst(dark, seams);
  inst(sculptMat, sculpt);

  // ingressi monumentali (portale vetrato, arco, pensilina, torri gemelle) al centro dei lati scelti, con il logo sopra
  // (logoSpots, sull'insegna che lo regge) e l'immagine personale sui pannelli; davanti la piazzetta lastricata con le
  // aiuole. Sul Vélodrome anche il suo ingresso sulla curva (atrio vetrato, lamelle, pensilina, schermi). Di notte vetri,
  // faretti, lanterne, strisce LED (del colore dell'ingresso) e pannelli si accendono
  let entrance = null;
  const ents = entrancesOf(shape, st), VE = veloEntryOf(shape, st), velo = VE && VE.ent.length > 1 ? VE : null;
  if (ents.length || velo) {
    // texture vere in coordinate del mondo: pannelli di metallo sulle parti colorate, pietra a blocchi (arco, torri) o
    // cemento prefabbricato (portale, pensilina, Vélodrome) sulle parti chiare
    const triTex = (T) => { const t = new THREE.CanvasTexture(T.canvas); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; own.push(t); return t; };
    const stoneKind = st.entrance === 'arch' || st.entrance === 'towers' ? 'ashlar' : 'precast';
    const frameMat = new THREE.MeshStandardMaterial({ roughness: 0.36, metalness: 0.35, side: THREE.DoubleSide });
    triplanar(frameMat, triTex(entranceTexture('metal')), 1 / 4.8);
    const stoneMat = new THREE.MeshStandardMaterial({ roughness: 0.82, side: THREE.DoubleSide });
    triplanar(stoneMat, triTex(entranceTexture(stoneKind)), stoneKind === 'ashlar' ? 1 / 4.8 : 1 / 6);
    // vetrate dell'atrio: porte in basso, vetro che riflette il cielo sopra; di notte l'atrio acceso
    const LG = lobbyGlassCanvas(), gm = new THREE.CanvasTexture(LG.map), gg = new THREE.CanvasTexture(LG.glow);
    for (const t of [gm, gg]) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace; }
    const entGlass = new THREE.MeshStandardMaterial({ map: gm, roughness: 0.12, metalness: 0.5, side: THREE.DoubleSide, emissive: 0xffd9a0, emissiveMap: gg, emissiveIntensity: 0.04 });
    // pannelli con l'immagine personale: uno per forma (ingressi e schermi del Vélodrome)
    const panelMat = (aspect) => {
      const canvas = document.createElement('canvas'), tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      const mat = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.15, roughness: 0.5, side: THREE.DoubleSide });
      own.push(mat); nightGlow.push([mat, 0.15, 0.9]);
      return { mat, tex, canvas, aspect, shown: null, key: '' };
    };
    const ledMat = new THREE.MeshStandardMaterial({ roughness: 0.3, emissiveIntensity: 0.35 });
    // lastricato in metri, tinto col colore della pietra
    const PV = floorTexture('plaza'), pvMap = new THREE.CanvasTexture(PV.canvas), pvNrm = new THREE.CanvasTexture(PV.normal);
    for (const t of [pvMap, pvNrm]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.repeat.set(1 / PV.tileU, 1 / PV.tileV); }
    pvMap.colorSpace = THREE.SRGBColorSpace;
    const paveMat = new THREE.MeshStandardMaterial({ map: pvMap, normalMap: pvNrm, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4d7d38, roughness: 0.9, flatShading: true });
    const ico = new THREE.IcosahedronGeometry(0.5, 1);
    own.push(frameMat, stoneMat, gm, gg, entGlass, ledMat, pvMap, pvNrm, paveMat, leafMat, ico);
    // di notte pietra e parti colorate sono illuminate dal basso (un velo del loro colore)
    nightGlow.push([entGlass, 0.04, 0.8], [ledMat, 0.35, 2.4], [stoneMat, 0, 0.16], [frameMat, 0, 0.1]);
    const fr = [], stn = [], drk = [], stl = [], lmp = [], led = [], leaf = [], plateFr = [], plateLed = [];
    const gpos = [], guv = [], ppos = [], puv = [], panels = [], extra = [];
    const quad = (pos, uv, a, b, c, d, uvs) => { pos.push(...a, ...b, ...c, ...a, ...c, ...d); uv.push(...uvs[0], ...uvs[1], ...uvs[2], ...uvs[0], ...uvs[2], ...uvs[3]); };
    // strisce di vetrata (v in metri dal piano): fino a 3 m le porte (metà bassa della texture), sopra il vetro a
    // lastre alte 3 m (metà alta, ripetuta)
    const glassStrips = (v0, v1) => {
      const out = [];
      for (let v = v0; v < v1 - 1e-6;) {
        const low = v < 3 - 1e-6, k = low ? 0 : Math.floor((v - 3) / 3 + 1e-6), top = Math.min(v1, low ? 3 : 6 + k * 3);
        out.push([v, top, low ? v / 6 : 0.5 + (v - 3 - k * 3) / 6, low ? top / 6 : 0.5 + (top - 3 - k * 3) / 6]);
        v = top;
      }
      return out;
    };
    // sistema di riferimento di un ingresso: at(u, v, w) → mondo, R destra vista da fuori, N verso fuori
    const frameOf = (at, R, N) => {
      const bx = (list, u, v, w, su, sv, sw) => boxAt(list, ...at(u, v, w), R.map(k => k * su), [0, sv, 0], N.map(k => k * sw));
      const bm = (list, a, b, t) => beam(list, ...at(...a), ...at(...b), t);
      const glassWall = (u0, u1, v0, v1, w) => {
        for (const [a, b, ta, tb] of glassStrips(v0, v1)) quad(gpos, guv, at(u0, a, w), at(u1, a, w), at(u1, b, w), at(u0, b, w),
          [[u0 / LG.tileU, ta], [u1 / LG.tileU, ta], [u1 / LG.tileU, tb], [u0 / LG.tileU, tb]]);
      };
      // vetrata con i montanti in rilievo ogni 3 m (come le lastre della texture) e il traverso sopra le porte
      const curtain = (u0, u1, v1, w) => {
        glassWall(u0, u1, 0, v1, w);
        for (let u = Math.ceil(u0 / 3 + 0.01) * 3; u < u1 - 0.1; u += 3) bx(stl, u, v1 / 2, w + 0.1, 0.16, v1, 0.22);
        bx(stl, (u0 + u1) / 2, 3, w + 0.1, u1 - u0, 0.16, 0.22);
      };
      // piazzetta lastricata (da w0 a pd, larga pw) con il bordo, i paletti e due aiuole con gli alberi ai lati
      const plaza = (pw, w0, pd) => {
        bx(stn, 0, 0.04, (w0 + pd) / 2, pw, 0.08, pd - w0);
        quad(ppos, puv, at(-pw / 2, 0.085, w0), at(-pw / 2, 0.085, pd), at(pw / 2, 0.085, pd), at(pw / 2, 0.085, w0), [[-pw / 2, w0], [-pw / 2, pd], [pw / 2, pd], [pw / 2, w0]]);
        bx(fr, 0, 0.06, pd, pw, 0.1, 0.4);
        for (let u = -(pw - 2) / 2; u <= (pw - 2) / 2 + 0.01; u += 2.5) if (Math.abs(u) > 3) bx(drk, u, 0.5, pd - 0.6, 0.25, 1, 0.25);
        for (const k of [-1, 1]) {
          const u = k * (pw / 2 - 2.6), w = pd - 3.4;
          bx(stn, u, 0.4, w, 3.2, 0.8, 3.2);
          bx(drk, u, 0.82, w, 2.8, 0.06, 2.8);
          bm(drk, [u, 0.8, w], [u, 3.6, w], 0.32);
          boxAt(leaf, ...at(u, 4.6, w), R.map(c => c * 3.6), [0, 3.2, 0], N.map(c => c * 3.6));
          boxAt(leaf, ...at(u + 0.5, 5.9, w - 0.4), R.map(c => c * 2.6), [0, 2.4, 0], N.map(c => c * 2.6));
        }
      };
      // pannello con l'immagine (e la cornice scura dietro)
      const panel = (P, pm) => {
        quad(pm.pos, pm.uv, at(P.u0, P.v0, P.w), at(P.u1, P.v0, P.w), at(P.u1, P.v1, P.w), at(P.u0, P.v1, P.w), [[0, 0], [1, 0], [1, 1], [0, 1]]);
        bx(drk, (P.u0 + P.u1) / 2, (P.v0 + P.v1) / 2, P.w - 0.06, P.u1 - P.u0 + 0.4, P.v1 - P.v0 + 0.4, 0.08);
      };
      return { bx, bm, glassWall, curtain, plaza, panel };
    };
    if (ents.length) {
      const P0 = ents[0].g.panels[0], pm = panelMat((P0.u1 - P0.u0) / (P0.v1 - P0.v0));
      pm.pos = []; pm.uv = []; panels.push(pm);
      for (const e of ents) {
        const { W, H, g, at } = e, R = [e.rx, 0, e.rz], N = [e.nx, 0, e.nz], L = g.logo;
        const { bx, bm, glassWall, curtain, plaza, panel } = frameOf(at, R, N);
        // da (u, v, w) locali al mondo: x = u lungo R, y = v, z = w lungo N (per le forme estruse)
        const toWorld = (geo, w = 0) => geo.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(...R), new THREE.Vector3(0, 1, 0), new THREE.Vector3(...N)).setPosition(...at(0, 0, w)));
        for (const P of g.panels) panel(P, pm);
        // insegna che regge il logo: lastra del colore dell'ingresso col bordo LED, su due montanti
        if (L.base !== undefined) {
          const ps = L.s * 1.2;
          bx(plateFr, 0, L.v, L.w - 0.3, ps, ps, 0.4);
          for (const k of [-1, 1]) bx(plateFr, k * ps * 0.3, L.base + 0.25, L.w - 0.3, 0.4, 0.5, 0.3);
          for (const k of [-1, 1]) {
            bx(plateLed, 0, L.v + k * (ps / 2 - 0.2), L.w - 0.08, ps - 0.3, 0.12, 0.05);
            bx(plateLed, k * (ps / 2 - 0.2), L.v, L.w - 0.08, 0.12, ps - 0.3, 0.05);
          }
        }
        plaza(W + 16, 0, Math.min(g.depth + 10, e.pdMax));
        if (st.entrance === 'portal') {
          // portale: due grandi pilastri e l'architrave del colore dell'ingresso con le strisce LED, vetrata a tutta
          // altezza, pensilina chiara con il bordo colorato, i faretti e le colonnine, gradini, tornelli, due pennoni
          const cy = H * 0.42;
          curtain(-W / 2 + 1.2, W / 2 - 1.2, H - 2.4, 0.6);
          for (const k of [-1, 1]) {
            bx(fr, k * W / 2, H / 2, 2.5, 2.4, H, 5);
            bx(led, k * W / 2, (H - 2.4) / 2 + 0.3, 5.03, 0.35, H - 3.6, 0.06);
          }
          bx(fr, 0, H - 1.2, 2.8, W + 2.4, 2.4, 5.6);
          bx(led, 0, H - 2.2, 5.63, W + 2.4, 0.12, 0.06);
          bx(stn, 0, cy, 6, W + 1, 0.5, 9);
          bx(fr, 0, cy, 10.53, W + 1.1, 0.7, 0.12);
          for (let u = -W / 2 + 2; u <= W / 2 - 1.9; u += 3) for (const w of [4, 8]) bx(lmp, u, cy - 0.27, w, 0.6, 0.04, 0.6);
          for (const k of [-1, 1]) bm(stl, [k * W * 0.4, 0, 10], [k * W * 0.4, cy - 0.25, 10], 0.35);
          for (let i = 0; i < 3; i++) bx(stn, 0, (3 - i) * 0.09, 11 + i * 0.9, W + 1, (3 - i) * 0.18, 0.9);
          const n = Math.max(3, Math.floor((W - 4) / 2.6));
          for (let i = 0; i < n; i++) {
            const u = -W / 2 + 2 + (i + 0.5) * (W - 4) / n;
            bx(drk, u, 0.55, 8, 0.6, 1.1, 0.9);
            bx(stl, u + 0.5, 0.9, 8, 0.5, 0.06, 0.06);
          }
          for (const k of [-1, 1]) {
            const u = k * (W / 2 + 1.8);
            bm(stl, [u, 0, 12.5], [u, H + 7, 12.5], 0.25);
            bx(fr, u + k * 1.6, H + 5.6, 12.5, 3, 2, 0.06);
          }
        } else if (st.entrance === 'arch') {
          // arco monumentale in pietra su zoccolo, con l'archivolto in rilievo, la chiave di volta, le lesene agli angoli,
          // la cornice e l'attico del colore dell'ingresso (il logo sull'attico), il cancello in ferro e due lanterne
          const r = g.Wa / 2, pier = W / 2 - r, t = Math.min(0.8, pier * 0.12), pwl = Math.min(1.1, pier * 0.16);
          const shp = new THREE.Shape();
          shp.moveTo(-W / 2, 0); shp.lineTo(W / 2, 0); shp.lineTo(W / 2, H); shp.lineTo(-W / 2, H); shp.lineTo(-W / 2, 0);
          const hole = new THREE.Path();
          hole.moveTo(-r, 0); hole.lineTo(-r, g.hs); hole.absarc(0, g.hs, r, Math.PI, 0, true); hole.lineTo(r, 0); hole.lineTo(-r, 0);
          shp.holes.push(hole);
          extra.push(toWorld(new THREE.ExtrudeGeometry(shp, { depth: 4, bevelEnabled: false, curveSegments: 24 })));
          const av = new THREE.Shape();
          av.moveTo(-r - t, 0); av.lineTo(-r - t, g.hs); av.absarc(0, g.hs, r + t, Math.PI, 0, true); av.lineTo(r + t, 0);
          av.lineTo(r, 0); av.lineTo(r, g.hs); av.absarc(0, g.hs, r, 0, Math.PI, false); av.lineTo(-r, 0); av.lineTo(-r - t, 0);
          extra.push(toWorld(new THREE.ExtrudeGeometry(av, { depth: 0.25, bevelEnabled: false, curveSegments: 24 }), 4));
          bx(fr, 0, g.hs + r + t / 2, 4.2, 1.3, t + 1, 0.45);
          for (const k of [-1, 1]) {
            bx(stn, k * (r + (pier + 0.2) / 2), 0.7, 2.1, pier + 0.2, 1.4, 4.4);
            const u = k * (W / 2 - pwl / 2 - 0.05);
            bx(stn, u, (1.4 + H - 0.4) / 2, 4.15, pwl, H - 1.8, 0.3);
            bx(stn, u, H - 0.2, 4.2, pwl + 0.3, 0.4, 0.45);
          }
          bx(fr, 0, H + 0.25, 2, W + 0.8, 0.5, 4.8);
          bx(stn, 0, H + 0.5 + g.At / 2, 2.05, W * 0.86, g.At, 4.2);
          bx(fr, 0, H + 0.5 + g.At + 0.2, 2, W * 0.9, 0.4, 4.6);
          bx(drk, 0, (g.hs + r) / 2, 1.8, g.Wa, g.hs + r, 0.12);
          for (let u = -r + 0.3; u < r; u += 0.45) bm(stl, [u, 0, 1.95], [u, g.hs + Math.sqrt(Math.max(0, r * r - u * u)) - 0.1, 1.95], 0.07);
          for (const v of [1.2, g.hs * 0.6]) bx(stl, 0, v, 1.95, g.Wa - 0.2, 0.12, 0.1);
          for (const k of [-1, 1]) {
            const u = k * (W / 2 + 1.5);
            bm(stl, [u, 0, 7], [u, 4.6, 7], 0.22);
            lampAt(lmp, ...at(u, 5, 7), 0.8, 0.8);
          }
        } else if (st.entrance === 'canopy') {
          // pensilina a sbalzo: grande lastra inclinata (sopra del colore dell'ingresso, sotto chiara con i faretti) con il
          // frontale e la striscia LED, retta da due colonne a V; vetrata d'ingresso con le pinne, maxischermo appeso con
          // l'immagine; il logo sull'insegna in piedi verso il bordo davanti
          curtain(-W / 2, W / 2, H, 0.6);
          for (const k of [-1, 1]) bx(fr, k * W / 2, H / 2, 1, 0.8, H, 2);
          slab(fr, ...at(0, H + 0.3, 0), ...at(0, H + g.rise + 0.3, g.depth), e.rx, e.rz, W + 6, 0.6);
          slab(stn, ...at(0, H - 0.25, 0), ...at(0, H + g.rise - 0.25, g.depth), e.rx, e.rz, W + 6, 0.5);
          bx(fr, 0, H + g.rise + 0.05, g.depth + 0.1, W + 6, 1.3, 0.2);
          bx(led, 0, H + g.rise - 0.5, g.depth + 0.22, W + 6, 0.1, 0.04);
          const vy = (w) => H + g.rise * w / g.depth - 0.5;
          for (let u = -W / 2 - 1.5; u <= W / 2 + 1.6; u += 3.2) for (const w of [3, 6.5, 10, 13.5]) bx(lmp, u, vy(w) - 0.03, w, 0.7, 0.05, 0.7);
          for (const k of [-1, 1]) {
            const u = k * (W / 2 - 1);
            bm(stl, [u, 0, 10], [u - 2.4, vy(12), 12], 0.55);
            bm(stl, [u, 0, 10], [u + 2.4, vy(12), 12], 0.55);
          }
          const P = g.panels[0];
          bx(drk, 0, (P.v0 + P.v1) / 2, 7.95, P.u1 - P.u0 + 0.6, P.v1 - P.v0 + 0.6, 0.35);
          for (const k of [-1, 1]) bm(stl, [k * (P.u1 - 1), P.v1, 8], [k * (P.u1 - 1), vy(8), 8], 0.1);
        } else {
          // torri gemelle in pietra su zoccolo, con le feritoie, il tamburo, la cupola e il pennone in cima (come il vecchio
          // Wembley); ponte del colore dell'ingresso con la striscia LED, cancellata sotto, stendardi appesi
          for (const k of [-1, 1]) {
            const u = k * (W / 2 + g.TW / 2);
            bx(stn, u, 0.75, 3, g.TW + 0.8, 1.5, g.TW + 0.8);
            bx(stn, u, g.TH / 2, 3, g.TW, g.TH, g.TW);
            bx(fr, u, g.TH + 0.4, 3, g.TW + 0.6, 0.8, g.TW + 0.6);
            bx(stn, u, g.TH + 2, 3, g.TW * 0.78, 2.4, g.TW * 0.78);
            bx(fr, u, g.TH + 3.3, 3, g.TW * 0.86, 0.3, g.TW * 0.86);
            const dome = new THREE.SphereGeometry(g.TW * 0.38, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2);
            dome.translate(...at(u, g.TH + 3.45, 3));
            extra.push(dome);
            bm(stl, [u, g.TH + 3.45 + g.TW * 0.38, 3], [u, g.TH + 10, 3], 0.18);
            bx(fr, u + k * 1.3, g.TH + 9, 3, 2.6, 1.6, 0.06);
            for (let v = 3; v < g.TH - 2; v += 3) for (const w of [6.03, -0.03]) glassWall(u - 0.5, u + 0.5, v, v + 1.8, w);
          }
          bx(fr, 0, H + 1.6, 3, W, 3.2, 6);
          bx(stn, 0, H + 0.15, 3, W, 0.3, 6.1);
          bx(led, 0, H + 2.9, 6.03, W, 0.12, 0.06);
          bx(drk, 0, H / 2, 1.5, W, H, 0.12);
          for (let u = -W / 2 + 0.4; u < W / 2; u += 0.5) bm(stl, [u, 0, 1.6], [u, H, 1.6], 0.07);
          for (const P of g.panels) for (const u of [P.u0 + 0.3, P.u1 - 0.3]) bm(stl, [u, P.v1, 5.6], [u, H, 5.6], 0.06);
        }
      }
    }
    if (velo) {
      // ingresso del Vélodrome sotto la fascia che sale al centro della curva: in basso l'atrio vetrato con le porte,
      // sopra le lamelle d'alluminio fino alla fascia (col soffitto), la pensilina a sbalzo del colore dell'ingresso con
      // i faretti, i tiranti e la striscia LED, i due schermi con l'immagine personale, il podio con i gradini e i
      // tornelli, la striscia LED sul bordo della fascia e davanti la piazzetta con i pennoni
      const { V, ent, back, outer, bb, nrm } = velo, b0 = V.base, GL = 6;
      const LT = louvreTexture(), lMap = new THREE.CanvasTexture(LT.canvas), lNrm = new THREE.CanvasTexture(LT.normal);
      for (const t of [lMap, lNrm]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; }
      lMap.colorSpace = THREE.SRGBColorSpace;
      const louMat = new THREE.MeshStandardMaterial({ map: lMap, normalMap: lNrm, roughness: 0.35, metalness: 0.45, side: THREE.DoubleSide });
      own.push(lMap, lNrm, louMat);
      const lpos = [], luv = [], cpos = [];
      // pezzo dritto tra due punti del portale, spostato verso fuori di off: lungo il tratto, alto sv, profondo sw
      const segBox = (list, i, j, off, v, sv, sw) => {
        const [x0, z0] = back[i], [x1, z1] = back[j], len = Math.hypot(x1 - x0, z1 - z0) || 1, ax = (x1 - x0) / len, az = (z1 - z0) / len;
        const nx = (nrm[i][0] + nrm[j][0]) / 2, nz = (nrm[i][1] + nrm[j][1]) / 2;
        boxAt(list, (x0 + x1) / 2 + nx * off, v, (z0 + z1) / 2 + nz * off, [ax * (len + 0.08), 0, az * (len + 0.08)], [0, sv, 0], [-az * sw, 0, ax * sw]);
      };
      let u = 0;
      for (let k = 0; k < ent.length - 1; k++) {
        const i = ent[k], j = ent[k + 1], [x0, z0] = back[i], [x1, z1] = back[j], len = Math.hypot(x1 - x0, z1 - z0);
        const t0 = bb[i] - 0.2, t1 = bb[j] - 0.2, U = (a) => a / LG.tileU;
        for (const [a, b, ta, tb] of glassStrips(0, GL)) quad(gpos, guv, [x0, b0 + a, z0], [x1, b0 + a, z1], [x1, b0 + b, z1], [x0, b0 + b, z0], [[U(u), ta], [U(u + len), ta], [U(u + len), tb], [U(u), tb]]);
        quad(lpos, luv, [x0, b0 + GL, z0], [x1, b0 + GL, z1], [x1, t1, z1], [x0, t0, z0],
          [[u / LT.tileU, 0], [(u + len) / LT.tileU, 0], [(u + len) / LT.tileU, (t1 - b0 - GL) / LT.tileV], [u / LT.tileU, (t0 - b0 - GL) / LT.tileV]]);
        const [ox0, oz0] = outer[i], [ox1, oz1] = outer[j];
        cpos.push(x0, t0, z0, ox0, t0, oz0, ox1, t1, oz1, x0, t0, z0, ox1, t1, oz1, x1, t1, z1);
        // montanti della vetrata e delle lamelle, traverso sopra le porte
        beam(stl, x0, b0, z0, x0, t0, z0, 0.18);
        beam(stl, x0, b0 + 3, z0, x1, b0 + 3, z1, 0.14);
        // pensilina: lastra colorata, faretti sotto, striscia LED sul bordo davanti, tiranti verso le lamelle
        segBox(fr, i, j, 2.6, b0 + GL + 0.35, 0.7, 5.2);
        segBox(led, i, j, 5.22, b0 + GL + 0.08, 0.12, 0.06);
        for (const off of [1.6, 3.9]) segBox(lmp, i, j, off, b0 + GL - 0.02, 0.04, 0.6);
        if (k % 2 === 0) {
          const nx = nrm[i][0], nz = nrm[i][1];
          beam(stl, x0 + nx * 4.9, b0 + GL + 0.7, z0 + nz * 4.9, x0 + nx * 0.2, b0 + GL + 5.5, z0 + nz * 0.2, 0.09);
        }
        // striscia LED sul bordo basso della fascia
        beam(led, ox0, bb[i] - 0.12, oz0, ox1, bb[j] - 0.12, oz1, 0.16);
        u += len;
      }
      const last = ent[ent.length - 1];
      beam(stl, ...[back[last][0], b0, back[last][1]], back[last][0], bb[last] - 0.2, back[last][1], 0.18);
      for (const [pos, uv, mat] of [[lpos, luv, louMat], [cpos, null, dark]]) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g.computeVertexNormals();
        const m = new THREE.Mesh(g, mat);
        m.receiveShadow = true;
        group.add(m); own.push(g);
      }
      // schermi con l'immagine personale, sopra la pensilina davanti alle lamelle
      const top = Math.min(...ent.map(i => bb[i])) - 1.5, y0 = b0 + GL + 1.8, Hs = Math.min(9, top - y0);
      if (Hs > 3) {
        const pmV = panelMat(6.4 / Hs);
        pmV.pos = []; pmV.uv = []; panels.push(pmV);
        for (const f of [0.28, 0.72]) {
          const c = ent[Math.round(f * (ent.length - 1))], [x, z] = back[c], [nx, nz] = nrm[c], tx = -nz, tz = nx, w = 3.2;
          const px = x + nx * 0.8, pz = z + nz * 0.8, y1 = y0 + Hs;
          quad(pmV.pos, pmV.uv, [px - tx * w, y0, pz - tz * w], [px + tx * w, y0, pz + tz * w], [px + tx * w, y1, pz + tz * w], [px - tx * w, y1, pz - tz * w], [[1, 0], [0, 0], [0, 1], [1, 1]]);
          boxAt(drk, px - nx * 0.08, (y0 + y1) / 2, pz - nz * 0.08, [tx * 6.9, 0, tz * 6.9], [0, Hs + 0.5, 0], [nx * 0.12, 0, nz * 0.12]);
          beam(stl, px - nx * 0.1, y1 + 0.2, pz - nz * 0.1, x + nx * 0.05, top + 1.2, z + nz * 0.05, 0.08);
        }
      }
      // davanti, in un riferimento dritto al centro del portale: podio con i gradini e i tornelli, piazzetta, pennoni
      const c = ent[Math.floor(ent.length / 2)], [ox, oz] = back[c], N = [nrm[c][0], 0, nrm[c][1]], R = [N[2], 0, -N[0]];
      const at = (u, v, w) => [ox + R[0] * u + N[0] * w, v + b0, oz + R[2] * u + N[2] * w];
      const { bx, bm, plaza } = frameOf(at, R, N);
      const wE = Math.hypot(outer[c][0] - ox, outer[c][1] - oz) + 0.7, PW = V.ENTRY_W + 16;
      bx(stn, 0, 0.18, 2.1, V.ENTRY_W - 2, 0.36, 6.2);
      bx(stn, 0, 0.12, 5.65, V.ENTRY_W - 2, 0.24, 0.9);
      bx(stn, 0, 0.06, 6.55, V.ENTRY_W - 2, 0.12, 0.9);
      for (let uu = -9; uu <= 9.01; uu += 2) { bx(drk, uu, 0.9, 3.4, 0.6, 1.1, 0.9); bx(stl, uu + 0.5, 1.25, 3.4, 0.5, 0.06, 0.06); }
      const pd = Math.min(wE + 16, st.facade === 'esplanade' ? esplanadeW(st) - 2 : Infinity);
      plaza(PW, 0, pd);
      for (const k of [-1, 1]) {
        const uu = k * (PW / 2 - 6.5);
        bm(stl, [uu, 0, pd - 2], [uu, 14, pd - 2], 0.25);
        bx(fr, uu + k * 1.6, 12.6, pd - 2, 3, 2, 0.06);
      }
    }
    const instL = (mat, list, geo = box, into = group) => {
      if (!list.length) return;
      const m = new THREE.InstancedMesh(geo, mat, list.length / 16);
      m.instanceMatrix.array.set(list); m.instanceMatrix.needsUpdate = true;
      m.frustumCulled = false; m.castShadow = m.receiveShadow = true;
      into.add(m); own.push(m);
    };
    instL(frameMat, fr); instL(stoneMat, stn); instL(dark, drk); instL(steel, stl); instL(lamp, lmp); instL(ledMat, led); instL(leafMat, leaf, ico);
    // l'insegna si vede solo se c'è il logo da metterci sopra (setLogo)
    const plates = new THREE.Group();
    plates.visible = false;
    instL(frameMat, plateFr, box, plates); instL(ledMat, plateLed, box, plates);
    group.add(plates);
    for (const eg of extra) { const m = new THREE.Mesh(eg, stoneMat); m.castShadow = m.receiveShadow = true; group.add(m); own.push(eg); }
    for (const [pos, uv, mat] of [[gpos, guv, entGlass], [ppos, puv, paveMat], ...panels.map(pm => [pm.pos, pm.uv, pm.mat])]) {
      if (!pos.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat);
      m.receiveShadow = true;
      group.add(m); own.push(g);
    }
    entrance = { frameMat, stoneMat, ledMat, paveMat, plates, panels };
  }
  if (bandPos.length) {
    // fasce orizzontali dei piani sulle vetrate
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(bandPos, 3));
    g.setIndex(bandIdx[0]);
    g.computeVertexNormals();
    group.add(new THREE.Mesh(g, structMat));
    own.push(g);
  }
  if (glowPos.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(glowPos, 3));
    g.setIndex(glowIdx.flat());
    g.computeVertexNormals();
    group.add(new THREE.Mesh(g, glowMat));
    own.push(g);
  }
  inst(stoneDark, towerCores, cylinder);
  inst(stoneLight, towerCaps, cylinder);
  inst(steel, drums, cylinder);
  for (const [surf, mat] of [[ramps, stoneLight], [wedges, girderMat]]) {
    const g = surf.geometry(THREE);
    if (!g) continue;
    const m = new THREE.Mesh(g, mat);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    own.push(g);
  }
  inst(girderMat, girderBeams);
  inst([steel, steel, steel, steel, lamp, steel], lamps); // la faccia +z del proiettore è quella accesa

  // Anfield, Main Stand: da un'estremità (a sinistra guardando da fuori) il bordo esterno del tetto parte all'altezza del
  // muro e sale in diagonale fino alla sua altezza piena, poi corre parallelo al muro; in mezzo la galleria vetrata
  // scura (che lì si assottiglia fino a sparire). Si piega tutto quello che sta sopra il muro di quella tribuna.
  if (st.roof === 'anfield') {
    const mr = roofRuns.find(r => standsRoofOf(shape, st, r).main);
    if (mr) {
      const R = standsRoofOf(shape, st, mr), sz = Math.sign(mr.pts.find(q => onLongSide(q)).z) || 1, H0 = wallTopOf(mr);
      const HG0 = st.facade === 'brick' ? Math.max(cladPodium(H0, st) + 8, H0 - 9) : H0;
      // la salita sta tutta nello spigolo: l'angolo della Main Stand è un piccolo lato in più, a 45° (come un esagono)
      // il tetto arriva fin oltre i blocchi d'angolo; in pianta il suo bordo è parallelo al muro smussato (davanti, lato a
      // 45°, fianco) e la salita va dal fianco (basso, sopra i mattoni) lungo il lato smussato fino al davanti
      const o0 = runOuter(mr), T0 = CLAD_PODIUM_W, Cb = 9, vMax = R.dOut - o0, g = Math.max(1, vMax - T0), cLine = 2 * T0 - Cb + g * Math.SQRT2;
      const xE = shape.a + o0 + ANF_END, CH = ANF_CHAMFER, ramp = Math.max(4, ANF_END - (cLine - vMax)), Efull = R.h(R.dOut), Eend = HG0 + 6; // (sul fianco il tetto resta staccato dal muro: in mezzo il sotto scuro)
      // la parte verso il campo (fino alla grande trave reticolare, compresa) resta dritta: scende solo quella verso fuori
      const d0 = R.dIn + 0.6, dT = d0 + (R.dOut - 0.5 - d0) * 0.3 + 3.1;
      const yLo = HG0, yHi = R.h(R.dIn) - 2, cl = (v) => Math.min(1, Math.max(0, v));
      const delta = (x, y, z) => {
        const d = z * sz - shape.b;
        if (d < dT || y <= yLo) return 0;
        // la salita parte dal fianco, dal suo capo verso il campo (subito fuori dalla trave reticolare), corre lungo il
        // fianco e il lato smussato e arriva all'altezza piena dove comincia il davanti: p = strada fatta lungo il bordo
        const u = x * sz + xE, v = d - dT, Ltot = (R.dOut - dT) + ramp;
        if (u >= Ltot) return 0;
        const t = cl((v + Math.max(0, u)) / Ltot), E = Eend + (Efull - Eend) * t;
        const w = cl((d - dT) / 7), ws = w * w * (3 - 2 * w); // dalla trave reticolare (dritta) il tetto scende morbido
        return (E - Efull) * ws * cl((y - yLo) / (yHi - yLo));
      };
      const e = 0.05;
      warpGroup(group, { at: (x, y, z) => {
        const dy = delta(x, y, z);
        if (!dy) return [0, 0, 0, 0];
        return [dy, (delta(x + e, y, z) - delta(x - e, y, z)) / (2 * e), (delta(x, y + e, z) - delta(x, y - e, z)) / (2 * e), (delta(x, y, z + e) - delta(x, y, z - e)) / (2 * e)];
      } }, null);
      // spigoli smussati: oltre il muro (galleria, sporgenza del tetto, testate) la profondità si riduce verso le due
      // estremità, così il bordo esterno in pianta gira l'angolo con un lato a 45°
      const oW = runOuter(mr) + 1.6, PHs = cladPodium(H0, st) + 1.2;
      const squeeze = (x, y, z) => {
        const d = z * sz - shape.b, u = Math.abs(x) - (shape.a + o0), vW = oW - o0;
        if (d <= oW || y < PHs) return z;
        const V = Math.min(vMax + 0.4, cLine - u);
        if (V >= vMax + 0.4) return z;
        const f = Math.max(0.05, (V - vW) / (vMax + 0.4 - vW));
        return sz * (shape.b + oW + (d - oW) * f);
      };
      group.traverse(o => {
        if (o.userData.noSq) return;
        if (o.isInstancedMesh) {
          const a = o.instanceMatrix.array;
          for (let i = 0; i < o.count; i++) {
            const b = i * 16;
            let L = -1, m = 0;
            for (let c = 0; c < 3; c++) { const l = Math.hypot(a[b + c * 4], a[b + c * 4 + 1], a[b + c * 4 + 2]); if (l > L) { L = l; m = c; } }
            const cx = a[b + 12], cy = a[b + 13], cz = a[b + 14], vx = a[b + m * 4] / 2, vy = a[b + m * 4 + 1] / 2, vz = a[b + m * 4 + 2] / 2;
            const z1 = squeeze(cx - vx, cy - vy, cz - vz), z2 = squeeze(cx + vx, cy + vy, cz + vz);
            if (z1 === cz - vz && z2 === cz + vz) continue;
            a[b + m * 4 + 2] = z2 - z1; a[b + 14] = (z1 + z2) / 2;
          }
          o.instanceMatrix.needsUpdate = true;
        } else if (o.isMesh && o.geometry) {
          const P = o.geometry.getAttribute('position');
          if (!P || o.geometry.userData.sq) return;
          o.geometry.userData.sq = true;
          let ch = false;
          for (let i = 0; i < P.count; i++) { const z = P.getZ(i), z2 = squeeze(P.getX(i), P.getY(i), z); if (z2 !== z) { P.setZ(i, z2); ch = true; } }
          if (ch) { P.needsUpdate = true; o.geometry.computeVertexNormals(); o.geometry.computeBoundingSphere(); o.geometry.computeBoundingBox(); }
        }
      });
    }
  }
  return { group, steel, deckMat, shellMat, lamp, accent, dark, girder: girderMat, spots, screen, roofDecor, glow: glowMat, nightGlow, repaint, tints, badge, wallMat, panelSkinMat, stoneLight, stoneDark, tentGlass, entrance, lawn, roofType: st.roof, towersAt, shellClear, cubePanel, cubeDiscs };
}

/* --------------------------------------------------------------- scena */
/** Costruisce lo stadio (geometria): i colori si applicano poi con recolor(). */
function buildStadium(L, st) {
  const { THREE } = L;
  const shape = shapeOf(st);
  const group = new THREE.Group();
  // coperture (una per tipo, se si mescolano settore per settore) e ondulazione
  const parts = roofParts(st), W = roofWarpOf(shape, st), rampOf = (t) => (WARP_WIDE.includes(t) ? 10 : 1.6);
  const reach = parts.map(p => reachOf(shape, p)).reduce((m, r) => ({ d: Math.max(m.d, r.d), h: Math.max(m.h, r.h), x: Math.max(m.x, r.x), z: Math.max(m.z, r.z) }));
  if (W) reach.h += W.A;
  const ext = { x: Math.max(shape.a + reach.d + 2, reach.x), z: Math.max(shape.b + reach.d + 2, reach.z) };
  const own = []; // geometrie, materiali e texture da liberare
  const detail = new THREE.CanvasTexture(grassDetailCanvas());
  detail.wrapS = detail.wrapT = THREE.RepeatWrapping;
  own.push(detail);

  // spalti
  const mats = [0, 1, 2].map(() => new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }));
  // palchi: vetri scuri con le luci accese dentro
  mats.push(new THREE.MeshStandardMaterial({ color: 0x27313d, roughness: 0.2, metalness: 0.3, emissive: 0xffe2b0, emissiveIntensity: 0.12, side: THREE.DoubleSide }));
  // cemento vero (macchie, colature, grana) su parapetti, gradoni e muri, in coordinate del mondo
  const standTex = new THREE.CanvasTexture(stoneTexture().canvas);
  standTex.wrapS = standTex.wrapT = THREE.RepeatWrapping; standTex.anisotropy = 4;
  for (const m of [mats[M_PARAPET], mats[M_STEPS], mats[M_STRUCT]]) triplanar(m, standTex, 0.22);
  own.push(standTex);
  const stands = new THREE.Mesh(standsGeometry(THREE, shape, ['struts', 'stairs', 'arena'].includes(st.facade), st.boxes), mats);
  stands.castShadow = stands.receiveShadow = true;
  // con la copertura ondulata l'anello più alto segue l'onda (anche scalette e vomitori, più sotto)
  const standRamp = rampOf(parts[0].roof);
  if (W) warpGroup(stands, W, standRamp);
  group.add(stands);
  own.push(stands.geometry, ...mats);

  // seggiolini
  const seats = seatsOf(st);
  const seatMat = new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide });
  const seatMesh = new THREE.InstancedMesh(seatGeometry(THREE), seatMat, Math.max(1, seats.count));
  seatMesh.count = seats.count;
  seatMesh.instanceMatrix.array.set(seats.matrices);
  if (W) {
    // i seggiolini salgono con il gradone, sempre dritti
    const a = seatMesh.instanceMatrix.array;
    for (let i = 0; i < seats.count; i++) { const b = i * 16; a[b + 13] += W.at(a[b + 12], a[b + 13], a[b + 14], standRamp)[0]; }
  }
  seatMesh.instanceMatrix.needsUpdate = true;
  seatMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, seats.count) * 3), 3);
  seatMesh.frustumCulled = false;
  seatMesh.receiveShadow = true;
  group.add(seatMesh);
  own.push(seatMesh.geometry, seatMat);

  // scalette: una lastra del colore scelto su ogni corridoio, dal basso alla cima di ogni anello
  const aisleMat = new THREE.MeshStandardMaterial({ roughness: 0.85 }), aisleBox = new THREE.BoxGeometry(1, 1, 1), aisles = [];
  for (const run of shape.runs) {
    const cum = runLengths(run), total = cum[cum.length - 1], count = Math.max(1, Math.round(total / AISLE_EVERY));
    const at = Array.from({ length: run.closed ? count : count + 1 }, (_, k) => k * total / count);
    for (const t of run.tiers) {
      for (const u of at) {
        const uu = Math.min(u, total - 0.01), [x0, z0] = pointAt(run, cum, uu, t.D + 0.4), [x1, z1] = pointAt(run, cum, uu, t.back - 0.1);
        const [tx, tz] = tangentAt(run, cum, uu, t.D);
        slab(aisles, x0, t.H + 0.04, z0, x1, t.top + t.R * 0.5 + 0.04, z1, tx, tz, AISLE_HALF * 1.6, 0.12);
        // file in più dell'ultimo anello: la scaletta continua, più ripida
        if (run.E && t === run.tiers[run.tiers.length - 1]) {
          const k = Math.max(0, cum.findIndex(c => c > uu) - 1), e = Math.floor(Math.min(run.ext[k], run.ext[(k + 1) % run.pts.length]));
          if (e > 0) {
            const [x2, z2] = pointAt(run, cum, uu, t.back + e * TREAD - 0.1);
            slab(aisles, x1, t.top + t.R * 0.5 + 0.04, z1, x2, t.top + e * t.Rx + t.Rx * 0.5 + 0.04, z2, tx, tz, AISLE_HALF * 1.6, 0.12);
          }
        }
      }
    }
  }
  if (aisles.length) {
    const m = new THREE.InstancedMesh(aisleBox, aisleMat, aisles.length / 16);
    m.instanceMatrix.array.set(aisles);
    if (W) warpGroup(m, W, standRamp);
    m.instanceMatrix.needsUpdate = true;
    m.frustumCulled = false;
    m.receiveShadow = true;
    group.add(m);
    own.push(m);
  }
  own.push(aisleMat, aisleBox);

  // vomitori: apertura scura che scende negli spalti, muretti ai lati e parapetto davanti, del colore dei parapetti
  if (st.vomitories) {
    const holes = [], walls = [];
    for (const run of shape.runs) {
      const cum = runLengths(run), total = cum[cum.length - 1], count = Math.max(1, Math.round(total / AISLE_EVERY));
      for (const t of run.tiers) {
        const vr = vomRows(t);
        if (!vr) continue;
        for (const u of vomitoryUs(run, total, count)) {
          const d0 = t.D + vr[0] * TREAD + 0.1, d1 = t.D + vr[1] * TREAD - 0.1, y0 = t.H + vr[0] * t.R, y1 = t.H + (vr[1] - 1) * t.R;
          const [x0, z0] = pointAt(run, cum, u, d0), [x1, z1] = pointAt(run, cum, u, d1), [tx, tz] = tangentAt(run, cum, u, d0);
          slab(holes, x0, y0 - 0.2, z0, x1, y1 + 0.1, z1, tx, tz, VOM_HALF * 2 - 0.2, 0.25);
          for (const sg of [-1, 1]) {
            const ox = tx * sg * (VOM_HALF - 0.1), oz = tz * sg * (VOM_HALF - 0.1);
            slab(walls, x0 + ox, y0 + 0.3, z0 + oz, x1 + ox, y1 + 0.6, z1 + oz, tx, tz, 0.25, 1.3);
          }
          const nx = (x1 - x0) / (Math.hypot(x1 - x0, z1 - z0) || 1), nz = (z1 - z0) / (Math.hypot(x1 - x0, z1 - z0) || 1);
          slab(walls, x0 - tx * VOM_HALF, y0 + 0.75, z0 - tz * VOM_HALF, x0 + tx * VOM_HALF, y0 + 0.75, z0 + tz * VOM_HALF, nx, nz, 0.25, 1.1);
        }
      }
    }
    const holeMat = new THREE.MeshStandardMaterial({ color: 0x15181d, roughness: 0.95 });
    own.push(holeMat);
    for (const [list, mat] of [[holes, holeMat], [walls, mats[M_PARAPET]]]) {
      if (!list.length) continue;
      const m = new THREE.InstancedMesh(aisleBox, mat, list.length / 16);
      m.instanceMatrix.array.set(list);
      if (W) warpGroup(m, W, standRamp);
      m.instanceMatrix.needsUpdate = true;
      m.frustumCulled = false;
      m.castShadow = m.receiveShadow = true;
      group.add(m);
      own.push(m);
    }
  }

  // pavimenti: piazzale fuori (anche sotto gli spalti), pavimento dentro intorno al campo, pista con le corsie; texture
  // vere in metri, tinte col colore scelto (si cambiano senza ricostruire lo stadio)
  const floorMaps = new Map(), floorMap = (kind) => {
    if (!floorMaps.has(kind)) {
      const T = floorTexture(kind), a = new THREE.CanvasTexture(T.canvas), b = new THREE.CanvasTexture(T.normal);
      for (const t of [a, b]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
      a.colorSpace = THREE.SRGBColorSpace;
      for (const t of [a, b]) t.repeat.set(1 / T.tileU, 1 / T.tileV);
      floorMaps.set(kind, { map: a, normalMap: b, tile: T.tileU });
      own.push(a, b);
    }
    return floorMaps.get(kind);
  };
  const ringAt = (d) => shape.path.map(p => [p.x + p.mx * d, p.z + p.mz * d]);
  // UV in metri (tile 1): la ripetizione della texture si regola con repeat
  const groundMat = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  // sotto l'involucro a cuscini con la spianata il piazzale è tondo come la spianata
  const roundGround = st.roof === 'shell' && st.facade === 'esplanade';
  const ground = new THREE.Mesh(floorGeometry(THREE, roundGround ? shellOf(shape, st).rowAt(shape.outer + esplanadeW(st) + 6) : ringAt(reach.d), 0, 1), groundMat);
  ground.receiveShadow = true;
  const innerMat = new THREE.MeshStandardMaterial({ roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -0.5, polygonOffsetUnits: -0.5 });
  const inner = new THREE.Mesh(floorGeometry(THREE, ringAt(0.05), 0.012, 1), innerMat);
  inner.receiveShadow = true;
  group.add(ground, inner);
  own.push(ground.geometry, groundMat, inner.geometry, innerMat);
  let trackMat = null, lineMat = null;
  if (st.track) {
    const outerR = TRACK.r + TRACK.lanes * TRACK.lane;
    trackMat = new THREE.MeshStandardMaterial({ roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    lineMat = new THREE.MeshStandardMaterial({ roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -1.5 });
    const tg = trackRing(THREE, TRACK.r - 0.3, outerR + 0.6, 360, 0.025, 1), trk = new THREE.Mesh(tg, trackMat);
    trk.receiveShadow = true;
    const lpos = [], lidx = [];
    for (let k = 0; k <= TRACK.lanes; k++) {
      const g = trackRing(THREE, TRACK.r + k * TRACK.lane - 0.025, TRACK.r + k * TRACK.lane + 0.025, 360, 0.03, 1);
      const b = lpos.length / 3;
      lpos.push(...g.getAttribute('position').array);
      lidx.push(...Array.from(g.getIndex().array, i => i + b));
      g.dispose();
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lpos, 3));
    lg.setIndex(lidx);
    lg.computeVertexNormals();
    const lines = new THREE.Mesh(lg, lineMat);
    lines.receiveShadow = true;
    group.add(trk, lines);
    own.push(tg, trackMat, lg, lineMat);
  }
  /** Mette la texture del tipo scelto, con le ripetizioni giuste (UV in metri), e il colore. */
  const setFloor = (mat, kind, color, scale = 1) => {
    const f = floorMap(kind);
    if (mat.map !== f.map) { mat.map = f.map; mat.normalMap = f.normalMap; mat.needsUpdate = true; }
    mat.color.set(color);
    mat.normalScale.set(scale, scale);
  };

  // campo
  const pitchCanvas = document.createElement('canvas');
  pitchCanvas.width = 2048; pitchCanvas.height = Math.round(2048 * (PITCH.w + PITCH_PAD * 2) / (PITCH.l + PITCH_PAD * 2));
  const pitchTex = new THREE.CanvasTexture(pitchCanvas);
  pitchTex.colorSpace = THREE.SRGBColorSpace;
  const pitchGeo = new THREE.PlaneGeometry(PITCH.l + PITCH_PAD * 2, PITCH.w + PITCH_PAD * 2).rotateX(-Math.PI / 2);
  const pitchMat = new THREE.MeshStandardMaterial({ map: pitchTex, alphaTest: 0.5, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  addDetail(THREE, pitchMat, detail, new THREE.Vector2((PITCH.l + PITCH_PAD * 2) / 2.5, (PITCH.w + PITCH_PAD * 2) / 2.5), 0.32);
  const pitch = new THREE.Mesh(pitchGeo, pitchMat);
  pitch.position.y = 0.05;
  pitch.receiveShadow = true;
  group.add(pitch);
  own.push(pitchGeo, pitchMat, pitchTex);

  // porte
  const goalMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 });
  const post = new THREE.BoxGeometry(0.12, 2.44, 0.12), bar = new THREE.BoxGeometry(0.12, 0.12, 7.44);
  own.push(goalMat, post, bar);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) { const m = new THREE.Mesh(post, goalMat); m.position.set(sx * PITCH.l / 2, 1.22, sz * 3.72); m.castShadow = true; group.add(m); }
    const m = new THREE.Mesh(bar, goalMat); m.position.set(sx * PITCH.l / 2, 2.44, 0); m.castShadow = true; group.add(m);
  }
  // reti: tetto piatto per 1 m dietro la traversa, poi scendono fino a terra a 2 m dalla linea; ai lati i due fianchi
  let netCanvas = null, netTex = null, netKey = '';
  {
    netCanvas = document.createElement('canvas');
    netCanvas.width = netCanvas.height = 128; // un metro di rete
    paintNet(netCanvas, st.netPattern, st.colors.net, st.colors.net2);
    netTex = new THREE.CanvasTexture(netCanvas);
    netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping; netTex.anisotropy = 8; netTex.colorSpace = THREE.SRGBColorSpace;
    const netMat = new THREE.MeshStandardMaterial({ map: netTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.8 });
    const H = 2.44, w = 3.66, Dt = 1.0, D = 2.0, x0 = PITCH.l / 2 + 0.06, back = Math.hypot(D - Dt, H);
    const pos = [], uv = [], idx = [];
    const quad = (pts, uvs) => {
      const k = pos.length / 3;
      pts.forEach(p => pos.push(...p)); uvs.forEach(u => uv.push(...u));
      idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    };
    for (const sx of [-1, 1]) {
      const X = (d) => sx * (x0 + d);
      quad([[X(0), H, -w], [X(0), H, w], [X(Dt), H, w], [X(Dt), H, -w]], [[0, -w], [0, w], [Dt, w], [Dt, -w]]);           // tetto
      quad([[X(Dt), H, -w], [X(Dt), H, w], [X(D), 0, w], [X(D), 0, -w]], [[-w, back], [w, back], [w, 0], [-w, 0]]);      // dietro
      for (const sz of [-1, 1]) quad([[X(0), 0, sz * w], [X(0), H, sz * w], [X(Dt), H, sz * w], [X(D), 0, sz * w]], [[0, 0], [0, H], [Dt, H], [D, 0]]); // fianchi
      // sostegni dietro (tubi bianchi sottili)
      for (const sz of [-1, 1]) {
        const tube = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1), goalMat);
        tube.scale.z = back; tube.position.set(X((Dt + D) / 2), H / 2, sz * w);
        tube.lookAt(X(D), 0, sz * w);
        group.add(tube); own.push(tube.geometry);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const net = new THREE.Mesh(g, netMat);
    net.renderOrder = 2;
    group.add(net);
    own.push(netTex, netMat, g);
  }

  // cartelloni LED a bordo campo e, volendo, sul fronte degli anelli più alti: una tela con il nome che si ripete
  let adsCanvas = null, adsTex = null, adsMat = null;
  if (st.adBoards !== 'none') {
    const AD_TILE = 24; // metri coperti da una ripetizione della tela
    adsCanvas = document.createElement('canvas'); adsCanvas.width = 2048; adsCanvas.height = 96;
    adsTex = new THREE.CanvasTexture(adsCanvas);
    adsTex.wrapS = THREE.RepeatWrapping; adsTex.colorSpace = THREE.SRGBColorSpace; adsTex.anisotropy = 8;
    adsMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffffff, emissiveMap: adsTex, emissiveIntensity: 0.85, roughness: 0.4, side: THREE.DoubleSide });
    const backMat = new THREE.MeshStandardMaterial({ color: 0x1b1e23, roughness: 0.7 });
    own.push(adsTex, adsMat, backMat);
    const pos = [], uv = [], idx = [];
    const quad = (a, b, c, d, u0, u1) => {
      const k = pos.length / 3;
      pos.push(...a, ...b, ...c, ...d); uv.push(u0, 0, u1, 0, u1, 1, u0, 1);
      idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    };
    // bordo campo: lati lunghi e dietro le porte, alti 0,95 m e appena inclinati all'indietro
    const L2 = PITCH.l / 2, W2 = PITCH.w / 2, sideZ = W2 + (st.track ? 1.8 : 4.2), endX = L2 + 5, Hb = 0.95, lean = 0.15;
    const segs = [[[-L2 - 2, sideZ], [L2 + 2, sideZ], [0, 1]], [[L2 + 2, -sideZ], [-L2 - 2, -sideZ], [0, -1]],
      [[endX, sideZ - 3], [endX, -sideZ + 3], [1, 0]], [[-endX, -sideZ + 3], [-endX, sideZ - 3], [-1, 0]]];
    for (const [[x0, z0], [x1, z1], [nx, nz]] of segs) {
      const len = Math.hypot(x1 - x0, z1 - z0);
      quad([x0, 0.05, z0], [x1, 0.05, z1], [x1 + nx * lean, Hb, z1 + nz * lean], [x0 + nx * lean, Hb, z0 + nz * lean], 0, len / AD_TILE);
      const back = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), backMat);
      back.scale.set(Math.abs(x1 - x0) || 0.3, Hb, Math.abs(z1 - z0) || 0.3);
      back.position.set((x0 + x1) / 2 + nx * 0.25, Hb / 2, (z0 + z1) / 2 + nz * 0.25);
      back.castShadow = true;
      group.add(back);
      own.push(back.geometry);
    }
    if (st.adBoards === 'both') {
      // fascia LED sul parapetto davanti agli anelli più alti
      for (const run of shape.runs) {
        const P = run.closed ? [...run.pts, run.pts[0]] : run.pts;
        for (const t of run.tiers) {
          if (t.i === 0) continue;
          const d = t.D - 0.03, y0 = t.H - 1.35, y1 = t.H - 0.35;
          let u = 0;
          for (let i = 0; i < P.length - 1; i++) {
            const a = [P[i].x + P[i].mx * d, P[i].z + P[i].mz * d], b = [P[i + 1].x + P[i + 1].mx * d, P[i + 1].z + P[i + 1].mz * d];
            const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
            if (l < 1e-6) continue;
            quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], u / AD_TILE, (u + l) / AD_TILE);
            u += l;
          }
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    group.add(new THREE.Mesh(g, adsMat));
    own.push(g);
  }

  // copertura, fari ed esterno; di notte si accendono i proiettori e le luci sul campo
  const outside = buildExterior(THREE, shape, parts[0], mats[M_STRUCT], mats[M_PARAPET], own);
  const exts = [outside, ...parts.slice(1).map(p => buildExterior(THREE, shape, p, mats[M_STRUCT], mats[M_PARAPET], own, true))];
  for (const e of exts) {
    if (W) warpGroup(e.group, W, rampOf(e.roofType), outside.towersAt);
    group.add(e.group);
  }
  const still = (x, z) => outside.towersAt.some(([fx, fz]) => Math.hypot(x - fx, z - fz) < 9);
  const lightSpots = exts.flatMap(e => e.spots.map(([x, y, z]) => [x, y + (W && !still(x, z) ? W.at(x, y, z, rampOf(e.roofType))[0] : 0), z]));
  const nightLights = lightSpots.map(([x, y, z]) => {
    const l = new THREE.SpotLight(0xfff6e6, 1.1, 0, Math.PI / 3.2, 0.7, 0);
    l.position.set(x, y, z);
    l.visible = false;
    group.add(l, l.target);
    return l;
  });

  // arco sopra lo stadio (Wembley): tubo reticolare tra due plinti oltre le curve, con i cavi che scendono al bordo
  // davanti della copertura (o in cima agli spalti) delle due tribune; di notte si accende
  const A = archOf(shape, st), archGroup = new THREE.Group();
  let archMat = null;
  if (A) {
    archMat = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.3, emissiveIntensity: 0 });
    const cableMat = new THREE.MeshStandardMaterial({ color: 0x50565d, roughness: 0.5, metalness: 0.4 });
    const footMat = new THREE.MeshStandardMaterial({ color: 0x9b9ea3, roughness: 0.9 });
    const unit = new THREE.BoxGeometry(1, 1, 1);
    own.push(archMat, cableMat, footMat, unit);
    const tube = [], cables = [], feet = [];
    // anelli a passo uguale lungo l'arco, ognuno con K nodi intorno all'asse (B = perpendicolare al piano dell'arco)
    const NS = 400, P = Array.from({ length: NS + 1 }, (_, i) => A.at(-1 + 2 * i / NS)), Lc = [0];
    for (let i = 1; i <= NS; i++) Lc.push(Lc[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]));
    const K = 6, B = [0, Math.sin(A.lean), Math.cos(A.lean)], rings = [];
    for (let r = 0, j = 0; r < ARCH_RINGS; r++) {
      const at = Lc[NS] * r / (ARCH_RINGS - 1);
      while (j < NS - 1 && Lc[j + 1] < at) j++;
      const f = Math.min(1, (at - Lc[j]) / ((Lc[j + 1] - Lc[j]) || 1)), c = P[j].map((v, q) => v + (P[j + 1][q] - v) * f);
      const T = P[j + 1].map((v, q) => v - P[j][q]), tl = Math.hypot(...T) || 1;
      T.forEach((v, q) => { T[q] = v / tl; });
      const N = [B[1] * T[2] - B[2] * T[1], B[2] * T[0] - B[0] * T[2], B[0] * T[1] - B[1] * T[0]];
      const nodes = Array.from({ length: K }, (_, k) => {
        const a = (k + 0.5) / K * 2 * Math.PI, u = Math.cos(a) * ARCH_TUBE, v = Math.sin(a) * ARCH_TUBE;
        return [0, 1, 2].map(q => c[q] + N[q] * u + B[q] * v);
      });
      rings.push({ c, nodes });
    }
    // anelli, correnti lungo l'arco e diagonali a spirale (girano nei due versi una campata sì e una no)
    rings.forEach(({ nodes }, r) => nodes.forEach((n, k) => {
      beam(tube, ...n, ...nodes[(k + 1) % K], 0.34);
      if (r === ARCH_RINGS - 1) return;
      const next = rings[r + 1].nodes;
      beam(tube, ...n, ...next[k], 0.55);
      beam(tube, ...n, ...next[(k + (r % 2 ? 1 : K - 1)) % K], 0.24);
    }));
    for (const sx of [-1, 1]) { const [x, , z] = A.at(sx); boxAt(feet, x, 1.6, z, [16, 0, 0], [0, 3.2, 0], [0, 0, 16]); }
    // cavi: dal centro degli anelli sopra lo stadio al bordo davanti della copertura (o alla cima degli spalti) di
    // ciascuna tribuna; per le coperture che avvolgono tutto si cerca il bordo sulla geometria
    const T = shape.tiers[shape.tiers.length - 1], roofs = parts.filter(P => P.roof !== 'none').map(P => ({ P, runs: coveredRuns(shape, P) }));
    const covering = (p) => (roofs.find(({ runs }) => runs.some(r => r.pts.some(q => Math.abs(q.x - p.x) < 0.6 && Math.abs(q.z - p.z) < 0.6))) || {}).P;
    const surfaces = [];
    for (const e of exts) e.group.traverse(o => { if (o.isMesh && !o.isInstancedMesh) surfaces.push(o); });
    group.updateMatrixWorld(true);
    const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0);
    const hitAt = (x, z) => { ray.set(new THREE.Vector3(x, 800, z), down); const h = ray.intersectObjects(surfaces, false).find(i => i.point.y > T.top - 4); return h ? h.point : null; };
    const rimAt = (x, sz) => {
      const side = shape.path.filter(q => onLongSide(q) && Math.sign(q.z) === sz);
      const p = side.reduce((m, q) => (Math.abs(q.x - x) < Math.abs(m.x - x) ? q : m), side[0]);
      if (!p || Math.abs(p.x - x) > 4) return null;
      const P = covering(p), on = (d) => [p.x + p.mx * d, p.z + p.mz * d];
      if (!P) { const [px, pz] = on(T.back + 0.3); return [px, T.top + 2.2, pz]; }
      if (WRAP_ROOFS.includes(P.roof)) {
        // il bordo davanti: il primo punto coperto andando da dentro verso fuori
        let lo = -14, hi = T.back, hit = hitAt(...on(hi));
        if (!hit) return null;
        for (let it = 0; it < 7; it++) { const mid = (lo + hi) / 2, h = hitAt(...on(mid)); if (h) { hi = mid; hit = h; } else lo = mid; }
        return [hit.x, hit.y, hit.z];
      }
      const R = roofOf(roofShapeOf(shape, P, coveredRuns(shape, P)), P.roof, reachOf_(P));
      let [px, pz] = on(R.dIn + 0.4);
      if (P.roof === 'sliding') { const O = slidingOpening(shape, R); px = Math.min(O.X * 0.9, Math.max(-O.X * 0.9, px)); pz = sz * (O.edge(px) + 0.4); }
      if (P.roof === 'retract') { const T = retractOf(shape, P); px = Math.min(T.X * 0.9, Math.max(-T.X * 0.9, px)); pz = sz * (T.Z + 0.4); }
      const y = R.h(R.dIn) + (W ? W.at(px, R.h(R.dIn), pz, rampOf(P.roof))[0] : 0);
      return [px, y, pz];
    };
    for (let r = 3; r < ARCH_RINGS - 3; r += 2) {
      const { c } = rings[r];
      if (c[1] < T.top + 12) continue;
      for (const sz of [-1, 1]) { const q = rimAt(c[0], sz); if (q) beam(cables, ...c, ...q, 0.16); }
    }
    for (const [list, mat] of [[tube, archMat], [cables, cableMat], [feet, footMat]]) {
      if (!list.length) continue;
      const m = new THREE.InstancedMesh(unit, mat, list.length / 16);
      m.instanceMatrix.array.set(list);
      m.instanceMatrix.needsUpdate = true;
      m.frustumCulled = false;
      m.castShadow = list !== cables;
      m.receiveShadow = true;
      archGroup.add(m);
    }
    group.add(archGroup);
  }

  // logo della squadra nei posti scelti: compare quando la tela è pronta (setLogo)
  const spots = logoSpots(shape, st);
  const logoMat = new THREE.MeshStandardMaterial({
    transparent: true, alphaTest: 0.05, roughness: 0.6, emissive: 0xffffff, emissiveIntensity: 0.12, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3
  });
  own.push(logoMat);
  // quelli fuori (ingresso, tetto, facciata) e quello al centro del campo: i primi si nascondono con l'esterno
  const logoMeshes = [spots.filter(sp => sp.place !== 'pitch'), spots.filter(sp => sp.place === 'pitch')].map((list, k) => {
    const lpos = [], luv = [], lidx = [];
    list.forEach((sp, i) => {
      sp.pts.forEach(q => lpos.push(...q));
      luv.push(0, 0, 1, 0, 1, 1, 0, 1);
      lidx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(lpos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(luv, 2));
    g.setIndex(lidx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, logoMat);
    if (W && k === 0) warpGroup(m, W, 1.6); // il logo sul tetto segue l'onda
    m.visible = false;
    m.userData.count = list.length;
    group.add(m);
    own.push(g);
    return m;
  });
  let logoSrc = null, logoTex = null, showOutside = true;
  const showLogos = () => logoMeshes.forEach((m) => { m.visible = !!logoTex && m.userData.count > 0; });

  // immagine dei pannelli degli ingressi: quella personale (tela) o il pannello col nome dello stadio
  let entImg = null, entName = 'FANTACAZZ', entColor = '#1e5bb8', entFit = 'fill';
  const applyEntranceImage = () => {
    if (!outside.entrance) return;
    const fit = !!entImg && entFit === 'fit';
    const key = entImg ? (fit ? `fit|${entColor}` : 'fill') : `${entName}|${entColor}`;
    // un pannello per forma (ingressi, schermi del Vélodrome): ognuno col suo taglio
    for (const E of outside.entrance.panels) {
      if (key === E.key && E.shown === entImg) continue;
      E.key = key; E.shown = entImg;
      if (!entImg) paintEntranceDefault(E.canvas, entName, entColor, E.aspect);
      else if (fit) paintEntranceFit(E.canvas, entImg, entColor, E.aspect);
      const src = entImg && !fit ? entImg : E.canvas, tex = new THREE.CanvasTexture(src);
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      // "riempie": l'immagine copre il pannello senza deformarsi (si taglia quello che avanza)
      const ia = src.width / src.height;
      if (src === entImg && ia > E.aspect) { tex.repeat.set(E.aspect / ia, 1); tex.offset.set((1 - E.aspect / ia) / 2, 0); }
      else if (src === entImg) { tex.repeat.set(1, ia / E.aspect); tex.offset.set(0, (1 - ia / E.aspect) / 2); }
      E.tex.dispose();
      E.tex = tex;
      E.mat.map = E.mat.emissiveMap = tex;
      E.mat.needsUpdate = true;
    }
  };
  let adsKey = '', paintKey = '', seatColorKey = '', signKey = '', screenKey = '', sign = null, night = false;
  // loghi sui maxischermi: squadra di casa, ospiti e competizione al centro (tele; null = disegno di prima)
  let scrLogos = { home: null, away: null, center: null }, scrLogoKey = '', scrName = 'FANTACAZZ', scrColor = '#152c78';
  // immagini personali dei maxischermi (indirizzo → tela già caricata) e quella del maxischermo del tetto
  let scrImages = new Map(), scrImgKey = '', scrImage = null;
  const scrLogoId = new WeakMap();
  let scrLogoN = 0;
  const logoId = (c) => { if (!c) return 0; if (!scrLogoId.has(c)) scrLogoId.set(c, ++scrLogoN); return scrLogoId.get(c); };
  let crowdMesh = null; const crowdTime = { value: 0 }, crowdNight = { value: 0 }; // tifosi (solo nel live)
  // tifo: teloni delle coreografie e bandiere
  let seatPlain = null, lastCrowd = null; // colori dei seggiolini senza tifosi (per rimetterli quando si tolgono)
  const tifoParts = [], tifoFlags = [], tifoPoleMat = new THREE.MeshBasicMaterial({ color: 0x3a3a3a });
  own.push(tifoPoleMat);
  const clearCrowd = () => {
    if (crowdMesh) { group.remove(crowdMesh); crowdMesh.geometry.dispose(); crowdMesh.material.map.dispose(); crowdMesh.material.dispose(); crowdMesh.dispose(); crowdMesh = null; }
    tifoParts.splice(0).forEach(m => { group.remove(m); m.geometry.dispose(); m.material.map.dispose(); m.material.dispose(); m.dispose(); });
    tifoFlags.splice(0).forEach(F => { group.remove(F.holder); F.cg.dispose(); F.cm.dispose(); F.ftex.dispose(); F.pole.geometry.dispose(); });
    if (seatPlain) { seatMesh.instanceColor.array.set(seatPlain); seatMesh.instanceColor.needsUpdate = true; seatPlain = null; }
  };
  /**
   * Posti di una coreografia (lati e anelli scelti) con la loro posizione: u da sinistra a destra per chi guarda dal campo
   * (angolo intorno al centro, a partire dal buco più grande tra i posti scelti), v dalla prima fila (0) all'ultima (1),
   * contando le file degli anelli scelti uno sopra l'altro. rise = quanto sale una fila in ogni anello.
   */
  const tifoArea = (sides, rings) => {
    const a = seatMesh.instanceMatrix.array, info = seats.info, sel = [];
    for (let i = 0; i < seats.count; i++) if (sides[info[i] >> 3] && rings[(info[i] >> 1) & 3]) sel.push(i);
    if (!sel.length) return null;
    const th = sel.map(i => Math.atan2(a[i * 16 + 14], a[i * 16 + 12])), sorted = Float64Array.from(th).sort(), TAU = Math.PI * 2;
    let gap = sorted[0] + TAU - sorted[sorted.length - 1], start = sorted[0];
    for (let k = 1; k < sorted.length; k++) if (sorted[k] - sorted[k - 1] > gap) { gap = sorted[k] - sorted[k - 1]; start = sorted[k]; }
    const span = Math.max(1e-3, TAU - gap), before = [];
    let acc = 0;
    for (let r = 0; r < 3; r++) { before[r] = acc; if (rings[r]) acc += seats.tierRows[r] || 0; }
    const gs = sel.map(i => before[(info[i] >> 1) & 3] + seats.rows[i]), total = Math.max(...gs) + 1;
    // salita di una fila per anello (retta che passa meglio tra altezza e numero di fila)
    const S = [0, 1, 2].map(() => [0, 0, 0, 0, 0]);
    sel.forEach(i => { const q = S[(info[i] >> 1) & 3], x = seats.rows[i], y = a[i * 16 + 13]; q[0]++; q[1] += x; q[2] += y; q[3] += x * x; q[4] += x * y; });
    const rise = S.map(q => { const d = q[0] * q[3] - q[1] * q[1]; return d > 1e-6 ? Math.max(0.1, (q[0] * q[4] - q[1] * q[2]) / d) : 0.45; });
    return {
      sel, span, total, rise,
      u: Float32Array.from(th, t => ((t - start + TAU * 2) % TAU) / span),
      v: Float32Array.from(gs, g => g / Math.max(1, total - 1))
    };
  };
  // pannello sul cubo (Amsterdam ArenA): nome dello stadio, logo della squadra o immagine personale, sul colore delle righe
  let cubeSt = st, cubeImg = null, cubeKey = '';
  // dischi del logo all'ingresso principale: il logo della squadra (se c'è) o il nome dello stadio, su fondo bianco
  let discKey = '';
  const paintDiscs = () => {
    const D = outside.cubeDiscs;
    if (!D) return;
    const s = cubeSt, nm = (s.name.trim() || 'FANTACAZZ').toUpperCase(), key = [nm, s.colors.accent, logoSrc ? 1 : 0].join('|');
    if (key === discKey && D[0].shown === logoSrc) return;
    discKey = key;
    for (const d of D) {
      d.shown = logoSrc;
      const ctx = d.canvas.getContext('2d'), S = d.canvas.width;
      ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = s.colors.accent; ctx.lineWidth = S * 0.035;
      ctx.beginPath(); ctx.arc(S / 2, S / 2, S * 0.46, 0, Math.PI * 2); ctx.stroke();
      if (logoSrc) {
        const k = Math.min(S * 0.6 / logoSrc.width, S * 0.6 / logoSrc.height), w = logoSrc.width * k, h = logoSrc.height * k;
        ctx.drawImage(logoSrc, (S - w) / 2, (S - h) / 2, w, h);
      } else {
        ctx.fillStyle = s.colors.accent; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        let px = S * 0.16; ctx.font = `900 ${px}px "Arial Black", Arial, sans-serif`;
        const w = ctx.measureText(nm).width;
        if (w > S * 0.72) { px *= S * 0.72 / w; ctx.font = `900 ${px}px "Arial Black", Arial, sans-serif`; }
        ctx.fillText(nm, S / 2, S / 2);
      }
      d.tex.needsUpdate = true;
    }
  };
  const paintCube = () => {
    paintDiscs();
    const P = outside.cubePanel;
    if (!P) return;
    const s = cubeSt, mode = s.cubePanel === 'image' && cubeImg ? 'image' : s.cubePanel === 'logo' && logoSrc ? 'logo' : 'name';
    const nm = (s.name.trim() || 'FANTACAZZ').toUpperCase(), key = [mode, nm, s.colors.accent, s.cubeImageFit].join('|');
    if (key === cubeKey && (mode !== 'image' || P.shown === cubeImg) && (mode !== 'logo' || P.shown === logoSrc)) return;
    cubeKey = key; P.shown = mode === 'image' ? cubeImg : mode === 'logo' ? logoSrc : null;
    const cv = P.canvas, W = cv.width, H = cv.height, ctx = cv.getContext('2d');
    ctx.fillStyle = s.colors.accent; ctx.fillRect(0, 0, W, H);
    const draw = (img, cover, pad) => {
      const k = cover ? Math.max(W / img.width, H / img.height) : Math.min(W * pad / img.width, H * pad / img.height), w = img.width * k, h = img.height * k;
      ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
    };
    if (mode === 'image') draw(cubeImg, s.cubeImageFit !== 'fit', 0.92);
    else if (mode === 'logo') draw(logoSrc, false, 0.82);
    else {
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      let px = H * 0.36; ctx.font = `900 ${px}px "Arial Black", Arial, sans-serif`;
      const w = ctx.measureText(nm).width;
      if (w > W * 0.9) { px *= W * 0.9 / w; ctx.font = `900 ${px}px "Arial Black", Arial, sans-serif`; }
      ctx.fillText(nm, W / 2, H * 0.42);
      ctx.font = `700 ${Math.round(H * 0.13)}px Arial, sans-serif`; ctx.fillText('ARENA', W / 2, H * 0.78);
    }
    P.tex.needsUpdate = true;
  };
  /*
   * "Nascondi l'esterno": si toglie solo la copertura sopra gli spalti (e quello che ci sta sopra), la facciata intorno
   * resta. Nei materiali dell'esterno si scartano i punti più alti della cima degli spalti di quel lato e più dentro del
   * muro esterno (distanza dal bordo interno degli spalti, rettangolo con gli angoli arrotondati). I materiali che
   * l'esterno usa insieme agli spalti si copiano (la copia segue i colori dell'originale), così gli spalti restano interi.
   */
  const cut = { on: { value: 0 }, ab: { value: new THREE.Vector3(shape.a, shape.b, shape.r) }, d: { value: new THREE.Vector4() }, h: { value: new THREE.Vector4() } };
  {
    const counts = ringsBySide(st), fo = shape.tiers.facadeOut || 0;
    const sideD = [0, 1, 2, 3].map(k => shape.tiers[Math.max(0, counts[k] - 1)].back + WALL + fo - 1.2);
    const sideH = [0, 1, 2, 3].map(k => shape.tiers[Math.max(0, counts[k] - 1)].top + 1.2);
    // lato 0 = z+, 1 = x+, 2 = z-, 3 = x-
    cut.d.value.set(...sideD); cut.h.value.set(...sideH);
  }
  const cutShader = (sh) => {
    sh.uniforms.uCutOn = cut.on; sh.uniforms.uCutAB = cut.ab; sh.uniforms.uCutD = cut.d; sh.uniforms.uCutH = cut.h;
    sh.vertexShader = 'varying vec3 vCutW;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
  vec4 cutW = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  cutW = instanceMatrix * cutW;
  #endif
  vCutW = (modelMatrix * cutW).xyz;`);
    sh.fragmentShader = 'uniform float uCutOn;\nuniform vec3 uCutAB;\nuniform vec4 uCutD, uCutH;\nvarying vec3 vCutW;\n' + sh.fragmentShader.replace('void main() {', `void main() {
  if (uCutOn > 0.5) {
    vec2 p = abs(vCutW.xz), q = p - (uCutAB.xy - uCutAB.z);
    float dist = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - uCutAB.z;
    bool lng = p.y / (uCutAB.y + max(dist, 0.0)) > p.x / (uCutAB.x + max(dist, 0.0));
    float dl = lng ? (vCutW.z > 0.0 ? uCutD.x : uCutD.z) : (vCutW.x > 0.0 ? uCutD.y : uCutD.w);
    float hl = lng ? (vCutW.z > 0.0 ? uCutH.x : uCutH.z) : (vCutW.x > 0.0 ? uCutH.y : uCutH.w);
    if (vCutW.y > hl && dist < dl || dist < -0.5 && vCutW.y > 0.3) discard; // anche quello appeso sopra il campo
  }`);
  };
  const cutMats = new Set(), cutPairs = [];
  const addCut = (m) => {
    if (!m || cutMats.has(m)) return;
    cutMats.add(m);
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
    m.onBeforeCompile = function (sh, r) { prev.call(this, sh, r); cutShader(sh); };
    m.customProgramCacheKey = () => key + '|cut';
    m.needsUpdate = true;
  };
  {
    const inExt = new Set();
    for (const e of exts) e.group.traverse(o => inExt.add(o));
    const standMats = new Set();
    group.traverse(o => { if (o.isMesh && !inExt.has(o)) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => standMats.add(m)); });
    const copies = new Map();
    const own2 = (m) => {
      if (!standMats.has(m)) return m;
      if (!copies.has(m)) {
        const c = m.clone(); // clone() non copia l'aggiunta allo shader (texture triplanari e simili)
        c.onBeforeCompile = m.onBeforeCompile;
        if (Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey')) c.customProgramCacheKey = m.customProgramCacheKey;
        copies.set(m, c); cutPairs.push([m, c]); own.push(c);
      }
      return copies.get(m);
    };
    for (const e of exts) e.group.traverse(o => {
      if (!o.isMesh) return;
      o.material = Array.isArray(o.material) ? o.material.map(own2) : own2(o.material);
      (Array.isArray(o.material) ? o.material : [o.material]).forEach(addCut);
    });
    addCut(logoMat);
  }
  // le copie prendono colori e texture degli originali (dopo recolor e setNight)
  const syncCut = () => {
    for (const [m, c] of cutPairs) {
      if (m.color) c.color.copy(m.color);
      if (m.emissive) { c.emissive.copy(m.emissive); c.emissiveIntensity = m.emissiveIntensity; }
      for (const k of ['map', 'emissiveMap', 'normalMap']) if (c[k] !== m[k]) { c[k] = m[k]; c.needsUpdate = true; }
    }
  };
  /*
   * Maxischermi sugli spalti (come al Maradona): ognuno sta dritto tra i seggiolini del settore e dell'anello scelti,
   * più a sinistra o a destra (pos) e più in basso o in alto (elev); i posti che copre spariscono. Si rifanno senza
   * ricostruire lo stadio quando cambiano (anche i tifosi, che stanno sui posti).
   */
  const seatBase = Float32Array.from(seatMesh.instanceMatrix.array);
  const standScr = new THREE.Group(), scrFrameMat = new THREE.MeshStandardMaterial({ color: 0x1b1e23, roughness: 0.6 }), scrBox = new THREE.BoxGeometry(1, 1, 1);
  own.push(scrFrameMat, scrBox);
  group.add(standScr);
  let standScrKey = '', standScrParts = [], lastRecolor = null;
  const applyStandScreens = (s, c) => {
    const key = JSON.stringify([s.standScreens, s.name.trim(), c.screen, scrLogoKey, scrImgKey]);
    if (key === standScrKey) return false;
    standScrKey = key;
    standScrParts.forEach(o => o.dispose()); standScrParts = [];
    standScr.clear();
    const arr = seatMesh.instanceMatrix.array, info = seats.info, rings = ringsBySide(s);
    arr.set(seatBase);
    const name = (s.name.trim() || 'FANTACAZZ').toUpperCase();
    for (const T of s.standScreens) {
      const side = TEXT_SIDES.find(t => t.id === T.side).side, ring = Math.min(T.ring, rings[side] || 1) - 1;
      const along = (i) => { const x = seatBase[i * 16 + 12], z = seatBase[i * 16 + 14]; return side === 0 ? -x : side === 2 ? x : side === 1 ? z : -z; };
      const sel = [];
      let amin = Infinity, amax = -Infinity, rmax = 0;
      for (let i = 0; i < seats.count; i++) {
        if (info[i] >> 3 !== side || ((info[i] >> 1) & 3) !== ring) continue;
        const a = along(i); sel.push(i);
        amin = Math.min(amin, a); amax = Math.max(amax, a); rmax = Math.max(rmax, seats.rows[i]);
      }
      if (!sel.length) continue;
      const span = Math.max(0, amax - amin - T.w), A = amin + T.w / 2 + span * T.pos / 100, R = T.elev / 100 * rmax;
      let best = sel[0], bc = Infinity;
      for (const i of sel) { const cst = Math.abs(along(i) - A) + Math.abs(seats.rows[i] - R) * 0.9; if (cst < bc) { bc = cst; best = i; } }
      const b = best * 16, tx = seatBase[b], tz = seatBase[b + 2], nx = seatBase[b + 8], nz = seatBase[b + 10];
      const px = seatBase[b + 12] + nx * 0.35, base = seatBase[b + 13] + 0.15, pz = seatBase[b + 14] + nz * 0.35, yaw = Math.atan2(nx, nz);
      // posti coperti: larghi quanto lo schermo (più un margine), dietro fino alla sua cima e anche davanti se sono alla
      // sua altezza (dove gli spalti girano, i posti ai lati vengono verso il campo e passerebbero davanti allo schermo);
      // le file davanti, più basse, restano
      for (let i = 0; i < seats.count; i++) {
        const k = i * 16, rx = seatBase[k + 12] - px, rz = seatBase[k + 14] - pz, y = seatBase[k + 13];
        const lat = rx * tx + rz * tz, dep = rx * nx + rz * nz;
        if (Math.abs(lat) < T.w / 2 + 0.6 && dep < 6 && dep > -T.h * 3 && y > base - 0.45 && y < base + T.h + 0.3) for (let q = 0; q < 12; q++) if (q % 4 !== 3) arr[k + q] = 0;
      }
      const cv = document.createElement('canvas'), ratio = T.w / T.h, ring360 = ratio > 4.5;
      cv.width = 1024; cv.height = Math.max(96, Math.round(1024 / ratio));
      paintScreen(cv, ring360 ? 'ring' : 'ends', name, c.screen, scrLogos, T.show === 'image' ? scrImages.get(T.image) || null : null);
      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      const disp = new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.85, roughness: 0.4 });
      const plane = new THREE.PlaneGeometry(T.w, T.h);
      standScrParts.push(tex, disp, plane);
      const g = new THREE.Group();
      g.position.set(px, base, pz); g.rotation.y = yaw;
      const frame = new THREE.Mesh(scrBox, scrFrameMat);
      frame.scale.set(T.w + 0.5, T.h + 0.5, 0.6); frame.position.set(0, T.h / 2 + 0.05, -0.32);
      const screen = new THREE.Mesh(plane, disp);
      screen.position.set(0, T.h / 2 + 0.05, 0.01);
      // due gambe dietro che poggiano sui gradoni
      for (const sx of [-1, 1]) { const leg = new THREE.Mesh(scrBox, scrFrameMat); leg.scale.set(0.35, T.h * 0.9, T.h * 0.9); leg.position.set(sx * T.w * 0.35, T.h * 0.45, -0.6 - T.h * 0.45); g.add(leg); }
      frame.castShadow = true;
      g.add(frame, screen);
      standScr.add(g);
    }
    seatMesh.instanceMatrix.needsUpdate = true;
    return true;
  };
  return {
    key: geomKey(st), group, shape, ext, height: reach.h, capacity: seats.count,
    /**
     * Loghi sui maxischermi (tele quadrate, null = come prima): { home, away } ai lati e center al posto del risultato
     * (il logo della competizione). Si ridisegnano il maxischermo del tetto e quelli sugli spalti.
     */
    setScreenLogos(L) {
      const next = { home: (L && L.home) || null, away: (L && L.away) || null, center: (L && L.center) || null };
      const k = [next.home, next.away, next.center].map(logoId).join(',');
      if (k === scrLogoKey) return;
      scrLogos = next; scrLogoKey = k;
      const scr = outside.screen;
      if (scr) { paintScreen(scr.canvas, scr.kind, scrName, scrColor, scrLogos, scrImage); scr.tex.needsUpdate = true; screenKey = ''; }
      if (lastRecolor) { standScrKey = ''; if (applyStandScreens(lastRecolor, lastRecolor.colors) && lastCrowd) this.setCrowd(lastCrowd); }
    },
    /** Immagini personali dei maxischermi: Map indirizzo → tela (le altre restano coi loghi finché non arrivano). */
    setScreenImages(map) {
      const m = map || new Map(), k = [...m.entries()].filter(([, v]) => v).map(([u]) => u).sort().join('|');
      if (k === scrImgKey) return;
      scrImages = m; scrImgKey = k;
      if (lastRecolor) { screenKey = ''; standScrKey = ''; this.recolor(lastRecolor); }
    },
    /** Aggiunge a un materiale il taglio della copertura nascosta (per la mappa di profondità delle etichette). */
    cutMaterial(m) { addCut(m); return m; },
    setNight(on) {
      night = on;
      if (sign) sign.glow(on); // la scritta si accende
      for (const e of exts) {
        e.lamp.emissiveIntensity = on ? 5 : 0.6;
        if (e.shellMat) e.shellMat.emissiveIntensity = on ? 0.85 : 0; // l'involucro si accende
        if (e.shellClear) e.shellClear.emissiveIntensity = on ? 0.85 : 0; // anche la parte trasparente verso l'apertura
        e.nightGlow.forEach(([m, day, nightOn]) => { m.emissiveIntensity = on ? nightOn : day; });
      }
      logoMat.emissiveIntensity = on ? 0.7 : 0.12;
      if (archMat) archMat.emissiveIntensity = on ? 1.4 : 0; // l'arco si accende
      if (adsMat) adsMat.emissiveIntensity = on ? 1.3 : 0.85;
      nightLights.forEach(l => { l.visible = on; });
      syncCut();
    },
    recolor(s) {
      const c = s.colors;
      cubeSt = s;
      if (archMat) { archMat.color.set(c.arch); archMat.emissive.set(c.arch); }
      // colori di ogni copertura (con le coperture mescolate ce n'è più di una)
      for (const outside of exts) {
      const roofType = outside.roofType;
      outside.steel.color.set(c.steel);
      if (outside.wallMat) outside.wallMat.color.set(c.wall || c.structure);
      if (outside.panelSkinMat) outside.panelSkinMat.color.set(c.accent);
      outside.accent.color.set(c.accent);
      outside.dark.color.set(shade(c.structure, 0.62));
      outside.stoneLight.color.set(c.parapet);
      outside.stoneDark.color.set(shade(c.structure, 0.62));
      outside.girder.color.set(c.girder);
      if (outside.deckMat) outside.deckMat.color.set(c.roof);
      outside.glow.color.set(c.glow); outside.glow.emissive.set(c.glow);
      outside.tints.forEach(([m, k]) => m.color.set(c[k]));
      outside.repaint.forEach(f => f(s));
      if (outside.roofDecor) {
        if (outside.roofDecor.tubes) outside.roofDecor.tubes.color.set(c.steel);
        if (outside.roofDecor.band) outside.roofDecor.band.color.set(c.roof);
        if (outside.roofDecor.floor) outside.roofDecor.floor.color.set(shade(c.structure, 0.85));
      }
      if (outside.shellMat) { outside.shellMat.color.set(c.roof); if (SHELLISH.includes(roofType)) outside.shellMat.emissive.set(c.glow); }
      if (outside.shellClear) { outside.shellClear.color.set(shade(c.roof, 0.92)); outside.shellClear.emissive.set(c.glow); }
      // luce di notte delle altre coperture (colore scelto o quello della copertura)
      const roofLight = ROOF_GLOWS[roofType] ? (c.roofLight || ROOF_GLOWS[roofType]) : null;
      if (roofLight && outside.shellMat && roofType !== 'blades') outside.shellMat.emissive.set(roofLight);
      if (roofLight && roofType === 'blades' && outside.roofDecor && outside.roofDecor.band) outside.roofDecor.band.emissive.set(roofLight);
      if (outside.tentGlass) outside.tentGlass.emissive.set(c.glow);
      }
      if (outside.lawn) {
        // nome dello stadio sul prato della curva aperta
        const L = outside.lawn, nm = (s.name.trim() || 'FANTACAZZ').toUpperCase();
        if (L.name !== nm) {
          L.name = nm;
          const ctx = L.canvas.getContext('2d'), W = L.canvas.width, H = L.canvas.height;
          ctx.clearRect(0, 0, W, H);
          ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          const font = (px) => `900 ${px}px "Arial Black", "Helvetica Neue", Arial, sans-serif`, txt = nm.split('').join(String.fromCharCode(8202));
          let px = H * 0.78;
          ctx.font = font(px);
          const w = ctx.measureText(txt).width;
          if (w > W * 0.92) { px *= W * 0.92 / w; ctx.font = font(px); }
          ctx.fillText(txt, W / 2, H / 2);
          L.tex.needsUpdate = true;
        }
      }
      if (outside.entrance) {
        outside.entrance.frameMat.color.set(c.entrance);
        outside.entrance.stoneMat.color.set(c.entranceStone); outside.entrance.stoneMat.emissive.set(c.entranceStone);
        outside.entrance.frameMat.emissive.set(c.entrance);
        outside.entrance.paveMat.color.set(shade(c.entranceStone, 0.86));
        const ledCol = new THREE.Color(c.entrance).lerp(new THREE.Color(0xffffff), 0.3);
        outside.entrance.ledMat.color.copy(ledCol); outside.entrance.ledMat.emissive.copy(ledCol);
        entName = (s.name.trim() || 'FANTACAZZ').toUpperCase(); entColor = c.entrance; entFit = s.entranceImageFit;
        applyEntranceImage();
      }
      // scritta sull'esterno: si ricostruisce solo se cambiano testo o colore
      const sgk = [s.outerText.trim(), c.outerText, c.outerPanel, s.outerTextFont, s.outerTextStyle, s.outerTextSize, s.outerTextPlace].join('|');
      if (sgk !== signKey) {
        signKey = sgk;
        if (sign) { group.remove(sign.mesh); sign.dispose(); sign = null; }
        if (s.outerText.trim()) {
          sign = buildSign(THREE, shape, s, s.outerText.trim(), c.outerText, c.outerPanel);
          if (W) warpGroup(sign.mesh, W, rampOf(parts[0].roof));
          sign.glow(night);
          sign.mesh.traverse(o => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach(addCut); });
          group.add(sign.mesh);
        }
      }
      // maxischermo: nome dello stadio e colore
      scrName = (s.name.trim() || 'FANTACAZZ').toUpperCase(); scrColor = c.screen;
      scrImage = s.screenShow === 'image' ? scrImages.get(s.screenImage) || null : null;
      const scr = outside.screen, sck = [s.name.trim(), c.screen, scrLogoKey, s.screenShow, s.screenImage, scrImgKey].join('|');
      if (scr && sck !== screenKey) {
        screenKey = sck;
        paintScreen(scr.canvas, scr.kind, scrName, c.screen, scrLogos, scrImage);
        scr.tex.needsUpdate = true;
      }
      // rete delle porte: disegno e colori
      const nk = [s.netPattern, c.net, c.net2].join('|');
      if (netCanvas && nk !== netKey) { netKey = nk; paintNet(netCanvas, s.netPattern, c.net, c.net2); netTex.needsUpdate = true; }
      aisleMat.color.set(c.aisle);
      mats[M_PARAPET].color.set(c.parapet);
      mats[M_STEPS].color.set(shade(c.structure, 1.12));
      mats[M_STRUCT].color.set(shade(c.structure, 0.82));
      const pk = [c.grass, s.mowing, s.apronStyle, s.track ? 1 : 0].join('|');
      if (pk !== paintKey) {
        paintKey = pk;
        paintPitch(pitchCanvas, s); pitchTex.needsUpdate = true;
      }
      // cartelloni LED
      const ak = s.name.trim() + '|' + c.ads;
      if (adsCanvas && ak !== adsKey) { adsKey = ak; paintAds(adsCanvas, (s.name.trim() || 'FANTACAZZ').toUpperCase(), c.ads); adsTex.needsUpdate = true; }
      // pavimenti
      const groundAuto = { grass: shade(c.grass, 0.92), asphalt: '#6a6e73', cobbles: '#8f8a84' }[s.groundStyle] || shade(c.structure, 0.95);
      setFloor(groundMat, s.groundStyle, c.ground || groundAuto);
      const apron = s.apronStyle;
      setFloor(innerMat, { tartan: 'tartan', color: 'resin', concrete: 'concrete', grass: 'grass' }[apron],
        { tartan: c.track, color: c.apron, concrete: shade(c.structure, 1.05), grass: shade(c.grass, 0.95) }[apron]);
      if (trackMat) { setFloor(trackMat, 'tartan', c.track); lineMat.color.set(c.trackLines); }
      const sk = JSON.stringify([s.seatMode, c.seatA, c.seatB, c.seatC, c.seatD, c.mosaicB, c.mosaicC, c.mosaicD, s.seatGrid, s.seatMosaic, s.standTexts, s.standScreens]);
      if (sk !== seatColorKey) {
        seatColorKey = sk;
        // tavolozza: 0-3 colori A-D, 4-15 settore e anello (lato * 3 + anello); ognuno con le varianti per il mosaico
        const white = new THREE.Color(1, 1, 1);
        const pal = [c.seatA, c.seatB, c.seatC, c.seatD];
        for (let side = 0; side < 4; side++) for (let r = 0; r < 3; r++) pal.push(s.seatGrid[gridKey(side, r)]);
        const mixB = new THREE.Color(c.mosaicB), mixC = new THREE.Color(c.mosaicC), mixD = c.mosaicD ? new THREE.Color(c.mosaicD) : null;
        const base = pal.map(h => new THREE.Color(h));
        const dark = base.map(col => col.clone().multiplyScalar(0.68)), light = base.map(col => col.clone().lerp(white, 0.42));
        // scritte (l'ultima vince dove si sovrappongono) e posti tolti dai maxischermi sugli spalti
        const mask = new Uint8Array(seats.count), txts = s.standTexts.map(t => new THREE.Color(t.color));
        s.standTexts.forEach((t, k) => { const m = standTextMask(seats, t); if (m) for (let i = 0; i < seats.count; i++) if (m[i]) mask[i] = k + 1; });
        const arr = seatMesh.instanceColor.array, info = seats.info;
        for (let i = 0; i < seats.count; i++) {
          let k = 0;
          const h = (Math.imul(i + 1, 2654435761) >>> 0) / 4294967296;
          if (s.seatMode === 'sectors') k = info[i] & 1;
          else if (s.seatMode === 'rings') k = (info[i] >> 1) & 3;
          else if (s.seatMode === 'sides') k = info[i] >> 3;
          else if (s.seatMode === 'grid') k = 4 + (info[i] >> 3) * 3 + ((info[i] >> 1) & 3);
          // effetto mosaico sopra la colorazione: sfumature del colore del settore o altri due colori sparsi
          let col = base[k];
          if (s.seatMosaic === 'shades') col = h < 0.58 ? base[k] : h < 0.84 ? dark[k] : light[k];
          else if (s.seatMosaic === 'mix') col = mixD ? (h < 0.5 ? base[k] : h < 0.72 ? mixB : h < 0.87 ? mixC : mixD) : h < 0.6 ? base[k] : h < 0.88 ? mixB : mixC;
          if (mask[i]) col = txts[mask[i] - 1];
          arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b;
        }
        seatMesh.instanceColor.needsUpdate = true;
        // con i tifosi i loro colori restano sopra: si aggiornano solo quelli da rimettere quando se ne vanno
        if (seatPlain && lastCrowd) { seatPlain = null; this.setCrowd(lastCrowd); }
      }
      // maxischermi sugli spalti (i tifosi stanno sui posti rimasti)
      lastRecolor = s;
      if (applyStandScreens(s, c) && lastCrowd) this.setCrowd(lastCrowd);
      syncCut();
    },
    /** Logo della squadra (tela di stadiumLogo, null = nessuno): al posto dello stemma con le iniziali sull'ingresso. */
    setLogo(c) {
      if (c === logoSrc) return;
      logoSrc = c;
      paintCube();
      if (logoTex) { logoTex.dispose(); logoTex = null; }
      if (c) { logoTex = new THREE.CanvasTexture(c); logoTex.colorSpace = THREE.SRGBColorSpace; logoTex.anisotropy = 8; }
      logoMat.map = logoMat.emissiveMap = logoTex;
      logoMat.needsUpdate = true;
      showLogos();
      if (outside.badge) outside.badge.visible = !(logoTex && spots.some(sp => sp.place === 'entrance'));
      if (outside.entrance) outside.entrance.plates.visible = !!logoTex && spots.some(sp => sp.place === 'entrance');
    },
    /** Mostra o nasconde l'esterno (copertura, facciata, spianata, ingressi, scritte e loghi fuori): si vede dentro. */
    setExterior(show) {
      showOutside = !!show;
      cut.on.value = showOutside ? 0 : 1;
      archGroup.visible = showOutside;
      // il tetto tolto non fa più ombra sugli spalti (neanche il resto dell'esterno, finché è nascosto)
      for (const e of exts) e.group.traverse(o => {
        if (!o.isMesh) return;
        if (o.userData.castShadow0 === undefined) o.userData.castShadow0 = o.castShadow;
        o.castShadow = showOutside && o.userData.castShadow0;
      });
    },
    /** Immagine personale degli ingressi (tela di entranceImageCanvas, null = pannello col nome dello stadio). */
    setEntranceImage(c) {
      entImg = c || null;
      applyEntranceImage();
    },
    /**
     * Tifosi sugli spalti (solo nel live): una figurina 2D davanti a quasi ogni seggiolino, coi colori delle due squadre
     * (gli ospiti in una parte della curva destra). Si muovono nello shader: ondeggiano, alzano e abbassano le braccia e
     * un'"ola" di luce gira per lo stadio; tick(t) aggiorna il tempo. crowd = null li toglie.
     * crowd.fans = { flags, choreos } (normalizeFans) e crowd.images = Map indirizzo → tela delle immagini già caricate:
     * coreografie coi teloni e bandiere sventolate. Coi tifosi i seggiolini prendono i loro colori (niente colori degli
     * spalti né scritte visti dall'alto).
     */
    setCrowd(crowd) {
      clearCrowd();
      lastCrowd = crowd || null;
      if (!crowd || !seats.count) return;
      const fans = crowd.fans || { flags: [], choreos: [] }, imgs = crowd.images || new Map();
      const n = seats.count, a = seatMesh.instanceMatrix.array, info = seats.info;
      const hide = new Uint8Array(n);
      const fallback = () => choreoFallback(crowd.home);
      // coreografie (una dopo l'altra: l'ultima vince dove si sovrappongono)
      fans.choreos.forEach(c => {
        const A = tifoArea(c.sides, c.rings);
        if (!A) return;
        const w = c.size / 100, h = Math.min(1, w * 1.6), src = imgs.get(c.image) || fallback();
        const uu = (u) => (u - 0.5) / w + 0.5, vv = (v) => (v - 0.5) / h + 0.5;
        // telone: un pezzo di telo sopra le teste per ogni posto, largo da coprire anche le scalette; la parte
        // d'immagine di ogni pezzo segue la posizione, così i pezzi vicini combaciano
        const Wq = 1.8, list = [], m4 = new THREE.Matrix4(), loc = new THREE.Matrix4(), rot = new THREE.Matrix4(), sc = new THREE.Matrix4();
        A.sel.forEach((i, k) => {
          const x = uu(A.u[k]), y = vv(A.v[k]);
          if (x < -0.04 || x > 1.04 || y < -0.04 || y > 1.04) return;
          if (x >= 0 && x <= 1 && y >= 0 && y <= 1) hide[i] = 1;
          list.push(i, k);
        });
        if (!list.length) return;
        const m = list.length / 2, mats = new Float32Array(m * 16), ban = new Float32Array(m * 4);
        for (let j = 0; j < m; j++) {
          const i = list[j * 2], k = list[j * 2 + 1], b = i * 16, R = A.rise[(info[i] >> 1) & 3], L = Math.hypot(R, TREAD);
          loc.makeTranslation(0, 1.45, -0.1); rot.makeRotationX(Math.atan2(-TREAD, R)); sc.makeScale(Wq, L * 1.08, 1);
          m4.fromArray(a, b).multiply(loc).multiply(rot).multiply(sc).toArray(mats, j * 16);
          const px = a[b + 12], pz = a[b + 14], r2 = px * px + pz * pz || 1;
          ban[j * 4] = uu(A.u[k]); ban[j * 4 + 1] = vv(A.v[k]);
          ban[j * 4 + 2] = (px * a[b + 2] - pz * a[b]) / r2 / A.span / w * Wq;
          ban[j * 4 + 3] = 1.08 / Math.max(1, A.total - 1) / h;
        }
        const tex = new THREE.CanvasTexture(src);
        tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
        const g = new THREE.PlaneGeometry(1, 1, 2, 2);
        g.setAttribute('aBan', new THREE.InstancedBufferAttribute(ban, 4));
        const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 });
        mat.onBeforeCompile = (sh) => {
          sh.uniforms.uTime = crowdTime; sh.uniforms.uNight = crowdNight;
          sh.vertexShader = 'uniform float uTime;\nattribute vec4 aBan;\nvarying vec2 vBan;\nvarying float vLight;\n' + sh.vertexShader
            .replace('#include <uv_vertex>', `#include <uv_vertex>
  vBan = vec2(aBan.x + position.x * aBan.z, aBan.y + position.y * aBan.w);
  vMapUv = vBan;`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
  // il telo ondeggia (onde che dipendono dalla posizione: i pezzi vicini si muovono insieme)
  vec4 wp = instanceMatrix * vec4(position, 1.0);
  float wv = sin(uTime * 1.7 + wp.x * 0.35 + wp.z * 0.27), wv2 = sin(uTime * 2.9 + wp.x * 0.9 - wp.z * 0.7);
  transformed.z += wv * 0.14 + wv2 * 0.05;
  vLight = 0.88 + 0.1 * wv + 0.05 * wv2;`);
          sh.fragmentShader = 'uniform float uNight;\nvarying vec2 vBan;\nvarying float vLight;\n' + sh.fragmentShader
            .replace('#include <map_fragment>', `if (vBan.x < 0.0 || vBan.x > 1.0 || vBan.y < 0.0 || vBan.y > 1.0) discard;
#include <map_fragment>
  diffuseColor.rgb *= vLight * mix(1.0, 0.6, uNight);`);
        };
        const mesh = new THREE.InstancedMesh(g, mat, m);
        mesh.instanceMatrix.array.set(mats);
        mesh.instanceMatrix.needsUpdate = true;
        mesh.frustumCulled = false;
        mesh.userData.noOcclude = true;
        group.add(mesh);
        tifoParts.push(mesh);
      });

      // figurine
      const tex = new THREE.CanvasTexture(crowdAtlas(crowd.home, crowd.away));
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const g = new THREE.PlaneGeometry(0.62, 1.15);
      g.translate(0, 1.0, 0.12);
      const rnd = new Float32Array(n * 2), mats = new Float32Array(n * 16);
      // visti dall'alto i tifosi coprono i seggiolini: al posto dei colori degli spalti (e delle scritte) teste, spalle e
      // magliette; i pochi posti vuoti restano scuri
      const C = (h) => new THREE.Color(h), cHome = C(crowd.home), cAway = C(crowd.away);
      const tops = [C('#2b1d14'), C('#5a3b22'), C('#151515'), C('#d9a77f'), C('#a8714e'), C('#e8e8e8'), C('#30343a')], empty = C('#26282c');
      const sc = seatMesh.instanceColor.array;
      if (!seatPlain) seatPlain = Float32Array.from(sc);
      let m = 0;
      for (let i = 0; i < n; i++) {
        const h = Math.abs(Math.sin(i * 12.9898 + 78.233) * 43758.5453) % 1;
        const lato = info[i] >> 3, ring = (info[i] >> 1) & 3, away = lato === 1 && ring > 0 && (Math.abs(a[i * 16 + 14]) < 30);
        const r2 = (h * 13.7) % 1, col = h < 0.06 && !hide[i] ? empty : r2 < 0.5 ? (away ? cAway : cHome) : tops[Math.floor((r2 - 0.5) * 2 * tops.length) % tops.length];
        sc[i * 3] = col.r; sc[i * 3 + 1] = col.g; sc[i * 3 + 2] = col.b;
        if (hide[i] || h < 0.06) continue; // sotto un telone o posto vuoto
        for (let k = 0; k < 16; k++) mats[m * 16 + k] = a[i * 16 + k];
        rnd[m * 2] = (h * 7.31) % 1; rnd[m * 2 + 1] = away ? 1 : 0;
        m++;
      }
      seatMesh.instanceColor.needsUpdate = true;
      if (m) {
        g.setAttribute('aCrowd', new THREE.InstancedBufferAttribute(rnd.subarray(0, m * 2), 2));
        const mat = new THREE.MeshBasicMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide });
        mat.onBeforeCompile = (sh) => {
          sh.uniforms.uTime = crowdTime;
          sh.uniforms.uNight = crowdNight;
          sh.vertexShader = 'uniform float uTime;\nattribute vec2 aCrowd;\nvarying float vLight;\n' + sh.vertexShader
            .replace('#include <uv_vertex>', `#include <uv_vertex>
  // tipo di figurina (8 per riga): ognuno ne ha due, braccia giù e su, e li alterna ogni tanto
  float r = aCrowd.x, kind = floor(r * 4.0) * 2.0;
  float cheer = step(0.72, fract(sin(floor(uTime * 0.8 + r * 9.0) * 12.9898 + r * 78.2) * 437.58));
  vMapUv = vec2((uv.x + kind + cheer) / 8.0, (uv.y + 1.0 - aCrowd.y) / 2.0);`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
  // ondeggiano un poco (saltano quando esultano)
  transformed.y += sin(uTime * (2.0 + r * 2.0) + r * 40.0) * 0.05 + cheer * abs(sin(uTime * 7.0 + r * 20.0)) * 0.18;`)
            .replace('#include <project_vertex>', `#include <project_vertex>
  // "ola" di luce che gira per lo stadio e piccoli lampi qua e là
  vec4 wpos = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float ang = atan(wpos.z, wpos.x), band = 0.5 + 0.5 * cos(ang - uTime * 0.9);
  vLight = 0.72 + 0.4 * pow(band, 18.0) + 0.1 * sin(uTime * 3.0 + r * 50.0);`);
          sh.fragmentShader = 'uniform float uNight;\nvarying float vLight;\n' + sh.fragmentShader
            .replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.rgb *= vLight * mix(1.0, 0.55, uNight);');
        };
        crowdMesh = new THREE.InstancedMesh(g, mat, m);
        crowdMesh.instanceMatrix.array.set(mats.subarray(0, m * 16));
        crowdMesh.instanceMatrix.needsUpdate = true;
        crowdMesh.frustumCulled = false;
        crowdMesh.userData.noOcclude = true;
        group.add(crowdMesh);
      } else { g.dispose(); tex.dispose(); }

      // bandiere: un tifoso a metà settore (più o meno a destra secondo pos) la sventola
      fans.flags.forEach((f, fi) => {
        const sides = [0, 1, 2, 3].map(s => s === f.side);
        let A = tifoArea(sides, [0, 1, 2].map(r => r === f.ring));
        if (!A) A = tifoArea(sides, [true, true, true]);
        if (!A) return;
        let best = -1, bc = Infinity;
        A.sel.forEach((i, k) => { const c = Math.abs(A.u[k] - f.pos / 100) * 60 + Math.abs(A.v[k] - 0.55) * 4; if (c < bc) { bc = c; best = i; } });
        const sz = FLAG_DIMS[f.size], ph = fi * 1.73;
        const holder = new THREE.Group();
        holder.matrixAutoUpdate = false;
        holder.userData.noOcclude = true;
        holder.matrix.fromArray(a, best * 16);
        const pivot = new THREE.Group();
        pivot.position.set(0, 1.5, 0.15);
        holder.add(pivot);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(sz.r, sz.r, sz.pole, 6).translate(0, sz.pole / 2, 0), tifoPoleMat);
        pivot.add(pole);
        const ftex = new THREE.CanvasTexture(flagCanvas(f, imgs.get(f.image)));
        ftex.colorSpace = THREE.SRGBColorSpace; ftex.anisotropy = 4;
        const cg = new THREE.PlaneGeometry(sz.w, sz.h, 12, 8).translate(sz.w / 2, sz.pole - sz.h / 2, 0);
        const cm = new THREE.MeshBasicMaterial({ map: ftex, side: THREE.DoubleSide });
        const uni = { uW: { value: sz.w }, uPhase: { value: ph } };
        cm.onBeforeCompile = (sh) => {
          sh.uniforms.uTime = crowdTime; sh.uniforms.uNight = crowdNight; sh.uniforms.uW = uni.uW; sh.uniforms.uPhase = uni.uPhase;
          sh.vertexShader = 'uniform float uTime, uW, uPhase;\nvarying float vLight;\n' + sh.vertexShader
            .replace('#include <begin_vertex>', `#include <begin_vertex>
  // il telo sventola: onde che corrono dall'asta verso la punta, sempre più ampie
  float fx = position.x / uW, wv = sin(uTime * 6.0 - fx * 7.0 + uPhase);
  transformed.z += wv * 0.13 * uW * fx;
  transformed.y -= 0.06 * uW * fx * fx;
  vLight = 0.9 + 0.12 * cos(uTime * 6.0 - fx * 7.0 + uPhase) * fx;`);
          sh.fragmentShader = 'uniform float uNight;\nvarying float vLight;\n' + sh.fragmentShader
            .replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.rgb *= vLight * mix(1.0, 0.55, uNight);');
        };
        cm.customProgramCacheKey = () => 'tifo-flag';
        pivot.add(new THREE.Mesh(cg, cm));
        group.add(holder);
        holder.updateMatrixWorld(true);
        tifoFlags.push({ holder, pivot, sz, ph, cg, cm, ftex, pole });
      });
    },
    /** Tempo dell'animazione dei tifosi (secondi). */
    tick(t) {
      crowdTime.value = t; crowdNight.value = night ? 1 : 0;
      // le bandiere vanno da una parte all'altra (le grandi più piano)
      tifoFlags.forEach(F => { F.pivot.rotation.z = Math.sin(t * F.sz.speed + F.ph) * F.sz.swing; });
      return !!crowdMesh || tifoFlags.length > 0 || tifoParts.length > 0;
    },
    /** Immagine personale del pannello sul cubo (Amsterdam ArenA; tela di entranceImageCanvas o null). */
    setCubeImage(c) {
      cubeImg = c || null;
      paintCube();
    },
    dispose() { clearCrowd(); standScrParts.forEach(o => o.dispose()); own.forEach(o => o.dispose()); seatMesh.dispose(); if (sign) sign.dispose(); if (logoTex) logoTex.dispose(); if (outside.entrance) outside.entrance.panels.forEach(E => E.tex.dispose()); }
  };
}

// inquadrature: [rotazione orizzontale, inclinazione dalla verticale, distanza relativa]
const VIEWS = { aerial: [35, 56, 1], top: [0, 1, 0.92], stand: [0, 66, 1], outside: [28, 83, 0.62],
  // inquadrature delle parti per l'editor (non hanno un pulsante): campo da vicino e copertura
  pitch: [20, 34, 0.62], roof: [35, 48, 0.95] };
const FOV = 35, STAND_FOV = 58;

/* --------------------------------------------------------------- città e cielo (live) */
/**
 * Città molto semplice intorno allo stadio e cielo (giorno / notte). ext: ingombro dello stadio ({ x, z }, mezze misure).
 * Strade a griglia (isolati da 70 m) che girano intorno alla spianata, palazzi a blocchi con le finestre disegnate nello
 * shader (di notte alcune accese), parchi con gli alberi; il cielo è una sfera col colore che sfuma verso l'orizzonte e
 * di notte le stelle. Niente ombre: la mappa delle ombre copre solo lo stadio.
 */
function buildCity(THREE, ext) {
  const group = new THREE.Group(), own = [];
  const night = { value: 0 };
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const P = 70, ROAD = 14, R = 950;
  // spianata dello stadio: niente palazzi né strade dentro (con un margine)
  // (l'anello di strade intorno alla spianata è a filo dello stadio; gli isolati che lo toccano si tagliano)
  const px = ext.x + 6 + ROAD / 2, pz = ext.z + 6 + ROAD / 2, qx = px + ROAD / 2 + 2, qz = pz + ROAD / 2 + 2;

  // terreno (marciapiedi) sotto lo stadio e tutto intorno
  const groundMat = new THREE.MeshStandardMaterial({ color: 0x8e8d88, roughness: 1 });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(R + 400, 64), groundMat);
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.12; ground.receiveShadow = true;
  group.add(ground); own.push(ground.geometry, groundMat);

  // strade: le linee della griglia fuori dalla spianata, più l'anello intorno a lei
  const roads = [], lines = [];
  const seg = (x0, z0, x1, z1) => roads.push([x0, z0, x1, z1]);
  for (let k = -Math.floor(R / P); k <= Math.floor(R / P); k++) {
    const c = k * P, L = Math.sqrt(Math.max(0, R * R - c * c));
    if (!L) continue;
    for (const vert of [true, false]) {
      const half = vert ? px : pz, other = vert ? pz : px;
      const parts = Math.abs(c) < half + ROAD / 2 ? [[-L, -other], [other, L]] : [[-L, L]];
      for (const [a, b] of parts) if (b - a > 1) vert ? seg(c, a, c, b) : seg(a, c, b, c);
    }
  }
  seg(-px, -pz, px, -pz); seg(-px, pz, px, pz); seg(-px, -pz, -px, pz); seg(px, -pz, px, pz);
  const roadMat = new THREE.MeshStandardMaterial({ color: 0x3b3e43, roughness: 0.95 });
  const lineMat = new THREE.MeshStandardMaterial({ color: 0xe9e6dc, roughness: 0.8 });
  const box = new THREE.BoxGeometry(1, 1, 1);
  own.push(box, roadMat, lineMat);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
  const instanced = (geo, mat, list, colors) => {
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach(([x, y, z, w, h, d, ry = 0], i) => {
      q.setFromAxisAngle(v.set(0, 1, 0), ry);
      m.setMatrixAt(i, m4.compose(v.set(x, y, z), q, sc.set(w, h, d)));
      if (colors) m.setColorAt(i, colors[i]);
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    group.add(m);
    return m;
  };
  const roadBoxes = [];
  for (const [x0, z0, x1, z1] of roads) {
    const vert = x0 === x1, len = vert ? Math.abs(z1 - z0) + ROAD : Math.abs(x1 - x0) + ROAD;
    roadBoxes.push([(x0 + x1) / 2, -0.06, (z0 + z1) / 2, vert ? ROAD : len, 0.1, vert ? len : ROAD]);
    // tratteggio di mezzeria
    const n = Math.floor((len - ROAD) / 9);
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n;
      lines.push([x0 + (x1 - x0) * f, -0.005, z0 + (z1 - z0) * f, vert ? 0.4 : 4, 0.02, vert ? 4 : 0.4]);
    }
  }
  instanced(box, roadMat, roadBoxes);
  instanced(box, lineMat, lines);

  // isolati: palazzi (uno, due o quattro) o parco con gli alberi
  const blds = [], cols = [], trees = [], parks = [];
  const palette = ['#e9dfcf', '#d9c7a8', '#c9b79c', '#e6e2da', '#b9a089', '#cdbfae', '#a7a9ad', '#d8b494', '#efe9df', '#bfb3a3'].map(c => new THREE.Color(c));
  for (let i = -Math.floor(R / P); i < Math.floor(R / P); i++) {
    for (let j = -Math.floor(R / P); j < Math.floor(R / P); j++) {
      let x0 = i * P + ROAD / 2 + 2, x1 = (i + 1) * P - ROAD / 2 - 2, z0 = j * P + ROAD / 2 + 2, z1 = (j + 1) * P - ROAD / 2 - 2;
      if (x1 > -qx && x0 < qx && z1 > -qz && z0 < qz) {
        // tocca la spianata: resta la parte fuori, se è abbastanza grande
        const ox = x0 >= 0 ? [Math.max(x0, qx), x1] : [x0, Math.min(x1, -qx)], oz = z0 >= 0 ? [Math.max(z0, qz), z1] : [z0, Math.min(z1, -qz)];
        const wx = ox[1] - ox[0], wz = oz[1] - oz[0];
        if (wx >= wz && wx > 14) [x0, x1] = ox; else if (wz > 14) [z0, z1] = oz; else continue;
        if (x1 > -qx && x0 < qx && z1 > -qz && z0 < qz) continue;
      }
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, dist = Math.hypot(cx, cz);
      if (dist > R - P / 2) continue;
      const r = rnd();
      if (r < 0.1) {
        parks.push([cx, 0.02, cz, x1 - x0 + 3, 0.1, z1 - z0 + 3]);
        const nt = 6 + Math.floor(rnd() * 8);
        for (let t = 0; t < nt; t++) trees.push([x0 + 3 + rnd() * (x1 - x0 - 6), z0 + 3 + rnd() * (z1 - z0 - 6), 0.8 + rnd() * 0.6]);
        continue;
      }
      // più si va lontano più i palazzi sono alti (qualche torre in fondo)
      const far = Math.min(1, (dist - Math.max(px, pz)) / 600);
      const split = rnd() < 0.35 ? 1 : rnd() < 0.5 ? 2 : 4, gap = 3;
      const cells = split === 1 ? [[x0, z0, x1, z1]] : split === 2
        ? (rnd() < 0.5 ? [[x0, z0, cx - gap, z1], [cx + gap, z0, x1, z1]] : [[x0, z0, x1, cz - gap], [x0, cz + gap, x1, z1]])
        : [[x0, z0, cx - gap, cz - gap], [cx + gap, z0, x1, cz - gap], [x0, cz + gap, cx - gap, z1], [cx + gap, cz + gap, x1, z1]];
      for (const [a0, b0, a1, b1] of cells) {
        let h = 9 + Math.round(rnd() * (10 + far * 22)) * 3.2;
        if (far > 0.5 && rnd() < 0.06) h = 60 + rnd() * 50;
        const w = a1 - a0, d = b1 - b0;
        blds.push([(a0 + a1) / 2, h / 2, (b0 + b1) / 2, w, h, d]);
        cols.push(palette[Math.floor(rnd() * palette.length)]);
        // sul tetto un volumetto tecnico
        if (rnd() < 0.5 && w > 12 && d > 12) { blds.push([(a0 + a1) / 2 + (rnd() - 0.5) * w * 0.3, h + 1.6, (b0 + b1) / 2 + (rnd() - 0.5) * d * 0.3, w * 0.3, 3.2, d * 0.3]); cols.push(new THREE.Color('#9a9a96')); }
      }
    }
  }
  // finestre disegnate nello shader in coordinate del mondo: righe di piani da 3,2 m, di notte alcune accese
  const bldMat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.05 });
  bldMat.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = night;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCityPos; varying vec3 vCityN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 cwp = vec4(transformed, 1.0); vec3 cn = objectNormal;
        #ifdef USE_INSTANCING
          cwp = instanceMatrix * cwp; cn = mat3(instanceMatrix) * cn;
        #endif
        vCityPos = (modelMatrix * cwp).xyz; vCityN = normalize(mat3(modelMatrix) * cn);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vCityPos; varying vec3 vCityN; uniform float uNight;
        float cityHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float cWin = 0.0, cLit = 0.0;
        if (abs(vCityN.y) < 0.5) {
          vec2 t = normalize(vec2(-vCityN.z, vCityN.x));
          float u = dot(vCityPos.xz, t) / 3.4, v = vCityPos.y / 3.2;
          vec2 f = fract(vec2(u, v)), fw = max(fwidth(vec2(u, v)), vec2(1e-4));
          // bordi morbidi larghi un pixel; da lontano (finestre più piccole di un paio di pixel) il disegno sfuma nel
          // colore medio della facciata: niente sfarfallio
          vec2 a = smoothstep(vec2(0.22, 0.3) - fw, vec2(0.22, 0.3) + fw, f) * (1.0 - smoothstep(vec2(0.78, 0.82) - fw, vec2(0.78, 0.82) + fw, f));
          float far = smoothstep(0.25, 0.6, max(fw.x, fw.y));
          cWin = mix(a.x * a.y, 0.29, far) * step(1.4, v);
          cLit = mix(step(0.62, cityHash(floor(vec2(u, v)) + floor(vCityN.xz * 3.0 + 7.0))), 0.38, far);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.2, 0.26), cWin * 0.85);
        } else {
          diffuseColor.rgb *= 0.78;
        }
        diffuseColor.rgb *= 1.0 - 0.55 * uNight; // di notte le facciate sono scure`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(1.0, 0.78, 0.45) * cWin * cLit * uNight * 1.3;`);
  };
  own.push(bldMat);
  const bm = instanced(box, bldMat, blds, cols);
  bm.frustumCulled = false;

  // parchi e alberi
  const parkMat = new THREE.MeshStandardMaterial({ color: 0x5f8a45, roughness: 1 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5b4636, roughness: 1 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x3f6b35, roughness: 1 });
  const trunk = new THREE.CylinderGeometry(0.25, 0.35, 1, 6), crown = new THREE.IcosahedronGeometry(1, 0);
  own.push(parkMat, trunkMat, leafMat, trunk, crown);
  if (parks.length) instanced(box, parkMat, parks);
  // filari di alberi lungo l'anello intorno alla spianata
  for (const [x0, z0, x1, z1] of roads.slice(-4)) {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.floor(len / 12);
    for (let i = 0; i <= n; i++) {
      const f = i / n, x = x0 + (x1 - x0) * f, z = z0 + (z1 - z0) * f, o = ROAD / 2 + 2.5;
      const nx = x0 === x1 ? Math.sign(x) : 0, nz = x0 === x1 ? 0 : Math.sign(z);
      trees.push([x + nx * o, z + nz * o, 0.9]);
    }
  }
  if (trees.length) {
    instanced(trunk, trunkMat, trees.map(([x, z, k]) => [x, 1.5 * k, z, k, 3 * k, k]));
    instanced(crown, leafMat, trees.map(([x, z, k]) => [x, 4.6 * k, z, 3 * k, 3.4 * k, 3 * k, k * 7]));
  }

  // cielo
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uNight: night },
    vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vDir; uniform float uNight;
      float h3(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      void main() {
        float y = max(vDir.y, 0.0), k = pow(y, 0.55);
        vec3 day = mix(vec3(0.80, 0.88, 0.95), vec3(0.30, 0.55, 0.86), k);
        vec3 nig = mix(vec3(0.10, 0.13, 0.22), vec3(0.01, 0.02, 0.06), k);
        vec3 c = mix(day, nig, uNight);
        vec3 g = floor(vDir * 380.0);
        float st = step(0.9965, h3(g)) * smoothstep(0.05, 0.3, y) * uNight;
        gl_FragColor = vec4(c + st * vec3(0.9), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2400, 32, 16), skyMat);
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  group.add(sky);
  own.push(sky.geometry, skyMat);
  const fog = new THREE.Fog(0xcfe0ee, 650, 2300);
  const setNight = (on) => {
    night.value = on ? 1 : 0;
    fog.color.set(on ? 0x161c2c : 0xcfe0ee);
    groundMat.color.set(on ? 0x55555a : 0x8e8d88);
  };
  group.traverse(o => { if (o.isMesh) o.castShadow = false; });
  return { group, fog, setNight, dispose() { own.forEach(x => x.dispose()); } };
}

class Stage {
  constructor(L, canvas, { interactive = false, zoom = false, width = 800, height = 480 } = {}) {
    const { THREE } = L;
    this.L = L;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    // risoluzione piena da fermi; mentre si gira o si fa zoom una più bassa (molto più fluido sui telefoni), poi si ripristina
    this.fullRatio = interactive ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    this.renderer.setPixelRatio(this.fullRatio);
    // iPhone: iOS può togliere il contesto WebGL (app in secondo piano, poca memoria). three.js lo ricrea quando torna;
    // qui si ridisegna, altrimenti l'anteprima resta vuota finché non la si tocca.
    canvas.addEventListener('webglcontextrestored', () => {
      this.renderer.shadowMap.needsUpdate = true;
      requestAnimationFrame(() => { try { this.render(); } catch (e) {} });
    });
    this.renderer.setSize(width, height, false);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // il sole e lo stadio non si muovono: le ombre si calcolano solo quando cambia qualcosa (non a ogni fotogramma)
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new L.RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environmentIntensity = 0.3;
    this.hemi = new THREE.HemisphereLight(0xe8eeff, 0x5a564c, 0.45);
    this.scene.add(this.hemi);
    this.night = false;
    // sole: le ombre degli spalti sul campo danno profondità
    this.sun = new THREE.DirectionalLight(0xfff4e0, 2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.08;
    this.scene.add(this.sun, this.sun.target);
    // luce di riempimento dal lato opposto al sole (senza ombre): i lati in ombra mostrano comunque i rilievi
    this.fill = new THREE.DirectionalLight(0xdce6ff, 0.75);
    this.scene.add(this.fill);

    this.camera = new THREE.PerspectiveCamera(FOV, width / height, 1, 5000);
    this.view = 'aerial';
    this.dist = 300;
    this.target = new THREE.Vector3();

    if (interactive) {
      const c = new L.OrbitControls(this.camera, canvas);
      if (zoom) {
        // vista ingrandita: zoom (due dita / rotella), spostamento e rotazione in ogni direzione
        c.enablePan = true; c.screenSpacePanning = true; c.enableZoom = true;
        c.minPolarAngle = 0.02; c.maxPolarAngle = THREE.MathUtils.degToRad(82);
        c.enableDamping = true; c.dampingFactor = .12;
        const loop = () => { if (this.controls) { if (c.update()) this.render(); this._raf = requestAnimationFrame(loop); } };
        this._raf = requestAnimationFrame(loop);
      } else {
        c.enablePan = false; c.enableZoom = false; // solo rotazione orizzontale: il dito in verticale scorre la pagina
      }
      c.addEventListener('change', () => this.render());
      // durante il gesto risoluzione più bassa, finito il gesto (e lo smorzamento) di nuovo piena
      const low = Math.min(this.fullRatio, 1.1);
      let idle = 0;
      c.addEventListener('start', () => {
        clearTimeout(idle);
        // il dito ferma il movimento verso un'inquadratura: si parte da dove si è
        if (this._tween) { cancelAnimationFrame(this._tween); this._tween = 0; this.setView(this.view, this.viewYaw); }
        if (this.fullRatio > low && this.renderer.getPixelRatio() !== low) { this.renderer.setPixelRatio(low); this.render(); }
      });
      c.addEventListener('end', () => {
        clearTimeout(idle);
        idle = setTimeout(() => { if (this.controls && this.renderer.getPixelRatio() !== this.fullRatio) { this.renderer.setPixelRatio(this.fullRatio); this.render(); } }, 350);
      });
      this.controls = c;
      this.zoom = zoom;
    }
  }

  /** Mostra lo stadio: ricostruisce la geometria solo se cambia la struttura, altrimenti cambia i colori (logo: tela o null). */
  setStadium(st, logo = null, entranceImg = null, cubeImg = null) {
    // (i colori rimettono a posto alcuni materiali: si riparte dai valori pieni e dopo si riammorbidisce)
    if (this._softMats) for (const { m, ns, bs, r, mt } of this._softMats) { if (ns) m.normalScale.copy(ns); if (m.bumpMap) m.bumpScale = bs; m.roughness = r; m.metalness = mt; }
    this._softBuilt = null; this._softMats = null;
    if (!this.built || this.built.key !== geomKey(st)) {
      if (this.built) { this.scene.remove(this.built.group); this.built.dispose(); }
      this.built = buildStadium(this.L, st);
      this.built.setNight(this.night);
      this.built.setExterior(this.outside !== false);
      if (this.crowd) this.built.setCrowd(this.crowd);
      this.scene.add(this.built.group);
      this.fit();
      this._syncCity();
    }
    this.renderer.shadowMap.needsUpdate = true;
    if (this.screenImages) this.built.setScreenImages(this.screenImages);
    this.built.recolor(st);
    this.built.setLogo(logo);
    this.built.setEntranceImage(entranceImg);
    this.built.setCubeImage(cubeImg);
    // loghi dei maxischermi dopo i colori (che danno nome e sfondo)
    if (this.screenLogos) this.built.setScreenLogos(this.screenLogos);
    return this.built.capacity;
  }

  /** Esterno visibile o nascosto (per guardare dentro): resta così anche quando lo stadio si ricostruisce. */
  setExterior(show) {
    this.outside = !!show;
    if (this.built) this.built.setExterior(this.outside);
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** Città e cielo intorno allo stadio (live): si rifà quando cambia l'ingombro dello stadio. */
  setCity(on) {
    this.cityOn = !!on;
    this._syncCity();
  }

  _syncCity() {
    const want = this.cityOn && this.built;
    const key = want ? `${Math.round(this.built.ext.x)}x${Math.round(this.built.ext.z)}` : '';
    if (this.city && this.city.key !== key) {
      this.scene.remove(this.city.group); this.city.dispose(); this.city = null;
    }
    if (want && !this.city) {
      this.city = buildCity(this.L.THREE, this.built.ext);
      this.city.key = key;
      this.scene.add(this.city.group);
    }
    this.scene.fog = this.city ? this.city.fog : null;
    if (this.city) {
      this.city.setNight(this.night);
      // da lontano si vede la città fino all'orizzonte
      this.camera.far = 6000; this.camera.updateProjectionMatrix();
      if (this.controls) this.controls.maxDistance = this.dist * 2.2;
    }
  }

  /** Notte: sole spento, luce del cielo al minimo, proiettori accesi che illuminano campo e spalti. */
  setNight(on) {
    this.night = !!on;
    if (this.city) this.city.setNight(this.night);
    this.renderer.shadowMap.needsUpdate = true;
    this.scene.environmentIntensity = on ? 0.04 : 0.3;
    this.hemi.intensity = on ? 0.07 : 0.45;
    this.sun.intensity = on ? 0 : 2;
    this.fill.intensity = on ? 0 : 0.75;
    this.sun.castShadow = !on;
    if (this.built) this.built.setNight(this.night);
  }

  /** Distanza della camera e ombre adatte alla dimensione dello stadio. */
  fit() {
    this.renderer.shadowMap.needsUpdate = true;
    const { THREE } = this.L;
    const e = this.built.ext, h = this.built.height;
    const R = Math.hypot(e.x, e.z);
    const vf = THREE.MathUtils.degToRad(FOV / 2);
    const hf = Math.atan(Math.tan(vf) * this.camera.aspect);
    this.dist = R / Math.sin(Math.min(vf, hf)) * 0.86;
    this.target.set(0, h * 0.12, 0);
    const sc = this.sun.shadow.camera;
    sc.left = sc.bottom = -R; sc.right = sc.top = R; sc.near = 1; sc.far = R * 4;
    sc.updateProjectionMatrix();
    this.sun.position.set(-0.6, 0.55, 0.45).normalize().multiplyScalar(R * 2);
    this.fill.position.set(0.65, 0.4, -0.55).normalize().multiplyScalar(R * 2);
    if (this.controls) {
      this.controls.minDistance = this.dist * 0.12;
      this.controls.maxDistance = this.dist * (this.city ? 2.2 : 1.5);
    }
    if (this.pitchFrame) this.framePitch(this.pitchOpts); else this.setView(this.view, this.viewYaw);
  }

  /**
   * Come setView ma con un movimento morbido (editor: ogni fase inquadra la sua parte dello stadio). Il punto guardato
   * resta sempre sull'asse dello stadio: girando col dito lo stadio ruota intorno al suo centro.
   */
  focus(name, yawDeg = null, ms = 650) {
    const { THREE } = this.L, cam = this.camera, c = this.controls;
    if (!this.built) return;
    const t0 = (c ? c.target : this.target).clone(), s0 = new THREE.Spherical().setFromVector3(cam.position.clone().sub(t0)), fov0 = cam.fov;
    this.setView(name, yawDeg); // posizione finale
    if (ms <= 0) return;
    const t1 = (c ? c.target : this.target).clone(), s1 = new THREE.Spherical().setFromVector3(cam.position.clone().sub(t1)), fov1 = cam.fov;
    let dt = s1.theta - s0.theta; dt = Math.atan2(Math.sin(dt), Math.cos(dt)); // giro più corto
    const start = performance.now(), sph = new THREE.Spherical(), t = new THREE.Vector3();
    const step = (now) => {
      const p = Math.min(1, (now - start) / ms), e = p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      if (p >= 1) { this._tween = 0; this.setView(name, yawDeg); this.render(); return; }
      t.copy(t0).lerp(t1, e);
      sph.set(s0.radius + (s1.radius - s0.radius) * e, s0.phi + (s1.phi - s0.phi) * e, s0.theta + dt * e);
      cam.fov = fov0 + (fov1 - fov0) * e; cam.updateProjectionMatrix();
      cam.position.setFromSpherical(sph).add(t);
      cam.lookAt(t);
      if (c) c.target.copy(t); // niente c.update(): i limiti della vista finale bloccherebbero il movimento
      this.render();
      this._tween = requestAnimationFrame(step);
    };
    // posizione di partenza (setView ha già messo la camera in quella finale)
    cam.fov = fov0; cam.updateProjectionMatrix();
    cam.position.setFromSpherical(s0).add(t0); cam.lookAt(t0);
    if (c) c.target.copy(t0);
    this._tween = requestAnimationFrame(step);
  }

  /**
   * Vista dall'alto sul campo (live): il campo riempie lo schermo, in verticale sugli schermi alti (la squadra di casa in
   * basso) e in orizzontale su quelli larghi (la squadra di casa a sinistra). Resta così anche ridimensionando.
   */
  framePitch(opts = {}) {
    this.pitchOpts = opts;
    if (opts.tilt) { this._framePitchTilted(opts); return; }
    const { THREE } = this.L, el = this.renderer.domElement, aspect = el.clientWidth / Math.max(1, el.clientHeight);
    const portrait = aspect < 1, along = PITCH.l + (portrait ? 30 : 16), across = PITCH.w + (portrait ? 10 : 22); // margine per la barra dei comandi
    const [sw, sh] = portrait ? [across, along] : [along, across]; // metri da far stare in larghezza e in altezza
    const vf = THREE.MathUtils.degToRad(FOV) / 2, hf = Math.atan(Math.tan(vf) * aspect);
    const dist = Math.max(sh / 2 / Math.tan(vf), sw / 2 / Math.tan(hf));
    this.pitchFrame = true;
    this.view = 'top';
    if (this.camera.fov !== FOV) { this.camera.fov = FOV; this.camera.updateProjectionMatrix(); }
    this.camera.position.setFromSpherical(new THREE.Spherical(dist, THREE.MathUtils.degToRad(1.2), portrait ? -Math.PI / 2 : 0));
    this.camera.lookAt(0, 0, 0);
    if (this.controls) {
      this.controls.target.set(0, 0, 0);
      this.controls.minDistance = 6;
      this.controls.maxDistance = Math.max(this.dist * (this.city ? 2.2 : 1.5), dist * 1.2);
      this.controls.update();
    }
  }

  /**
   * Campo inclinato (opts.tilt gradi dalla verticale): la camera sta dietro la porta di casa (in basso col telefono in
   * verticale, a sinistra in orizzontale) e guarda verso l'altra; il campo, col suo bordo d'erba, riempie lo spazio
   * libero tra opts.top e opts.bottom (parti dell'altezza coperte da riquadri sopra e pulsanti sotto).
   */
  _framePitchTilted({ tilt, top = 0.04, bottom = 0.12 }) {
    const { THREE } = this.L, cam = this.camera, el = this.renderer.domElement;
    const portrait = el.clientWidth < el.clientHeight;
    if (cam.fov !== FOV) { cam.fov = FOV; cam.updateProjectionMatrix(); }
    cam.aspect = el.clientWidth / Math.max(1, el.clientHeight); cam.updateProjectionMatrix();
    const dir = new THREE.Vector3().setFromSpherical(new THREE.Spherical(1, THREE.MathUtils.degToRad(tilt), portrait ? -Math.PI / 2 : 0));
    const fwd = new THREE.Vector3(-dir.x, 0, -dir.z).normalize(); // verso la porta lontana (in alto sullo schermo)
    const L2 = PITCH.l / 2 + 2, W2 = PITCH.w / 2 + 2;
    const pts = [[-L2, 0, -W2], [-L2, 0, W2], [L2, 0, -W2], [L2, 0, W2], [L2, 3.2, 0], [-L2, 0, 0]].map(p => new THREE.Vector3(...p));
    const target = new THREE.Vector3(), v = new THREE.Vector3();
    const xLim = 0.94, yLo = -1 + 2 * bottom, yHi = 1 - 2 * top;
    const place = (d) => { cam.position.copy(target).addScaledVector(dir, d); cam.lookAt(target); cam.updateMatrixWorld(); };
    const box = () => {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const p of pts) { v.copy(p).project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
      return { x0, x1, y0, y1 };
    };
    const fits = (d) => { place(d); const b = box(); return b.x0 >= -xLim && b.x1 <= xLim && b.y1 - b.y0 <= yHi - yLo; };
    let d = 100;
    for (let k = 0; k < 6; k++) {
      let lo = 20, hi = 3000;
      for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (fits(m)) hi = m; else lo = m; }
      d = hi;
      place(d);
      // centro verticale nella fascia libera: spostando il punto guardato in avanti il campo scende sullo schermo
      const b = box(), dy = (yLo + yHi) / 2 - (b.y0 + b.y1) / 2;
      if (Math.abs(dy) < 0.004) break;
      target.addScaledVector(fwd, -dy * d * Math.tan(THREE.MathUtils.degToRad(FOV) / 2) * 0.9);
    }
    place(d);
    this.pitchFrame = true;
    this.view = 'top';
    if (this.controls) {
      this.controls.target.copy(target);
      this.controls.minDistance = 6;
      this.controls.maxDistance = Math.max(this.dist * (this.city ? 2.2 : 1.5), d * 1.4);
      this.controls.update();
    }
  }

  /** Segnaposti dei giocatori sul campo, [{ x, z, color }] (restano anche quando lo stadio si ricostruisce). */
  setMarkers(list) {
    const { THREE } = this.L;
    if (!this.markerGeo) {
      this.markerGeo = { disc: new THREE.CylinderGeometry(1.15, 1.15, 0.08, 32), body: new THREE.CylinderGeometry(0.36, 0.48, 1.55, 16), head: new THREE.SphereGeometry(0.3, 16, 12) };
      this.markerMats = new Map();
      this.markers = new THREE.Group();
      this.scene.add(this.markers);
    }
    this.markers.clear();
    const mat = (c) => {
      if (!this.markerMats.has(c)) this.markerMats.set(c, new THREE.MeshStandardMaterial({ color: c, roughness: 0.55 }));
      return this.markerMats.get(c);
    };
    for (const m of list || []) {
      const disc = new THREE.Mesh(this.markerGeo.disc, mat(m.color)), body = new THREE.Mesh(this.markerGeo.body, mat(m.color)), head = new THREE.Mesh(this.markerGeo.head, mat('#f1d3b5'));
      disc.position.set(m.x, 0.1, m.z); body.position.set(m.x, 0.92, m.z); head.position.set(m.x, 1.95, m.z);
      body.castShadow = head.castShadow = true;
      this.markers.add(disc, body, head);
    }
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** Punto 3D sullo schermo (pixel CSS dal bordo in alto a sinistra della tela); ok = davanti alla camera. */
  project(x, y, z) {
    const v = new this.L.THREE.Vector3(x, y, z).project(this.camera), el = this.renderer.domElement;
    return { x: (v.x + 1) / 2 * el.clientWidth, y: (1 - v.y) / 2 * el.clientHeight, ok: v.z > -1 && v.z < 1 };
  }

  /** yawDeg: lato da cui guardare al posto di quello della vista (es. l'ingresso), resta anche quando lo stadio si ricostruisce. */
  setView(name, yawDeg = null) {
    const { THREE } = this.L;
    if (this._tween) { cancelAnimationFrame(this._tween); this._tween = 0; }
    this.pitchFrame = false;
    this.view = VIEWS[name] ? name : 'aerial';
    this.viewYaw = yawDeg;
    const [yaw0, polar, f] = VIEWS[this.view];
    const yaw = yawDeg == null ? yaw0 : yawDeg;
    const sph = new THREE.Spherical(this.dist * f, THREE.MathUtils.degToRad(polar), THREE.MathUtils.degToRad(yaw));
    let target = this.target;
    if (this.view === 'pitch') target = new THREE.Vector3(0, 0, 0);
    if (this.view === 'stand') {
      // tribuna: la camera sta sopra il primo anello del lato lungo (davanti a quelli superiori), non fuori dallo stadio,
      // e guarda gli spalti di fronte con un obiettivo più largo (si vedono anche tetto e fari)
      const { b, tiers } = this.built.shape;
      target = new THREE.Vector3(0, this.built.height * 0.28, 0);
      const horiz = b + tiers[0].back * 0.45, up = tiers[0].top + 6 - target.y;
      sph.set(Math.hypot(horiz, up), Math.atan2(horiz, up), yawDeg == null ? 0 : THREE.MathUtils.degToRad(yawDeg));
    }
    if (this.view === 'outside') {
      // esterno: dalla strada, guardando la facciata e il tetto
      target = new THREE.Vector3(0, this.built.height * 0.45, 0);
      sph.radius = Math.hypot(this.built.ext.x, this.built.ext.z) * 1.25;
    }
    const fov = this.view === 'stand' || this.view === 'outside' ? STAND_FOV : FOV;
    if (this.camera.fov !== fov) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    this.camera.position.setFromSpherical(sph).add(target);
    this.camera.lookAt(target);
    if (this.controls) {
      if (!this.zoom) this.controls.minPolarAngle = this.controls.maxPolarAngle = sph.phi;
      // i limiti di distanza non devono spostare la camera (la tribuna è più vicina del minimo pensato per le viste dall'alto)
      this.controls.minDistance = Math.min(this.dist * 0.12, sph.radius * 0.95);
      this.controls.maxDistance = Math.max(this.dist * 1.5, sph.radius * 1.05);
      this.controls.target.copy(target);
      this.controls.update();
    }
  }

  /** Avvicina (f < 1) o allontana (f > 1) la camera dal punto guardato, nei limiti dei controlli. */
  zoomBy(f) {
    if (!this.controls) return;
    const c = this.controls, v = this.camera.position.clone().sub(c.target);
    const len = Math.min(c.maxDistance, Math.max(c.minDistance, v.length() * f));
    this.camera.position.copy(c.target).add(v.setLength(len));
    c.update(); this.render();
  }

  resize(width, height) {
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    if (this.built) this.fit();
  }

  /**
   * Da lontano i dettagli più piccoli di un pixel (rilievi delle texture, riflessi delle lamiere e dei vetri) brillano a
   * puntini e tremano muovendo la camera: più ci si allontana più i rilievi si appiattiscono e le superfici diventano
   * opache (da vicino tutto come prima).
   */
  _soften(d) {
    if (!this.built) return;
    const k = Math.min(1, Math.max(0, (d / Math.max(1, this.dist) - 0.9) / 0.9)); // (fino alla vista aerea normale niente)
    const key = Math.round(k * 20);
    if (this._softKey === key && this._softBuilt === this.built) return;
    if (this._softBuilt !== this.built) {
      this._softBuilt = this.built;
      const set = new Set();
      this.scene.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (m.isMeshStandardMaterial) set.add(m); }); });
      this._softMats = [...set].map(m => ({ m, ns: m.normalScale ? m.normalScale.clone() : null, bs: m.bumpScale, r: m.roughness, mt: m.metalness }));
    }
    this._softKey = key;
    const f = key / 20;
    for (const { m, ns, bs, r, mt } of this._softMats) {
      if (m.normalMap && ns) m.normalScale.copy(ns).multiplyScalar(1 - 0.85 * f);
      if (m.bumpMap) m.bumpScale = bs * (1 - 0.85 * f);
      m.roughness = r + (Math.max(r, 0.6) - r) * f;
      m.metalness = mt * (1 - 0.5 * f);
    }
  }

  render() {
    // con la città la nebbia parte oltre il punto guardato: da vicino e da lontano si vede tutto intorno allo stadio
    const t = this.controls ? this.controls.target : this.target, d = this.camera.position.distanceTo(t);
    if (this.city) { this.city.fog.near = d + 350; this.city.fog.far = d + 1900; }
    this._soften(d);
    this.renderer.render(this.scene, this.camera);
    if (this.afterRender) this.afterRender();
  }

  /**
   * Il punto si vede dalla camera, o c'è davanti il tetto, uno spalto o un muro? Si guarda una piccola mappa di profondità
   * della scena (tifosi, bandiere e segnaposti esclusi), rifatta quando la camera si muove (al massimo ogni 150 ms).
   */
  visibleAt(x, y, z) {
    const D = this._depthSnap(), v = new this.L.THREE.Vector3(x, y, z).project(this.camera);
    if (v.z <= -1 || v.z >= 1) return false;
    if (!D || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) return true;
    const px = Math.min(D.w - 1, Math.floor((v.x + 1) / 2 * D.w)), py = Math.min(D.h - 1, Math.floor((v.y + 1) / 2 * D.h));
    const b = D.buf, i = (py * D.w + px) * 4, k = 255 / 256 / 255;
    const d = b[i] * k + b[i + 1] * k / 256 + b[i + 2] * k / 65536 + b[i + 3] / 255 / 16777216;
    // distanze dalla camera (metri) del punto e della cosa più vicina in quel pixel
    const n = D.near, f = D.far, dist = (zn) => 2 * n * f / (f + n - zn * (f - n));
    return dist(v.z) <= dist(d * 2 - 1) + 1.5;
  }

  _depthSnap() {
    const { THREE } = this.L, cam = this.camera, r = this.renderer, el = r.domElement, now = performance.now();
    if (!this.built) return null;
    cam.updateMatrixWorld();
    const key = cam.matrixWorld.elements.join(',') + cam.projectionMatrix.elements.join(',') + this.built.group.uuid + this.outside + el.clientWidth + 'x' + el.clientHeight;
    const D = this._dz;
    if (D && (D.key === key || now - D.t < 150)) return D;
    const w = 200, h = Math.max(1, Math.round(w * el.clientHeight / Math.max(1, el.clientWidth)));
    if (!this._dzRT || this._dzRT.width !== w || this._dzRT.height !== h) {
      if (this._dzRT) this._dzRT.dispose();
      this._dzRT = new THREE.WebGLRenderTarget(w, h);
      this._dzMat = this._dzMat || new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    }
    // con l'esterno nascosto la copertura tagliata non copre i giocatori
    if (this.outside === false && this._dzCutFor !== this.built) {
      if (this._dzCut) this._dzCut.dispose();
      this._dzCut = this.built.cutMaterial(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }));
      this._dzCutFor = this.built;
    }
    const buf = D && D.buf.length === w * h * 4 ? D.buf : new Uint8Array(w * h * 4);
    const hidden = [];
    this.scene.traverse(o => { if (o.visible && (o.userData.noOcclude || o === this.markers || o.isSprite || o.isPoints)) { o.visible = false; hidden.push(o); } });
    const bg = this.scene.background, cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), sh = r.shadowMap.autoUpdate, shN = r.shadowMap.needsUpdate;
    this.scene.background = null; this.scene.overrideMaterial = this.outside === false ? this._dzCut : this._dzMat; r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = false;
    r.setRenderTarget(this._dzRT); r.setClearColor(0xffffff, 1); r.clear();
    r.render(this.scene, cam);
    r.readRenderTargetPixels(this._dzRT, 0, 0, w, h, buf);
    r.setRenderTarget(null); r.setClearColor(cc, ca);
    this.scene.background = bg; this.scene.overrideMaterial = null; r.shadowMap.autoUpdate = sh; r.shadowMap.needsUpdate = shN;
    hidden.forEach(o => { o.visible = true; });
    this._dz = { key, t: now, w, h, buf, near: cam.near, far: cam.far };
    return this._dz;
  }

  dispose() {
    if (this._raf) cancelAnimationFrame(this._raf);
    if (this._tween) cancelAnimationFrame(this._tween);
    if (this.markerGeo) { Object.values(this.markerGeo).forEach(g => g.dispose()); this.markerMats.forEach(m => m.dispose()); }
    if (this.city) { this.city.dispose(); this.city = null; }
    if (this.controls) this.controls.dispose();
    this.controls = null;
    if (this.built) this.built.dispose();
    if (this._dzRT) this._dzRT.dispose();
    if (this._dzMat) this._dzMat.dispose();
    if (this._dzCut) this._dzCut.dispose();
    if (this.scene.environment) this.scene.environment.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss(); // il contesto WebGL si libera subito (i telefoni ne tengono pochi)
  }
}

/**
 * Stadio 3D ruotabile dentro `container` (zoom: true = vista ingrandita con zoom e spostamento).
 * Restituisce { ready, update(stadium, { logo }) → capienza, setView('aerial'|'top'|'stand'|'outside'), setNight(on),
 * setExterior(show), zoomBy(f), framePitch(), setMarkers(list), onFrame(cb), dispose() }
 * (logo: indirizzo del logo della squadra, da mettere nei posti scelti in stadium.logoPlaces).
 */
export function createStadiumViewer(container, { zoom = false } = {}) {
  const canvas = document.createElement('canvas');
  canvas.style.cssText = `width:100%; height:100%; display:block; touch-action:${zoom ? 'none' : 'pan-y'}; cursor:grab;`;
  container.innerHTML = '';
  container.appendChild(canvas);
  let stage = null, disposed = false, night = false, outside = true, city = false, token = 0, markers = null, onFrame = null, crowd = null, anim = null, tifoImgs = new Map(), scrLogos = null, scrToken = 0, pendingFocus = null;
  const ready = loadLib().then(L => {
    if (disposed) return null;
    const r = container.getBoundingClientRect();
    stage = new Stage(L, canvas, { interactive: true, zoom, width: Math.max(1, r.width), height: Math.max(1, r.height) });
    stage.box = r.width > 0 && r.height > 0 ? [r.width, r.height] : null;
    stage.setNight(night);
    stage.setExterior(outside);
    stage.setCity(city);
    if (markers) stage.setMarkers(markers);
    if (crowd) { const c = crowd; crowd = null; queueMicrotask(() => api.setCrowd(c)); }
    if (scrLogos) stage.screenLogos = scrLogos;
    if (onFrame) stage.afterRender = () => onFrame((x, y, z) => stage.project(x, y, z), (x, y, z) => stage.visibleAt(x, y, z));
    return stage;
  });
  // misura della tela: anche prima che lo stadio sia pronto (la prima volta il riquadro può essere ancora a zero)
  const fitBox = () => {
    if (!stage) return;
    const r = container.getBoundingClientRect();
    if (!r.width || !r.height) return;
    if (!stage.box || stage.box[0] !== r.width || stage.box[1] !== r.height) { stage.box = [r.width, r.height]; stage.resize(r.width, r.height); }
    if (stage.built) stage.render();
  };
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fitBox) : null;
  if (ro) ro.observe(container);

  const api = {
    ready,
    async update(st, { logo = '' } = {}) {
      const my = ++token, n = normalizeStadium(st);
      const [s, , lc, ec, cc] = await Promise.all([ready, loadTextFonts(n), needsLogo(n) ? stadiumLogo(logo) : null,
        n.entrance !== 'none' || n.roof === 'wave' ? entranceImageCanvas(n.entranceImage) : null, cubeImageOf(n)]);
      if (!s || disposed || my !== token) return 0;
      s.screenImages = await screenImagesOf(n);
      if (disposed || my !== token) return 0;
      fitBox();
      const capacity = s.setStadium(n, lc, ec, cc);
      if (pendingFocus) { const [v, y] = pendingFocus; pendingFocus = null; s.setView(v, y); }
      s.render();
      return capacity;
    },
    setView(view) {
      if (!stage || !stage.built) return;
      stage.setView(view);
      stage.render();
    },
    /**
     * Inquadra una parte dello stadio con un movimento morbido (vedi STADIUM_FOCUS): 'aerial', 'pitch', 'roof', 'stand',
     * 'outside'; yaw (gradi) = lato da cui guardare (0 tribuna vicina, 90 curva destra, 180 tribuna di fronte, -90 curva sinistra).
     * Se lo stadio non è ancora pronto si applica appena è costruito.
     */
    focus(view, yaw = null) {
      if (!stage || !stage.built) { pendingFocus = [view, yaw]; return; }
      pendingFocus = null;
      stage.focus(view, yaw);
    },
    /** Giorno / notte (solo anteprima, non si salva). */
    setNight(on) {
      night = !!on;
      if (!stage) return;
      stage.setNight(night);
      if (stage.built) stage.render();
    },
    /** Città e cielo intorno allo stadio (live). */
    setCity(on) {
      city = !!on;
      if (!stage) return;
      stage.setCity(city);
      if (stage.built) stage.render();
    },
    /** Esterno visibile o nascosto (solo anteprima, non si salva). */
    setExterior(show) {
      outside = !!show;
      if (!stage) return;
      stage.setExterior(outside);
      if (stage.built) stage.render();
    },
    zoomBy(f) { if (stage) stage.zoomBy(f); },
    /** Vista dall'alto con il campo che riempie lo schermo (live). */
    /** opts: { tilt (gradi), top, bottom (parti dell'altezza coperte) } per il campo inclinato; senza: dall'alto. */
    framePitch(opts) {
      if (!stage || !stage.built) return;
      stage.framePitch(opts || {});
      stage.render();
    },
    /** Segnaposti dei giocatori sul campo: [{ x, z, color }] in metri (x lungo il campo, 0 al centro). */
    setMarkers(list) {
      markers = list;
      if (!stage) return;
      stage.setMarkers(list);
      if (stage.built) stage.render();
    },
    /**
     * Loghi sui maxischermi: { home, away, center } indirizzi delle immagini (squadra di casa, ospiti, competizione al
     * centro al posto del risultato); quelli che mancano o non si possono usare restano col disegno di prima.
     */
    setScreenLogos(urls) {
      const u = urls || {}, my = ++scrToken;
      return Promise.all([u.home, u.away, u.center].map(x => (x ? stadiumLogo(x).catch(() => null) : null))).then(([home, away, center]) => {
        if (disposed || my !== scrToken) return;
        scrLogos = { home, away, center };
        if (!stage) return;
        stage.screenLogos = scrLogos;
        if (stage.built) { stage.built.setScreenLogos(scrLogos); stage.render(); }
      });
    },
    /**
     * Tifosi sugli spalti (live): { home, away } colori delle due squadre, null per toglierli. Finché ci sono lo stadio si
     * ridisegna di continuo (circa 30 volte al secondo) per animarli.
     */
    setCrowd(c) {
      crowd = c;
      if (!stage) return;
      // immagini di bandiere e coreografie: si mostrano subito quelle già caricate, poi di nuovo quando arrivano le altre
      const urls = c && c.fans ? [...new Set([...c.fans.flags.filter(f => f.pattern === 'image').map(f => f.image), ...c.fans.choreos.map(x => x.image)].filter(Boolean))] : [];
      const missing = urls.filter(u => !tifoImgs.has(u));
      const full = c && { ...c, images: tifoImgs };
      stage.crowd = full;
      if (stage.built) { stage.built.setCrowd(full); stage.render(); }
      if (missing.length) Promise.all(missing.map(u => entranceImageCanvas(u).then(cv => { tifoImgs.set(u, cv); }))).then(() => {
        if (crowd === c && !disposed && stage) { stage.crowd = full; if (stage.built) { stage.built.setCrowd(full); stage.render(); } }
      });
      if (c && !anim) {
        const t0 = performance.now();
        let last = 0;
        const loop = (now) => {
          if (disposed || !crowd) { anim = null; return; }
          anim = requestAnimationFrame(loop);
          if (now - last < 33 || document.hidden || !stage.built) return;
          last = now;
          if (stage.built.tick((now - t0) / 1000)) stage.render();
        };
        anim = requestAnimationFrame(loop);
      }
    },
    /**
     * cb(project, visible) dopo ogni disegno: project(x, y, z) → { x, y, ok } in pixel sulla tela (per le etichette sopra),
     * visible(x, y, z) → false se davanti c'è il tetto, uno spalto o un muro.
     */
    onFrame(cb) {
      onFrame = cb;
      if (stage) stage.afterRender = cb ? () => cb((x, y, z) => stage.project(x, y, z), (x, y, z) => stage.visibleAt(x, y, z)) : null;
    },
    dispose() {
      disposed = true;
      if (ro) ro.disconnect();
      if (stage) stage.dispose();
    }
  };
  return api;
}

/** Inquadrature dello stadio (pulsanti dell'editor e della finestra ingrandita). */
export const STADIUM_VIEWS = [['aerial', 'Aerea'], ['top', "Dall'alto"], ['stand', 'Tribuna'], ['outside', 'Esterno']];

/**
 * Stadio a tutto schermo: ruota in ogni direzione, zoom (due dita, rotella o + / −), inquadrature, notte e esterno
 * nascosto (per guardare dentro). opts: { logo, night, hideExterior, onExterior(hide), zIndex, view, onClose }. Restituisce { close() }.
 */
export function openStadiumOverlay(st, opts = {}) {
  injectZoomStyle();
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  let night = !!opts.night, hideExt = !!opts.hideExterior;
  const el = document.createElement('div');
  el.className = 'kit-zoom';
  if (opts.zIndex) el.style.zIndex = opts.zIndex;
  el.innerHTML = `
    <div class="kit-zoom-head"><span>${esc(st.name || 'Stadio')}</span><button data-z="close" aria-label="Chiudi"><i class="ri-close-line"></i> Chiudi</button></div>
    <div class="kit-zoom-stage"><div></div></div>
    <div class="kit-zoom-bar">
      ${STADIUM_VIEWS.map(([v, l]) => `<button data-z="${v}">${l}</button>`).join('')}
      <button data-z="night">${night ? 'Giorno' : 'Notte'}</button>
      <button data-z="ext" class="${hideExt ? 'on' : ''}">${hideExt ? 'Rimetti copertura' : 'Togli copertura'}</button>
      <button data-z="in" aria-label="Avvicina">＋ Zoom</button>
      <button data-z="out" aria-label="Allontana">− Zoom</button>
    </div>`;
  document.body.appendChild(el);
  const viewer = createStadiumViewer(el.querySelector('.kit-zoom-stage > div'), { zoom: true });
  viewer.setCity(true); // ingrandito: lo stadio con la città e il cielo intorno (come nel live)
  viewer.setExterior(!hideExt);
  viewer.update(st, { logo: opts.logo || '' }).then(() => {
    viewer.setNight(night);
    // opts.view: si apre sulla parte che si stava modificando ('pitch', 'roof', 'outside@90', ...)
    if (opts.view) { const [v, y] = String(opts.view).split('@'); viewer.focus(v, y == null ? null : Number(y)); }
  }).catch(err => console.error('Stadio:', err));
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    viewer.dispose(); el.remove();
    if (opts.onClose) opts.onClose();
  };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-z]');
    if (!b) return;
    const z = b.dataset.z;
    if (z === 'close') close();
    else if (z === 'in') viewer.zoomBy(.75);
    else if (z === 'out') viewer.zoomBy(1 / .75);
    else if (z === 'night') { night = !night; b.textContent = night ? 'Giorno' : 'Notte'; viewer.setNight(night); }
    else if (z === 'ext') {
      hideExt = !hideExt;
      b.textContent = hideExt ? 'Rimetti copertura' : 'Togli copertura';
      b.classList.toggle('on', hideExt);
      viewer.setExterior(!hideExt);
      if (opts.onExterior) opts.onExterior(hideExt);
    }
    else viewer.setView(z);
  });
  return { close };
}

/** PNG ritagliato attorno allo stadio (lo sfondo trasparente intorno non serve nelle miniature). */
function cropToContent(src) {
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(src, 0, 0);
  const { data } = ctx.getImageData(0, 0, c.width, c.height);
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1;
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      if (data[(y * c.width + x) * 4 + 3] < 8) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return c.toDataURL('image/png');
  const pad = Math.round(Math.max(x1 - x0, y1 - y0) * 0.03);
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
  x1 = Math.min(c.width - 1, x1 + pad); y1 = Math.min(c.height - 1, y1 + pad);
  const out = document.createElement('canvas');
  out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
  out.getContext('2d').drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}

let shot = null; // palcoscenico unico per le foto (un solo contesto WebGL)
// contesto WebGL delle foto tolto da iOS: il palcoscenico va ricreato (altrimenti tutte le foto escono vuote)
const shotLost = () => { try { return !!shot && shot.renderer.getContext().isContextLost(); } catch (e) { return true; } };
let queue = Promise.resolve();

/** Foto PNG dello stadio (data URL, sfondo trasparente, ritagliata). opts: { width (default 800), view, logo (indirizzo del logo), screenLogos } */
export function renderStadiumImage(st, opts = {}) {
  const width = Math.round(opts.width || 800), height = Math.round(width * 0.6);
  const job = queue.then(async () => {
    const L = await loadLib();
    if (shot && shotLost()) { try { shot.dispose(); } catch (e) {} shot = null; }
    if (!shot) shot = new Stage(L, document.createElement('canvas'), { width, height });
    shot.resize(width, height);
    shot.setNight(false);
    const n = normalizeStadium(st);
    await loadTextFonts(n);
    // loghi sui maxischermi (opts.screenLogos = { home, away, center } indirizzi), come nell'editor
    const SL = opts.screenLogos || {};
    const [lh, la, lc] = await Promise.all([SL.home, SL.away, SL.center].map(x => (x ? stadiumLogo(x).catch(() => null) : null)));
    shot.screenLogos = { home: lh, away: la, center: lc };
    shot.screenImages = await screenImagesOf(n);
    shot.setStadium(n, needsLogo(n) ? await stadiumLogo(opts.logo) : null, n.entrance !== 'none' || n.roof === 'wave' ? await entranceImageCanvas(n.entranceImage) : null, await cubeImageOf(n));
    shot.setView(opts.view || 'aerial');
    shot.render();
    if (shotLost()) throw new Error('contesto WebGL perso');
    return cropToContent(shot.renderer.domElement);
  }).catch(e => { console.error('Stadio 3D:', e); return ''; });
  queue = job;
  return job;
}
