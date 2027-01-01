// Shared test fixtures: a throwaway site root with one practice in it.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import { findChrome } from './chrome.mjs';
import { ROOT } from './comun.mjs';

export const TEMPLATE = join(ROOT, 'plantillas', 'ficha.md');
export const SLUG = 'practica-00-prueba';

export const FICHA = `---
# datos
slug: ${SLUG}   # igual que la carpeta
titulo: "Cinta con contador: lote de 5 cajas"
fecha: 2026-12-10
proyecto_padre: formacion-plc-s7-1200
areas: [automatizacion, programacion]
etiquetas: [TIA Portal V16, S7-1200]
estado: done
idioma: es
portada: capturas/01_escena.png
---

# Resumen (máx. 1200 caracteres; 2-3 frases)
Una cinta cuenta cajas y para al llegar a cinco.

# Reto
Contar cajas <sin> perder ninguna.

# Cómo lo resolví
- Un contador CTU con flanco
  de subida.
- Dos segmentos.

# Problemas y cómo los resolví
1. Contaba doble → rebote del sensor → flanco de subida → veinte cajas seguidas.

# Resultado
Cuenta cinco cajas y para.

# Qué aprendí
A filtrar rebotes.

# Relación con la industria
Se usa en líneas de envasado.

# Evidencias
## Capturas (en capturas/)
| Archivo | Qué muestra | Texto alternativo (alt) |
|---|---|---|
| 01_escena.png | Escena general | Cinta con cinco cajas |
| 02_programa.png | Programa en TIA | Segmento con un CTU |

## Clips (en clips/)
| Archivo | Qué debe verse | Duración |
|---|---|---|
| 01_ciclo.mp4 | El ciclo completo | 10 s |

## Enlaces (opcional)
- Código o exportación en GitHub: https://github.com/ejemplo/cinta
- Documentación externa (enlazar, no copiar):
`;

const DATA_JS = `window.SiteData = Object.freeze({
  areas: Object.freeze({ programacion: 'Programación', automatizacion: 'Automatización', ia: 'IA' }),
  projects: Object.freeze([{ slug: 'formacion-plc-s7-1200', title: 'Formación PLC S7-1200' }]),
});`;

/** Replaces text and fails loudly if the fixture no longer contains it. */
export function swap(text, from, to) {
  if (!text.includes(from)) throw new Error(`Fixture text not found: ${from}`);
  return text.replace(from, () => to);
}

function pngChunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const size = Buffer.alloc(4);
  size.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([size, body, crc]);
}

/** Solid grey PNG carrying a text chunk, to prove metadata is dropped. */
export function makePng(width = 40, height = 20, note = 'METADATO-OCULTO') {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth; colour type 0 = greyscale
  const pixels = Buffer.alloc((width + 1) * height, 0x80);
  for (let y = 0; y < height; y += 1) pixels[y * (width + 1)] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('tEXt', Buffer.from(`Comment\0${note}`, 'latin1')),
    pngChunk('IDAT', deflateSync(pixels)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

export function box(type, ...payload) {
  const body = Buffer.concat(payload);
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length + 8, 0);
  head.write(type, 4, 'latin1');
  return Buffer.concat([head, body]);
}

function track(handler) {
  const tkhd = Buffer.alloc(84);
  tkhd.writeUInt32BE(1280 * 65536, 76);
  tkhd.writeUInt32BE(720 * 65536, 80);
  const hdlr = Buffer.alloc(24);
  hdlr.write(handler, 8, 'latin1');
  return box('trak', box('tkhd', tkhd), box('mdia', box('hdlr', hdlr)));
}

/** Minimal MP4 structure: enough for the probe, not playable. */
export function makeMp4({ seconds = 10, tracks = ['vide'], version = 0 } = {}) {
  const mvhd = Buffer.alloc(version === 1 ? 112 : 100);
  mvhd[0] = version;
  if (version === 1) {
    mvhd.writeUInt32BE(1000, 20);
    mvhd.writeBigUInt64BE(BigInt(seconds * 1000), 24);
  } else {
    mvhd.writeUInt32BE(1000, 12);
    mvhd.writeUInt32BE(seconds * 1000, 16);
  }
  return Buffer.concat([
    box('ftyp', Buffer.from('isom\0\0\0\0', 'latin1')),
    box('moov', box('mvhd', mvhd), ...tracks.map(track), box('udta', Buffer.from('TITULO-OCULTO'))),
    box('uuid', Buffer.from('XMP-OCULTO')),
    box('mdat', Buffer.from('FOTOGRAMAS')),
  ]);
}

/** HTML of a local page after its scripts have run. */
export function dumpDom(path) {
  const profile = mkdtempSync(join(tmpdir(), 'practica-dom-'));
  const args = ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--virtual-time-budget=2000', '--dump-dom', pathToFileURL(path).href];
  const { stdout, error } = spawnSync(findChrome(), args, { encoding: 'utf8', timeout: 30_000 });
  rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  if (error) throw error;
  return stdout;
}

/** Creates the temp site and removes it when the test ends. */
export function makeSite(t, { ficha = FICHA, files = {}, privado = 'Instituto Inventado\n' } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'practica-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, 'evidencias', SLUG);
  for (const path of [join(root, 'js'), join(root, 'plantillas'), join(dir, 'capturas'), join(dir, 'clips')]) {
    mkdirSync(path, { recursive: true });
  }
  writeFileSync(join(root, 'js', 'data.js'), DATA_JS);
  for (const name of ['ficha.md', 'practica.html']) copyFileSync(join(ROOT, 'plantillas', name), join(root, 'plantillas', name));
  if (privado !== null) writeFileSync(join(root, 'evidencias', '.privado.txt'), privado);
  if (ficha !== null) writeFileSync(join(dir, 'ficha.md'), ficha);
  const media = {
    'capturas/01_escena.png': makePng(),
    'capturas/02_programa.png': makePng(),
    'clips/01_ciclo.mp4': makeMp4(),
    ...files,
  };
  for (const [path, content] of Object.entries(media)) {
    if (content !== null) writeFileSync(join(dir, path), content);
  }
  return { root, dir, slug: SLUG };
}
