#!/usr/bin/env node
// General American English (en-US) pronunciation, prosody, and lexicon pre-processor for Hildegard voiceovers.
// Normalizes technical terms, math/physics names, historical battles/monarchs, units, currency, years, and
// scientific notation before neural TTS synthesis, and audits scripts for likely mispronunciations.
//
//   node pronounce.mjs --text "Euler proved e^(i*pi) + 1 = 0 using LaTeX on a 4.2 GHz RISC-V GPU."
//   node pronounce.mjs --file script.txt --lexicon custom.json --audit
import { readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Curated General American English (en-US) phonetic respellings for high-failure terms across
 * AI, software, hardware, mathematics, physics, history, and explainer narration.
 * Keys match whole words case-insensitively unless `caseSensitive: true` is handled separately.
 */
export const AMERICAN_LEXICON = {
  // Tech, AI, software, systems
  kubectl: 'kube-control',
  nginx: 'engine-X',
  postgresql: 'Post-gress-Q-L',
  postgres: 'Post-gress',
  sqlite: 'sequel-light',
  mysql: 'my-sequel',
  graphql: 'graph-Q-L',
  oauth: 'oh-auth',
  pytorch: 'pie-torch',
  numpy: 'num-pie',
  scipy: 'sigh-pie',
  ffmpeg: 'F-F-em-peg',
  ffprobe: 'F-F-probe',
  llvm: 'L-L-V-M',
  wasm: 'wah-zum',
  webassembly: 'web-assembly',
  cuda: 'koo-duh',
  vram: 'V-ram',
  sram: 'S-ram',
  dram: 'D-ram',
  nvme: 'N-V-M-E',
  pcie: 'P-C-I-E',
  asic: 'ay-sik',
  asics: 'ay-siks',
  fpga: 'F-P-G-A',
  fpgas: 'F-P-G-As',
  verilog: 'ver-ih-log',
  systemverilog: 'system ver-ih-log',
  kicad: 'key-cad',
  openscad: 'open-S-cad',
  freecad: 'free-cad',
  blender: 'blender',
  manim: 'man-im',
  latex: 'lah-tek',
  bibtex: 'bib-tek',
  typst: 'tipst',
  qemu: 'Q-emu',
  linux: 'lih-nux',
  ubuntu: 'oo-boon-too',
  debian: 'deb-ee-un',
  systemd: 'system-D',
  daemon: 'dee-mun',
  daemons: 'dee-munz',
  cache: 'cash',
  caches: 'cash-iz',
  cached: 'cashed',
  tuple: 'too-pul',
  tuples: 'too-pulz',
  deque: 'deck',
  trie: 'try',
  regex: 'rej-ex',
  json: 'jay-son',
  yaml: 'yam-ul',
  toml: 'tom-ul',
  ascii: 'ass-key',
  unicode: 'yoo-nih-code',
  utf: 'U-T-F',
  gui: 'goo-ey',
  cli: 'C-L-I',
  api: 'A-P-I',
  apis: 'A-P-Is',
  sdk: 'S-D-K',
  mcp: 'M-C-P',
  gpu: 'G-P-U',
  gpus: 'G-P-Us',
  cpu: 'C-P-U',
  cpus: 'C-P-Us',
  tpu: 'T-P-U',
  tpus: 'T-P-Us',
  llm: 'L-L-M',
  llms: 'L-L-Ms',
  rlhf: 'R-L-H-F',
  lora: 'low-rah',
  gguf: 'G-G-U-F',
  onnx: 'on-ix',
  vllm: 'V-L-L-M',
  sglang: 'S-G-lang',
  ollama: 'oh-lah-muh',
  deepseek: 'deep-seek',
  qwen: 'chwen',
  kokoro: 'ko-ko-ro',
  chatterbox: 'chatterbox',
  kurzgesagt: 'koorts-guh-zahkt',
  chuppl: 'chup-ul',
  hildegard: 'hil-duh-gard',
  aquinas: 'uh-kwy-nus',
  homobonus: 'ho-mo-bo-nus',
  gantrel: 'gan-trel',

  // Mathematics & physics
  euler: 'oy-ler',
  eulers: 'oy-lerz',
  gauss: 'gowss',
  gaussian: 'gow-see-un',
  fourier: 'for-ee-ay',
  cauchy: 'koh-shee',
  laplace: 'lah-plahss',
  laplacian: 'lah-plah-see-un',
  lagrange: 'lah-grahnj',
  lagrangian: 'lah-grahn-jee-un',
  leibniz: 'lyb-nits',
  riemann: 'ree-mahn',
  riemannian: 'ree-mahn-ee-un',
  noether: 'nur-ter',
  poincare: 'pwan-kah-ray',
  dirichlet: 'dee-ree-shlay',
  bernoulli: 'ber-noo-lee',
  chebyshev: 'cheb-ih-shev',
  galois: 'gal-wah',
  hilbert: 'hil-bert',
  banach: 'bah-nahk',
  descartes: 'day-kart',
  cartesian: 'kar-tee-zhun',
  dirac: 'dih-rak',
  schrodinger: 'shro-ding-er',
  heisenberg: 'hy-zen-berg',
  feynman: 'fine-mun',
  boltzmann: 'bolts-mun',
  maxwell: 'max-well',
  lorentz: 'lor-ents',
  minkowski: 'min-kov-skee',
  planck: 'plahnk',
  debroglie: 'duh-broy',
  eigenvalue: 'eye-gen-value',
  eigenvalues: 'eye-gen-values',
  eigenvector: 'eye-gen-vector',
  eigenvectors: 'eye-gen-vectors',
  quaternion: 'kwuh-ter-nee-un',
  quaternions: 'kwuh-ter-nee-unz',
  asymptote: 'ass-im-tote',
  asymptotic: 'ass-im-tot-ik',
  stochastic: 'stoh-kas-tik',
  bayesian: 'bay-zee-un',
  markov: 'mar-kov',
  jacobian: 'jah-ko-bee-un',
  hessian: 'hesh-un',
  hamiltonian: 'ham-il-to-nee-un',
  bijection: 'by-jek-shun',
  homeomorphism: 'ho-mee-oh-mor-fiz-um',
  diffeomorphism: 'dif-ee-oh-mor-fiz-um',
  logarithm: 'log-uh-rith-um',
  joule: 'jool',
  joules: 'joolz',
  farad: 'fair-ad',
  farads: 'fair-adz',
  hertz: 'hurts',
  tesla: 'tess-luh',
  weber: 'vay-ber',
  siemens: 'see-munz',
  coulomb: 'koo-lom',
  coulombs: 'koo-lomz',

  // History, military, geopolitics, classical names
  cannae: 'kan-ee',
  austerlitz: 'ow-ster-litz',
  thermopylae: 'ther-mop-uh-lee',
  salamis: 'sal-uh-miss',
  gaugamela: 'gow-guh-mee-luh',
  pharsalus: 'far-say-lus',
  zama: 'zah-muh',
  actium: 'ak-tee-um',
  teutoburg: 'toy-to-burg',
  agincourt: 'aj-in-kort',
  lepanto: 'leh-pan-toh',
  waterloo: 'wah-ter-loo',
  borodino: 'bor-oh-dee-no',
  gettysburg: 'get-eez-burg',
  stalingrad: 'stah-lin-grad',
  byzantium: 'bih-zan-tee-um',
  byzantine: 'bih-zan-teen',
  constantinople: 'kon-stan-tih-no-pul',
  carthage: 'kar-thij',
  carthaginian: 'kar-thuh-jin-ee-un',
  clausewitz: 'klow-zeh-vits',
  charlemagne: 'shar-luh-mane',
  machiavelli: 'mah-kee-uh-vel-ee',
  thucydides: 'thoo-sid-ih-deez',
  herodotus: 'heh-rod-uh-tus',
  tacitus: 'tass-ih-tus',
  polybius: 'po-lib-ee-us',
  plutarch: 'ploo-tark',
  cicero: 'siss-er-oh',
  caesar: 'see-zer',
  octavian: 'ok-tay-vee-un',
  justinian: 'jus-tin-ee-un',
  belisarius: 'bel-ih-sair-ee-us',
  suleiman: 'soo-lay-mahn',
  saladin: 'sal-uh-din',
  genghis: 'geng-gis',
  subutai: 'soo-boo-tie',
  napoleon: 'nuh-po-lee-un',
  talleyrand: 'tal-ee-rand',
  metternich: 'met-er-nik',
  bismarck: 'biz-mark',
  hoplites: 'hop-lytes',
  phalanx: 'fay-lanks',
  trebuchet: 'treb-yoo-shay',
  cavalry: 'kav-ul-ree',
  corps: 'kore',
  coup: 'koo',
  coups: 'kooz',
  entente: 'ahn-tahnt',
  detente: 'day-tahnt',
  realpolitik: 'ray-ahl-po-lih-teek',
  hegemony: 'heh-jem-uh-nee',
  sovereignty: 'sov-rin-tee',
  archipelago: 'ar-kih-pel-uh-go',
  isthmus: 'iss-mus',
  strait: 'strate',
  wwi: 'World War One',
  wwii: 'World War Two',
  nato: 'nay-toh',
  un: 'U-N',
  eu: 'E-U',
  gdp: 'G-D-P',
  fed: 'Fed',
};

const MULTIWORD_LEXICON = [
  [/(?<![\p{L}\p{N}_])RISC-V(?![\p{L}\p{N}_])/giu, 'risk five'],
  [/(?<![\p{L}\p{N}_])C\+\+(?![\p{L}\p{N}_])/gu, 'C plus plus'],
  [/(?<![\p{L}\p{N}_])C#(?![\p{L}\p{N}_])/gu, 'C sharp'],
  [/(?<![\p{L}\p{N}_])F#(?![\p{L}\p{N}_])/gu, 'F sharp'],
  [/(?<![\p{L}\p{N}_])3Blue1Brown(?![\p{L}\p{N}_])/giu, 'Three Blue One Brown'],
  [/(?<![\p{L}\p{N}_])CGP Grey(?![\p{L}\p{N}_])/giu, 'C-G-P Grey'],
  [/(?<![\p{L}\p{N}_])de Broglie(?![\p{L}\p{N}_])/giu, 'duh-broy'],
  [/(?<![\p{L}\p{N}_])Navier-Stokes(?![\p{L}\p{N}_])/giu, 'nah-vee-ay Stokes'],
  [/(?<![\p{L}\p{N}_])Runge-Kutta(?![\p{L}\p{N}_])/giu, 'roong-uh koo-tuh'],
  [/(?<![\p{L}\p{N}_])Monte Carlo(?![\p{L}\p{N}_])/giu, 'mon-tee kar-lo'],
  [/(?<![\p{L}\p{N}_])Schrödinger(?![\p{L}\p{N}_])/giu, 'shro-ding-er'],
  [/(?<![\p{L}\p{N}_])Poincaré(?![\p{L}\p{N}_])/giu, 'pwan-kah-ray'],
  [/(?<![\p{L}\p{N}_])Gödel(?![\p{L}\p{N}_])/giu, 'gur-dul'],
  [/(?<![\p{L}\p{N}_])Erdős(?![\p{L}\p{N}_])/giu, 'air-dish'],
  [/(?<![\p{L}\p{N}_])Ampère(?![\p{L}\p{N}_])/giu, 'am-pair'],
  [/(?<![\p{L}\p{N}_])Ångström(?![\p{L}\p{N}_])/giu, 'ong-strum'],
  [/(?<![\p{L}\p{N}_])(?:B\.C\.E\.|BCE)(?![\p{L}\p{N}_])/gu, 'B-C-E'],
  [/(?<![\p{L}\p{N}_])(?:B\.C\.|BC)(?![\p{L}\p{N}_])/gu, 'B-C'],
  [/(?<![\p{L}\p{N}_])(?:A\.D\.|AD)(?![\p{L}\p{N}_])/gu, 'A-D'],
  [/(?<![\p{L}\p{N}_])(?:C\.E\.|CE)(?![\p{L}\p{N}_])/gu, 'C-E'],
];

const ORDINALS = {
  I: 'the First',
  II: 'the Second',
  III: 'the Third',
  IV: 'the Fourth',
  V: 'the Fifth',
  VI: 'the Sixth',
  VII: 'the Seventh',
  VIII: 'the Eighth',
  IX: 'the Ninth',
  X: 'the Tenth',
  XI: 'the Eleventh',
  XII: 'the Twelfth',
  XIII: 'the Thirteenth',
  XIV: 'the Fourteenth',
  XV: 'the Fifteenth',
  XVI: 'the Sixteenth',
  XVII: 'the Seventeenth',
  XVIII: 'the Eighteenth',
  XIX: 'the Nineteenth',
  XX: 'the Twentieth',
};

const MONARCH_TITLES =
  'Henry|Louis|Charles|Edward|George|Philip|Frederick|Peter|Alexander|Constantine|Justinian|Ferdinand|Elizabeth|Catherine|Napoleon|Pope|Pius|Leo|Gregory|Innocent|Benedict|John|Paul|Richard|William|James|Stephen|Nicholas|Ivan|Tsar|King|Queen|Emperor';

const UNITS = [
  [/(\d+(?:\.\d+)?)\s*THz\b/g, '$1 terahertz'],
  [/(\d+(?:\.\d+)?)\s*GHz\b/g, '$1 gigahertz'],
  [/(\d+(?:\.\d+)?)\s*MHz\b/g, '$1 megahertz'],
  [/(\d+(?:\.\d+)?)\s*kHz\b/g, '$1 kilohertz'],
  [/(\d+(?:\.\d+)?)\s*Hz\b/g, '$1 hertz'],
  [/(\d+(?:\.\d+)?)\s*TB\b/g, '$1 terabytes'],
  [/(\d+(?:\.\d+)?)\s*GB\b/g, '$1 gigabytes'],
  [/(\d+(?:\.\d+)?)\s*MB\b/g, '$1 megabytes'],
  [/(\d+(?:\.\d+)?)\s*KB\b/g, '$1 kilobytes'],
  [/(\d+(?:\.\d+)?)\s*Gbps\b/g, '$1 gigabits per second'],
  [/(\d+(?:\.\d+)?)\s*Mbps\b/g, '$1 megabits per second'],
  [/(\d+(?:\.\d+)?)\s*nm\b/g, '$1 nanometers'],
  [/(\d+(?:\.\d+)?)\s*(?:μm|µm|um)\b/g, '$1 micrometers'],
  [/(\d+(?:\.\d+)?)\s*mm\b/g, '$1 millimeters'],
  [/(\d+(?:\.\d+)?)\s*cm\b/g, '$1 centimeters'],
  [/(\d+(?:\.\d+)?)\s*km\b/g, '$1 kilometers'],
  [/(\d+(?:\.\d+)?)\s*kg\b/g, '$1 kilograms'],
  [/(\d+(?:\.\d+)?)\s*ms\b/g, '$1 milliseconds'],
  [/(\d+(?:\.\d+)?)\s*ns\b/g, '$1 nanoseconds'],
  [/(\d+(?:\.\d+)?)\s*kWh\b/g, '$1 kilowatt hours'],
  [/(\d+(?:\.\d+)?)\s*MWh\b/g, '$1 megawatt hours'],
  [/(\d+(?:\.\d+)?)\s*mA\b/g, '$1 milliamps'],
  [/(\d+(?:\.\d+)?)\s*kV\b/g, '$1 kilovolts'],
  [/(\d+(?:\.\d+)?)\s*°C\b/g, '$1 degrees Celsius'],
  [/(\d+(?:\.\d+)?)\s*°F\b/g, '$1 degrees Fahrenheit'],
  [/(\d+(?:\.\d+)?)\s*fps\b/gi, '$1 frames per second'],
  [/(\d+(?:\.\d+)?)\s*LUFS\b/g, '$1 luffs'],
  [/(\d+(?:\.\d+)?)\s*dBTP\b/g, '$1 decibels true peak'],
  [/(\d+(?:\.\d+)?)\s*dB\b/g, '$1 decibels'],
];

const EXP_ORDINAL = {
  2: 'squared',
  3: 'cubed',
  4: 'to the fourth',
  5: 'to the fifth',
  6: 'to the sixth',
  7: 'to the seventh',
  8: 'to the eighth',
  9: 'to the ninth',
  10: 'to the tenth',
  12: 'to the twelfth',
};

const KNOWN_SAFE_CAPS = new Set([
  'I',
  'A',
  'US',
  'UK',
  'AI',
  'UI',
  'UX',
  'TV',
  'ID',
  'OK',
  'AM',
  'PM',
  'DC',
  'NY',
  'PA',
  'CA',
  'TX',
  'NASA',
  'DARPA',
  'MIT',
  'FBI',
  'CIA',
  'NSA',
  'IRS',
  'SEC',
  'FDA',
  'EPA',
  'CPU',
  'GPU',
  'TPU',
  'RAM',
  'ROM',
  'SSD',
  'HDD',
  'USB',
  'LED',
  'LCD',
  'OLED',
  'HDMI',
  'HTTP',
  'HTTPS',
  'HTML',
  'CSS',
  'JSON',
  'YAML',
  'TOML',
  'SQL',
  'API',
  'SDK',
  'CLI',
  'GUI',
  'MCP',
  'LLM',
  'LLMS',
  'VLM',
  'OCR',
  'TTS',
  'SFX',
  'FPS',
  'BPM',
  'PCM',
  'WAV',
  'MP3',
  'AAC',
  'SVG',
  'PNG',
  'JPG',
  'PDF',
  'STL',
  'CAD',
  'PCB',
  'DFM',
  'RTL',
  'FPGA',
  'ASIC',
  'CUDA',
  'VRAM',
  'DRAM',
  'SRAM',
  'NVME',
  'PCIE',
  'NATO',
  'GDP',
  'WWI',
  'WWII',
  'BC',
  'BCE',
  'AD',
  'CE',
  'UN',
  'EU',
  'LUFS',
  'DB',
  'DBTP',
]);

function expandScientificAndCurrency(text) {
  let out = text;
  // Currency magnitudes: $4.2B, $12M, $500K, $1.5T
  out = out.replace(/\$(\d+(?:\.\d+)?)\s*T\b/g, '$1 trillion dollars');
  out = out.replace(/\$(\d+(?:\.\d+)?)\s*B\b/g, '$1 billion dollars');
  out = out.replace(/\$(\d+(?:\.\d+)?)\s*M\b/g, '$1 million dollars');
  out = out.replace(/\$(\d+(?:\.\d+)?)\s*K\b/gi, '$1 thousand dollars');
  // Scientific notation: 3.2 x 10^-6 or 10^9
  out = out.replace(/(\d+(?:\.\d+)?)\s*[x×*]\s*10\^(-?\d+)/gi, (_, coeff, exp) => {
    const sign = exp.startsWith('-') ? `negative ${exp.slice(1)}` : exp;
    return `${coeff} times ten to the ${sign} power`;
  });
  out = out.replace(/\b10\^(-?\d+)\b/g, (_, exp) => {
    if (exp.startsWith('-')) return `ten to the negative ${exp.slice(1)}`;
    return EXP_ORDINAL[exp] ? `ten ${EXP_ORDINAL[exp]}` : `ten to the ${exp} power`;
  });
  // Greek letters commonly appearing in math/physics narration
  out = out.replace(/Ω/g, ' ohms ');
  out = out.replace(/π/g, ' pi ');
  out = out.replace(/λ/g, ' lambda ');
  out = out.replace(/θ/g, ' theta ');
  out = out.replace(/φ/g, ' phi ');
  out = out.replace(/ψ/g, ' sigh ');
  out = out.replace(/ω/g, ' omega ');
  out = out.replace(/Δ/g, ' delta ');
  out = out.replace(/Σ/g, ' sigma ');
  out = out.replace(/∞/g, ' infinity ');
  out = out.replace(/≈/g, ' is approximately ');
  out = out.replace(/≠/g, ' is not equal to ');
  out = out.replace(/≤/g, ' is less than or equal to ');
  out = out.replace(/≥/g, ' is greater than or equal to ');
  return out;
}

function expandMonarchs(text) {
  const nonI = Object.keys(ORDINALS)
    .filter((k) => k !== 'I')
    .sort((a, b) => b.length - a.length)
    .join('|');
  const reMulti = new RegExp(`\\b(${MONARCH_TITLES})[ \\t]+(${nonI})(?!['’])\\b`, 'g');
  let out = text.replace(reMulti, (m, title, roman) =>
    Object.hasOwn(ORDINALS, roman) ? `${title} ${ORDINALS[roman]}` : m,
  );
  // Gate bare Roman numeral I strictly to unambiguous regnal contexts (e.g. "Elizabeth I of England", "Pope Pius I,")
  const reFirst = new RegExp(`\\b(${MONARCH_TITLES})[ \\t]+I(?=[ \\t]+of\\b|[,.;:!?]|$)`, 'g');
  out = out.replace(reFirst, '$1 the First');
  return out;
}

function normalizeUnits(text) {
  let out = text;
  for (const [re, rep] of UNITS) out = out.replace(re, rep);
  return out;
}

/**
 * Normalize a narration script for General American English (en-US) TTS synthesis.
 * Returns { text, accent, replacements, warnings }.
 */
export function normalizeAmericanNarration(input, opts = {}) {
  const accent = opts.accent ?? 'en-US';
  if (
    opts.lexicon !== undefined &&
    (opts.lexicon === null || typeof opts.lexicon !== 'object' || Array.isArray(opts.lexicon))
  ) {
    throw new TypeError('lexicon must be a plain JSON object mapping terms to spoken strings');
  }
  const custom = Object.create(null);
  const escapeKey = (key) => key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (opts.lexicon) {
    for (const [k, v] of Object.entries(opts.lexicon)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (!k.trim() || typeof v !== 'string' || !/[\p{L}\p{N}]/u.test(v))
        throw new TypeError('lexicon terms and spoken forms must be nonempty strings');
      const key = k.normalize();
      const equivalent = new RegExp(`^${escapeKey(key)}$`, 'iu');
      if (Object.keys(custom).some((seen) => equivalent.test(seen) && custom[seen] !== v))
        throw new TypeError(`conflicting pronunciations for "${key}" in lexicon`);
      custom[key] = v;
    }
  }
  const builtin = Object.create(null);
  for (const [k, v] of Object.entries(AMERICAN_LEXICON)) builtin[k.toLowerCase()] = String(v);
  const merged = Object.assign(Object.create(null), builtin);
  for (const [k, v] of Object.entries(custom)) merged[k.toLowerCase()] = v;

  let text = String(input ?? '').normalize();
  const replacements = [];

  // 1. Apply custom lexicon entries first with token boundaries and immutable placeholders
  const customSlots = [];
  let marker = '@@HGLEX_';
  for (let id = 0; text.includes(marker); id++) marker = `@@HGLEX${id}_`;
  const customKeys = Object.keys(custom).sort((a, b) => b.length - a.length);
  // Claim source ranges longest first. No later rule can match a generated slot.
  if (customKeys.length) {
    const claimed = new Uint8Array(text.length);
    const spans = [];
    for (const key of customKeys) {
      const re = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}_])${escapeKey(key)}(?![\\p{L}\\p{M}\\p{N}_])`, 'giu');
      for (let match = re.exec(text); match; match = re.exec(text)) {
        const start = match.index;
        const end = start + match[0].length;
        if (claimed.subarray(start, end).includes(1)) {
          // A rejected phrase can overlap a later valid occurrence of the same phrase.
          re.lastIndex = start + (text.codePointAt(start) > 0xffff ? 2 : 1);
          continue;
        }
        claimed.fill(1, start, end);
        spans.push({ start, end, to: custom[key] });
      }
    }
    const pieces = [];
    let cursor = 0;
    for (const { start, end, to } of spans.sort((a, b) => a.start - b.start)) {
      pieces.push(text.slice(cursor, start), `${marker}${customSlots.length}@@`);
      customSlots.push(to);
      replacements.push({ from: text.slice(start, end), to, source: 'custom' });
      cursor = end;
    }
    text = pieces.join('') + text.slice(cursor);
  }

  // 2. Built-in multi-word / symbol expressions
  for (const [re, rep] of MULTIWORD_LEXICON) {
    if (re.test(text)) {
      re.lastIndex = 0;
      text = text.replace(re, (m) => {
        replacements.push({ from: m, to: rep, source: 'builtin' });
        return rep;
      });
    }
  }

  // 3. Scientific notation, currency magnitudes, math symbols, monarch ordinals, units
  text = expandScientificAndCurrency(text);
  text = expandMonarchs(text);
  text = normalizeUnits(text);

  // 4. Single-word American lexicon (preserves apostrophe-s possessives cleanly)
  const wholeWord = /(?<![\p{L}\p{M}\p{N}_])([A-Za-z][A-Za-z0-9]*)('s)?(?![\p{L}\p{M}\p{N}_])/gu;
  text = text.replace(wholeWord, (match, word, poss) => {
    const key = word.toLowerCase();
    // Avoid rewriting lowercase common words "un" or "fed" unless uppercase acronym
    if ((key === 'un' || key === 'eu') && word !== word.toUpperCase()) return match;
    if (key === 'fed' && word !== 'Fed' && word !== 'FED') return match;
    if (!Object.hasOwn(builtin, key)) return match;
    const hit = builtin[key];
    const out = poss ? `${hit}'s` : hit;
    if (out.toLowerCase() !== match.toLowerCase()) {
      replacements.push({ from: match, to: out, source: 'builtin' });
    }
    return out;
  });

  // Restore immutable custom lexicon slots
  text = text.replace(new RegExp(`${marker}([0-9]+)@@`, 'g'), (_, idx) => customSlots[Number(idx)]);

  // 5. Collapse extra whitespace while keeping paragraph pauses clean
  text = text
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ +([,.;:!?])/g, '$1')
    .trim();

  // 6. Audit for remaining high-risk tokens that neural TTS may mispronounce
  const warnings = auditPronunciation(text, merged);
  return { text, accent, replacements, warnings };
}

/** Flag remaining unfamiliar ALL-CAPS acronyms, camelCase identifiers, or raw symbols. */
export function auditPronunciation(text, knownMap = AMERICAN_LEXICON) {
  const warnings = [];
  const seen = new Set();

  // Unfamiliar ALL-CAPS words >= 3 chars (excluding hyphenated phonetic respellings like G-P-U)
  for (const m of text.matchAll(/(?<![A-Za-z-])([A-Z]{3,})(?![A-Za-z-])/g)) {
    const tok = m[1];
    if (KNOWN_SAFE_CAPS.has(tok) || Object.hasOwn(knownMap, tok.toLowerCase()) || seen.has(tok)) continue;
    seen.add(tok);
    warnings.push({
      token: tok,
      reason: 'unfamiliar ALL-CAPS token; add to --lexicon as spaced letters (A-B-C) or phonetic word',
    });
  }

  // camelCase or snake_case identifiers left in narration
  for (const m of text.matchAll(/\b([a-z]+[A-Z][A-Za-z0-9]*|[a-z]+_[a-z0-9_]+)\b/g)) {
    const tok = m[1];
    if (seen.has(tok)) continue;
    seen.add(tok);
    warnings.push({
      token: tok,
      reason: 'code identifier in narration; rewrite into spoken words or add to --lexicon',
    });
  }

  // Raw URLs or file paths
  for (const m of text.matchAll(/https?:\/\/\S+|\b[\w-]+\.(?:py|mjs|json|toml|md|sh|rs|ts)\b/g)) {
    const tok = m[0];
    if (seen.has(tok)) continue;
    seen.add(tok);
    warnings.push({
      token: tok,
      reason: 'URL or filename in narration; rewrite into natural spoken phrasing',
    });
  }

  return warnings;
}

function cliMain(argv) {
  let text = null;
  let file = null;
  let lexiconPath = null;
  let accent = 'en-US';
  let auditOnly = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--text') text = argv[++i];
    else if (a === '--file') file = argv[++i];
    else if (a === '--lexicon') lexiconPath = argv[++i];
    else if (a === '--accent') accent = argv[++i];
    else if (a === '--audit') auditOnly = true;
    else if (a === '--help' || a === '-h') {
      process.stderr.write(
        'usage: node pronounce.mjs (--text "..." | --file script.txt) [--lexicon custom.json] [--accent en-US] [--audit]\n',
      );
      return 0;
    }
  }
  if (text == null && file == null) {
    process.stderr.write('error: pass --text "..." or --file script.txt\n');
    return 2;
  }
  const raw = text ?? readFileSync(file, 'utf8');
  const lexicon = lexiconPath ? JSON.parse(readFileSync(lexiconPath, 'utf8')) : {};
  const result = normalizeAmericanNarration(raw, { accent, lexicon });
  process.stdout.write(
    `${JSON.stringify(auditOnly ? { ok: true, accent: result.accent, warnings: result.warnings, replacementCount: result.replacements.length } : { ok: true, ...result }, null, 2)}\n`,
  );
  return 0;
}

function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1]));
  } catch {
    return fileURLToPath(import.meta.url) === resolve(process.argv[1]);
  }
}

if (isMainModule()) {
  process.exitCode = cliMain(process.argv.slice(2));
}
