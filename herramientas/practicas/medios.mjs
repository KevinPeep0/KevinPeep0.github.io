// Reads image and MP4 files by content, without external programs.

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const JPEG_SIGNATURE = Buffer.from([0xff, 0xd8, 0xff]);
const CONTAINERS = ['moov', 'trak', 'mdia', 'minf', 'stbl'];
const MAX_DEPTH = 8;
// What a player needs. Any other box may hold titles, locations or editor data.
const PLAYBACK_BOXES = [
  ...CONTAINERS, 'ftyp', 'styp', 'mdat', 'moof', 'mfra', 'sidx', 'mvex',
  'mvhd', 'tkhd', 'tref', 'edts', 'mdhd', 'hdlr', 'elng', 'vmhd', 'nmhd', 'dinf',
  'stsd', 'stts', 'stss', 'ctts', 'cslg', 'stsc', 'stsz', 'stz2', 'stco', 'co64', 'sdtp', 'sgpd', 'sbgp',
];
const DATED_BOXES = ['mvhd', 'tkhd', 'mdhd'];
const HANDLER_NAME_AT = 24;
const NOT_MP4 = 'El archivo no es un MP4 válido o está dañado.';

/** @returns {'image/png'|'image/jpeg'|null} */
export function imageType(data) {
  if (data.subarray(0, 8).equals(PNG_SIGNATURE)) return 'image/png';
  if (data.subarray(0, 3).equals(JPEG_SIGNATURE)) return 'image/jpeg';
  return null;
}

/** Walks the MP4 boxes. start/end delimit the box content. */
function* walkBoxes(data, from = 0, to = data.length, parents = []) {
  if (parents.length > MAX_DEPTH) throw new Error(NOT_MP4);
  let offset = from;
  while (offset < to) {
    if (offset + 8 > to) throw new Error(NOT_MP4);
    const type = data.toString('latin1', offset + 4, offset + 8);
    let size = data.readUInt32BE(offset);
    let header = 8;
    if (size === 1) {
      if (offset + 16 > to) throw new Error(NOT_MP4);
      size = Number(data.readBigUInt64BE(offset + 8));
      header = 16;
    } else if (size === 0) {
      size = to - offset;
    }
    if (size < header || offset + size > to) throw new Error(NOT_MP4);
    const box = { type, offset, start: offset + header, end: offset + size, parent: parents.at(-1) };
    yield box;
    if (CONTAINERS.includes(type)) yield* walkBoxes(data, box.start, box.end, [...parents, type]);
    offset = box.end;
  }
}

function readDuration(content) {
  const [scaleAt, length] = content[0] === 1 ? [20, 32] : [12, 20];
  if (content.length < length) throw new Error(NOT_MP4);
  const scale = content.readUInt32BE(scaleAt);
  const units = content[0] === 1 ? Number(content.readBigUInt64BE(24)) : content.readUInt32BE(16);
  return scale ? units / scale : 0;
}

/** Display size, stored as 16.16 fixed point in the last 8 bytes. Audio tracks say 0×0. */
function readSize(content) {
  if (content.length < 8) throw new Error(NOT_MP4);
  return {
    width: Math.round(content.readUInt32BE(content.length - 8) / 65536),
    height: Math.round(content.readUInt32BE(content.length - 4) / 65536),
  };
}

export function probeMp4(data) {
  const boxes = [...walkBoxes(data)];
  const contents = (type) => boxes.filter((box) => box.type === type).map((box) => data.subarray(box.start, box.end));
  const [movie] = contents('mvhd');
  if (boxes[0]?.type !== 'ftyp' || !movie) throw new Error(NOT_MP4);
  const duration = readDuration(movie);
  if (!duration) throw new Error('No se puede leer la duración del MP4.');
  const { width, height } = contents('tkhd').map(readSize).find((size) => size.width && size.height) ?? { width: 0, height: 0 };
  // Some files repeat hdlr inside minf; only the one in mdia tells the kind of track.
  const handlers = boxes.filter(({ type, parent }) => type === 'hdlr' && parent === 'mdia')
    .map(({ start }) => data.toString('latin1', start + 8, start + 12));
  return { duration, width, height, handlers };
}

/** Returns a copy with the metadata blanked. Sizes stay equal so the video offsets remain valid. */
export function stripMp4Metadata(data) {
  const clean = Buffer.from(data);
  for (const { type, offset, start, end } of walkBoxes(data)) {
    if (!PLAYBACK_BOXES.includes(type)) {
      clean.write('free', offset + 4, 'latin1');
      clean.fill(0, start, end);
    } else if (DATED_BOXES.includes(type)) {
      // Creation and modification dates follow the version byte and flags.
      clean.fill(0, start + 4, Math.min(end, start + (data[start] === 1 ? 20 : 12)));
    } else if (type === 'hdlr' && end - start > HANDLER_NAME_AT) {
      clean.fill(0, start + HANDLER_NAME_AT, end);
    }
  }
  return clean;
}
