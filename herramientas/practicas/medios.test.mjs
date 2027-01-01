import assert from 'node:assert/strict';
import { test } from 'node:test';
import { box, makeMp4, makePng } from './ayudas-test.mjs';
import { imageType, probeMp4, stripMp4Metadata } from './medios.mjs';

test('identifies images by content', () => {
  assert.equal(imageType(makePng()), 'image/png');
  assert.equal(imageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), 'image/jpeg');
  assert.equal(imageType(Buffer.from('<svg/>')), null);
});

test('reads duration, size and tracks', () => {
  const expected = { duration: 10, width: 1280, height: 720, handlers: ['vide'] };
  assert.deepEqual(probeMp4(makeMp4()), expected);
  assert.deepEqual(probeMp4(makeMp4({ version: 1 })), expected);
  assert.deepEqual(probeMp4(makeMp4({ tracks: ['vide', 'soun'] })).handlers, ['vide', 'soun']);
});

test('reads boxes with 64-bit and open-ended sizes', () => {
  const large = Buffer.alloc(16);
  large.writeUInt32BE(1, 0);
  large.write('free', 4, 'latin1');
  large.writeBigUInt64BE(16n, 8);
  const open = box('mdat', Buffer.from('x'));
  open.writeUInt32BE(0, 0);
  assert.equal(probeMp4(Buffer.concat([makeMp4(), large, open])).duration, 10);
});

test('rejects files that are not a readable MP4', () => {
  assert.throws(() => probeMp4(Buffer.from('no soy un vídeo')), /MP4/);
  assert.throws(() => probeMp4(box('ftyp', Buffer.from('isom'))), /MP4/);
  assert.throws(() => probeMp4(makeMp4().subarray(0, 60)), /MP4/);
  assert.throws(() => probeMp4(makeMp4({ seconds: 0 })), /duración/);
});

test('rejects boxes nested without end', () => {
  let nested = box('moov');
  for (let depth = 0; depth < 5000; depth += 1) nested = box('moov', nested);
  assert.throws(() => probeMp4(Buffer.concat([box('ftyp'), nested])), /MP4/);
});

test('clears dates, program names and unknown boxes at any level', () => {
  const dated = Buffer.alloc(100, 0x11);
  dated.fill(0, 0, 4);
  const handler = Buffer.concat([Buffer.alloc(8), Buffer.from('vide'), Buffer.alloc(12), Buffer.from('PC-OCULTO\0')]);
  const inner = box('minf', box('udta', Buffer.from('GPS-OCULTO')), box('stbl', box('stsd', Buffer.from('CODEC')), box('xtra', Buffer.from('OCULTO'))));
  const clean = stripMp4Metadata(Buffer.concat([
    box('ftyp'),
    box('moov', box('mvhd', dated), box('trak', box('tkhd', dated), box('mdia', box('mdhd', dated), box('hdlr', handler), inner))),
  ]));

  assert.ok(!clean.toString('latin1').includes('OCULTO'));
  assert.ok(clean.includes('CODEC'));
  assert.deepEqual(probeMp4(clean).handlers, ['vide']);
  for (const type of ['mvhd', 'tkhd', 'mdhd']) {
    const start = clean.indexOf(type) + 4;
    assert.ok(clean.subarray(start + 4, start + 12).every((byte) => byte === 0), type);
    assert.equal(clean[start + 12], 0x11, type);
  }
});

test('clears metadata without moving the video data', () => {
  const original = makeMp4();
  const clean = stripMp4Metadata(original);
  const text = clean.toString('latin1');

  assert.ok(!text.includes('OCULTO'));
  assert.equal(clean.length, original.length);
  assert.equal(clean.indexOf('FOTOGRAMAS'), original.indexOf('FOTOGRAMAS'));
  assert.equal(probeMp4(clean).duration, 10);
  assert.ok(original.toString('latin1').includes('TITULO-OCULTO'));
});
