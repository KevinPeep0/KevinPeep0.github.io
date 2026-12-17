import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scanText } from './sensibles.mjs';

// Fake secrets are assembled at run time so repository scanners do not flag them.
const glue = (...parts) => parts.join('');

const BLOCKED = [
  ['email', 'Escribe a nombre@example.com'],
  ['encoded email', 'https://example.com/?u=nombre%40example.com'],
  ['email with a hidden character', 'nombre@exam\u200Bple.com'],
  ['mobile number', 'Llama al 612 345 678'],
  ['mobile number in pairs', 'Tel. 612 34 56 78'],
  ['number with prefix', '+34 612345678'],
  ['foreign number', '+44 20 7946 0958'],
  ['DNI', 'DNI 12345678Z'],
  ['DNI with dots', '12.345.678-Z'],
  ['NIE', 'X1234567L'],
  ['Windows user path', 'C:\\Users\\alguien\\Documents'],
  ['Windows user path with slashes', 'c:/users/alguien/x'],
  ['Spanish user path', 'D:\\Usuarios\\alguien'],
  ['Unix user path', '/home/alguien/x'],
  ['password', 'Contraseña: hola'],
  ['English password', 'password=hola'],
  ['access key in Spanish', 'La clave del PLC: hola'],
  ['API key', 'api_key = abc'],
  ['GitHub token', glue('gh', 'p_', 'a1B2'.repeat(9))],
  ['AWS key', glue('AK', 'IA', 'ABCD'.repeat(4))],
  ['Google key', glue('AI', 'za', 'a'.repeat(35))],
  ['JWT', glue('ey', 'JhbGciOiJI', '.ey', 'JzdWIiOiIx', '.abcdefghijk')],
  ['service_role', 'la service_role del proyecto'],
  ['private key', glue('-----BEGIN ', 'PRIVATE KEY-----')],
];
for (const [name, text] of BLOCKED) {
  test(`blocks: ${name}`, () => {
    const { errors } = scanText(`limpio\n${text}`);
    assert.ok(errors.length > 0);
    assert.equal(errors[0].line, 2);
  });
}

test('never repeats the secret in the message', () => {
  const { errors } = scanText('Contraseña: Sup3rSecreta');
  assert.ok(!JSON.stringify(errors).includes('Sup3rSecreta'));
});

test('leaves ordinary PLC text alone', () => {
  const text = [
    'CPU 1214C DC/DC/DC, 6ES7214-1AG40-0XB0, entrada %I0.0, T#3s',
    'Punto clave: el TON arranca con S7-1200 V4.2 en 2026-12-10',
    'https://support.industry.siemens.com/cs/document/109759862',
    'Decisiones clave del programa y la contraseña es obligatoria',
    'Contó 1500 piezas en 120 minutos',
  ].join('\n');
  assert.deepEqual(scanText(text), { errors: [], warnings: [] });
});

const WARNED = [
  ['IP address', 'PLC en 192.168.0.1'],
  ['Siemens AG', 'Manual de Siemens AG'],
  ['SCE', 'Guía SCE 031'],
  ['copyright sign', '© 2020'],
  ['private term without accents or capitals', 'hecho en el INSTITUTO inventádo'],
];
for (const [name, text] of WARNED) {
  test(`warns: ${name}`, () => {
    const { errors, warnings } = scanText(text, ['Instituto Inventado']);
    assert.deepEqual(errors, []);
    assert.equal(warnings.length, 1);
    assert.equal(warnings[0].line, 1);
  });
}

test('matches private terms as whole words only', () => {
  assert.deepEqual(scanText('Una analítica', ['Ana']).warnings, []);
});
