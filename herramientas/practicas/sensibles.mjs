// Looks for personal data and secrets in text. It helps a human review; it does not
// replace it. Messages never repeat what was found.

const BLOCKING = [
  ['un email', /(?<![\w.+-])[\w.+-]+@[\w-]+(?:\.[\w-]+)+/],
  ['un teléfono', /(?<![\w.])[6-9]\d{2}[\s.-]?(?:\d{3}[\s.-]?\d{3}|\d{2}[\s.-]?\d{2}[\s.-]?\d{2})(?!\w|[.,]\d)/],
  ['un teléfono', /\+\d{1,3}(?:[\s.-]?\d){7,12}(?!\d)/],
  ['un DNI', /\b\d{2}\.?\d{3}\.?\d{3}(?:-?[a-z]| ?-? ?[A-Z])\b/],
  ['un NIE', /\b[XYZ][-\s]?\d{7}[-\s]?[A-Z]\b/i],
  ['un IBAN', /\b[A-Z]{2}\d{2}(?:[ -]?[A-Z0-9]{4}){3,7}(?:[ -]?[A-Z0-9]{1,3})?\b/],
  ['una ruta de red', /(?<![\w\\])\\\\[\w.-]+\\\w/],
  ['una ruta de usuario del PC', /\b[a-z]:[\\/]+(?:users|usuarios)[\\/]|(?<![\w.])\/(?:home|Users)\/\w/i],
  ['una contraseña o clave', /(?:contraseñas?|passwords?|passwd|pwd|api[\s_-]?keys?|access[\s_-]?tokens?|tokens?|secrets?)["']?\s*[:=]\s*\S/i],
  ['una contraseña o clave', /(?:^\W*|\b(?:la|mi|su|una)\s+)claves?(?:\s+(?:de|del|privada|secreta|api|wifi)\b[^:=]{0,30})?\s*[:=]\s*\S/i],
  ['una contraseña o clave', /(?:contraseña|password)\s+(?:es|era|is)\s+(?=\S*\d)\S/i],
  ['una contraseña o clave', /\bbearer\s+[\w.~+/-]{12,}|[?&](?:sig|signature|key|auth)=\S/i],
  ['una dirección secreta de Slack', /hooks\.slack\.com\/services\//i],
  ['una clave de Supabase', /service_role|\bsb_secret_/i],
  ['una clave de servicio', /\b(?:gh[pousr]_\w{20,}|github_pat_\w{20,}|AKIA[A-Z0-9]{16}|AIza[\w-]{35}|sk-[\w-]{20,}|xox[abprs]-[\w-]{10,})/],
  ['un token de sesión', /\beyJ[\w-]{6,}\.eyJ[\w-]{6,}\./],
  ['una clave privada', /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
];

const WARNING = [
  ['una dirección IP', /(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?![\d.])/],
  ['una dirección MAC', /\b(?:[\da-f]{2}[:-]){5}[\da-f]{2}\b/i],
  ['«Siemens AG»: comprueba que no es material copiado', /siemens\s+ag\b/i],
  ['«SCE»: los documentos de Siemens SCE se enlazan, no se copian', /\bSCE\b/],
  ['«©»: comprueba que no es material con copyright', /©/],
];

const INVISIBLE = /[\u00AD\u200B-\u200F\u2060\uFEFF]/g;

/** Undoes tricks that hide data from the patterns, such as zero-width characters or %40. */
function normalize(text) {
  return text.normalize('NFKC').replace(INVISIBLE, '').replace(/。/g, '.').replace(/%40/g, '@').replace(/%5C/gi, '\\').replace(/%2F/gi, '/');
}

const fold = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

function privateRule(term) {
  const escaped = fold(normalize(term)).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return [`un término de tu lista privada («${term}»)`, new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'u')];
}

function matches(rules, text, line) {
  const names = rules.filter(([, pattern]) => pattern.test(text)).map(([name]) => name);
  return [...new Set(names)].map((name) => ({ line, message: `Parece haber ${name}.` }));
}

/** @returns {{ errors: object[], warnings: object[] }} */
export function scanText(source, privateTerms = []) {
  const privateRules = privateTerms.map(privateRule);
  const lines = source.split(/\r?\n/).map(normalize);
  return {
    errors: lines.flatMap((text, index) => matches(BLOCKING, text, index + 1)),
    warnings: lines.flatMap((text, index) => [
      ...matches(WARNING, text, index + 1),
      ...matches(privateRules, fold(text), index + 1),
    ]),
  };
}
