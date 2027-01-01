// Converts images to WebP (or JPEG) with the installed Chrome, running hidden.
// Redrawing the pixels on a canvas also drops all metadata (EXIF, GPS, author).
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const MAX_SIDE = 1920;
const BACKGROUND = '#0a0d10'; // Site background, for transparent images saved as JPEG.
const QUALITY = 0.9; // High: captures contain small text.
const TIMEOUT_MS = 30_000;

export function findChrome() {
  const bases = [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA];
  const candidates = [
    process.env.CHROME_PATH,
    ...bases.filter(Boolean).map((base) => join(base, 'Google', 'Chrome', 'Application', 'chrome.exe')),
  ];
  const found = candidates.find((path) => path && existsSync(path));
  if (!found) throw new Error('No encuentro Chrome. Indica su ruta en la variable CHROME_PATH.');
  return found;
}

function withTimeout(promise, message) {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), TIMEOUT_MS);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

/** Chrome prints the address of its control socket when it is ready. */
function waitForEndpoint(chrome) {
  return new Promise((resolve, reject) => {
    let output = '';
    chrome.stderr.on('data', (chunk) => {
      output += chunk;
      const match = output.match(/DevTools listening on (ws:\/\/\S+)/);
      if (match) resolve(match[1]);
    });
    chrome.once('error', reject);
    chrome.once('exit', () => reject(new Error('Chrome se ha cerrado antes de tiempo.')));
  });
}

async function connect(endpoint) {
  const socket = new WebSocket(endpoint);
  const pending = new Map();
  let nextId = 0;
  const failAll = () => {
    pending.forEach(({ reject }) => reject(new Error('Se ha perdido la conexión con Chrome.')));
    pending.clear();
  };
  socket.addEventListener('message', ({ data }) => {
    const { id, result, error } = JSON.parse(data);
    const request = pending.get(id);
    if (!request) return;
    pending.delete(id);
    if (error) request.reject(new Error(error.message));
    else request.resolve(result);
  });
  socket.addEventListener('close', failAll);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', () => reject(new Error('No se puede conectar con Chrome.')), { once: true });
  });
  return {
    send: (method, params = {}, sessionId = undefined) => new Promise((resolve, reject) => {
      nextId += 1;
      pending.set(nextId, { resolve, reject });
      socket.send(JSON.stringify({ id: nextId, method, params, sessionId }));
    }),
    close: () => socket.close(),
  };
}

/** Runs inside the page: it is sent to Chrome as source code. */
/* node:coverage disable */
async function convertInPage(base64, type, { maxSide, quality, output, crop, background }) {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  const bitmap = await createImageBitmap(new Blob([bytes], { type }));
  const scale = crop
    ? Math.max(crop.width / bitmap.width, crop.height / bitmap.height)
    : Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const drawn = { width: Math.max(1, Math.round(bitmap.width * scale)), height: Math.max(1, Math.round(bitmap.height * scale)) };
  const { width, height } = crop ?? drawn;
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  if (output === 'image/jpeg') {
    context.fillStyle = background;
    context.fillRect(0, 0, width, height);
  }
  context.drawImage(bitmap, (width - drawn.width) / 2, (height - drawn.height) / 2, drawn.width, drawn.height);
  const blob = await canvas.convertToBlob({ type: output, quality });
  if (blob.type !== output) throw new Error('Chrome no ha generado el formato pedido.');
  const url = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  return { base64: url.slice(url.indexOf(',') + 1), width, height };
}
/* node:coverage enable */

async function convertOne(client, sessionId, { name, type, data, output = 'image/webp', crop = null }) {
  const options = { maxSide: MAX_SIDE, quality: QUALITY, output, crop, background: BACKGROUND };
  const args = [data.toString('base64'), type, options].map((arg) => JSON.stringify(arg)).join(',');
  const evaluation = client.send('Runtime.evaluate', {
    expression: `(${convertInPage})(${args})`,
    awaitPromise: true,
    returnByValue: true,
  }, sessionId);
  const { result, exceptionDetails } = await withTimeout(evaluation, `Chrome tarda demasiado en convertir ${name}.`);
  if (exceptionDetails) throw new Error(`Chrome no puede leer la imagen ${name}: puede estar dañada.`);
  const { base64, width, height } = result.value;
  return { data: Buffer.from(base64, 'base64'), width, height };
}

async function stopChrome(chrome, client, profile) {
  if (chrome.exitCode === null && chrome.pid) {
    const closed = new Promise((resolve) => { chrome.once('exit', resolve); });
    // A normal close lets Chrome release its files; killing it is the fallback.
    const asked = client ? client.send('Browser.close') : Promise.reject(new Error('Sin conexión.'));
    await withTimeout(asked.then(() => closed), 'Chrome no se cierra.').catch(() => chrome.kill());
    await closed;
  }
  client?.close();
  try {
    // Windows keeps the files locked for a moment; unlike rmSync, rm waits and retries.
    await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  } catch (error) {
    console.warn(`No se ha podido borrar la carpeta temporal ${profile}: ${error.code}`);
  }
}

/**
 * @param {{ name: string, type: string, data: Buffer, output?: string, crop?: {width: number, height: number} }[]} images
 *   crop: exact size to fill; without it the image only shrinks to fit
 * @returns {Promise<{ data: Buffer, width: number, height: number }[]>}
 */
export async function convertImages(images) {
  const executable = findChrome();
  const profile = mkdtempSync(join(tmpdir(), 'practica-chrome-'));
  const chrome = spawn(executable, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking',
    'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true });
  let client;
  try {
    const endpoint = await withTimeout(waitForEndpoint(chrome), 'Chrome no responde.');
    client = await withTimeout(connect(endpoint), 'Chrome no responde.');
    const { targetId } = await client.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await client.send('Target.attachToTarget', { targetId, flatten: true });
    const converted = [];
    for (const image of images) converted.push(await convertOne(client, sessionId, image));
    return converted;
  } finally {
    await stopChrome(chrome, client, profile);
  }
}
