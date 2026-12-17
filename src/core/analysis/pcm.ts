import { open } from 'node:fs/promises';

// Minimal, dependency-free PCM readers for WAV and AIFF/AIFC. Used for analysis (mono, decimated)
// and for converting AIFF to WAV for the playback engine (Chromium cannot decode AIFF).

export interface PcmInfo {
  container: 'wav' | 'aiff';
  sampleRate: number;
  channels: number;
  bitsPerSample: number;
  float: boolean;
  bigEndian: boolean;
  dataOffset: number;
  dataBytes: number;
  frames: number;
}

function readExtended80(buf: Buffer, off: number): number {
  // IEEE 754 80-bit extended precision (AIFF sample rate)
  const exp = ((buf[off] & 0x7f) << 8) | buf[off + 1];
  const hi = buf.readUInt32BE(off + 2);
  const lo = buf.readUInt32BE(off + 6);
  if (exp === 0 && hi === 0 && lo === 0) return 0;
  const sign = buf[off] & 0x80 ? -1 : 1;
  return sign * (hi * Math.pow(2, exp - 16383 - 31) + lo * Math.pow(2, exp - 16383 - 63));
}

export async function readPcmInfo(path: string): Promise<PcmInfo> {
  const fh = await open(path, 'r');
  try {
    const size = (await fh.stat()).size;
    const head = Buffer.alloc(12);
    await fh.read(head, 0, 12, 0);
    const id = head.toString('ascii', 0, 4);
    if (id === 'RIFF' || id === 'RF64') {
      if (head.toString('ascii', 8, 12) !== 'WAVE') throw new Error('Not a WAVE file');
      let pos = 12;
      let fmt: Omit<PcmInfo, 'dataOffset' | 'dataBytes' | 'frames'> | null = null;
      let ds64Data = 0;
      while (pos + 8 <= size) {
        const ch = Buffer.alloc(8);
        await fh.read(ch, 0, 8, pos);
        const cid = ch.toString('ascii', 0, 4);
        let clen = ch.readUInt32LE(4);
        if (cid === 'ds64') {
          const b = Buffer.alloc(Math.min(clen, 28));
          await fh.read(b, 0, b.length, pos + 8);
          ds64Data = Number(b.readBigUInt64LE(8));
        } else if (cid === 'fmt ') {
          const b = Buffer.alloc(Math.min(clen, 40));
          await fh.read(b, 0, b.length, pos + 8);
          let tag = b.readUInt16LE(0);
          const channels = b.readUInt16LE(2);
          const sampleRate = b.readUInt32LE(4);
          const bits = b.readUInt16LE(14);
          if (tag === 0xfffe && b.length >= 26) tag = b.readUInt16LE(24); // WAVE_FORMAT_EXTENSIBLE subformat
          if (tag !== 1 && tag !== 3) throw new Error(`Unsupported WAV encoding (format tag ${tag})`);
          fmt = { container: 'wav', sampleRate, channels, bitsPerSample: bits, float: tag === 3, bigEndian: false };
        } else if (cid === 'data') {
          if (!fmt) throw new Error('WAV data before fmt chunk');
          if (clen === 0xffffffff && ds64Data) clen = ds64Data;
          const dataBytes = Math.min(clen, size - (pos + 8));
          const frameBytes = (fmt.bitsPerSample / 8) * fmt.channels;
          return { ...fmt, dataOffset: pos + 8, dataBytes, frames: Math.floor(dataBytes / frameBytes) };
        }
        pos += 8 + clen + (clen % 2);
      }
      throw new Error('WAV data chunk not found');
    }
    if (id === 'FORM') {
      const form = head.toString('ascii', 8, 12);
      if (form !== 'AIFF' && form !== 'AIFC') throw new Error('Not an AIFF file');
      let pos = 12;
      let comm: Omit<PcmInfo, 'dataOffset' | 'dataBytes' | 'frames'> & { frames: number } | null = null;
      while (pos + 8 <= size) {
        const ch = Buffer.alloc(8);
        await fh.read(ch, 0, 8, pos);
        const cid = ch.toString('ascii', 0, 4);
        const clen = ch.readUInt32BE(4);
        if (cid === 'COMM') {
          const b = Buffer.alloc(Math.min(clen, 64));
          await fh.read(b, 0, b.length, pos + 8);
          const channels = b.readUInt16BE(0);
          const frames = b.readUInt32BE(2);
          const bits = b.readUInt16BE(6);
          const sampleRate = readExtended80(b, 8);
          let bigEndian = true;
          let float = false;
          if (form === 'AIFC' && b.length >= 22) {
            const comp = b.toString('ascii', 18, 22);
            if (comp === 'sowt') bigEndian = false;
            else if (comp === 'fl32' || comp === 'FL32') float = true;
            else if (comp !== 'NONE' && comp !== 'twos') throw new Error(`Unsupported AIFC compression ${comp}`);
          }
          comm = { container: 'aiff', sampleRate, channels, bitsPerSample: bits, float, bigEndian, frames };
        } else if (cid === 'SSND') {
          if (!comm) throw new Error('AIFF SSND before COMM');
          const b = Buffer.alloc(8);
          await fh.read(b, 0, 8, pos + 8);
          const offset = b.readUInt32BE(0);
          const dataOffset = pos + 16 + offset;
          const frameBytes = Math.ceil(comm.bitsPerSample / 8) * comm.channels;
          const dataBytes = Math.min(clen - 8 - offset, size - dataOffset, comm.frames * frameBytes);
          return { ...comm, dataOffset, dataBytes, frames: Math.floor(dataBytes / frameBytes) };
        }
        pos += 8 + clen + (clen % 2);
      }
      throw new Error('AIFF sound data not found');
    }
    throw new Error('Unknown PCM container');
  } finally {
    await fh.close();
  }
}

function sampleReader(info: PcmInfo): (buf: Buffer, off: number) => number {
  const bytes = Math.ceil(info.bitsPerSample / 8);
  if (info.float) {
    if (bytes === 4) return info.bigEndian ? (b, o) => b.readFloatBE(o) : (b, o) => b.readFloatLE(o);
    if (bytes === 8) return info.bigEndian ? (b, o) => b.readDoubleBE(o) : (b, o) => b.readDoubleLE(o);
  }
  switch (bytes) {
    case 1:
      return info.container === 'wav' ? (b, o) => (b[o] - 128) / 128 : (b, o) => b.readInt8(o) / 128;
    case 2:
      return info.bigEndian ? (b, o) => b.readInt16BE(o) / 32768 : (b, o) => b.readInt16LE(o) / 32768;
    case 3:
      return info.bigEndian ? (b, o) => b.readIntBE(o, 3) / 8388608 : (b, o) => b.readIntLE(o, 3) / 8388608;
    case 4:
      return info.bigEndian ? (b, o) => b.readInt32BE(o) / 2147483648 : (b, o) => b.readInt32LE(o) / 2147483648;
  }
  throw new Error(`Unsupported bit depth ${info.bitsPerSample}`);
}

/**
 * Stream-decodes a PCM file to mono at roughly `targetRate` using integer decimation with averaging.
 * Memory use is bounded by the output size (about 44 KB per second of audio at 11 kHz).
 */
export async function decodePcmMono(path: string, targetRate = 11025): Promise<{ samples: Float32Array; sampleRate: number; durationSec: number }> {
  const info = await readPcmInfo(path);
  const factor = Math.max(1, Math.floor(info.sampleRate / targetRate));
  const outRate = info.sampleRate / factor;
  const bytes = Math.ceil(info.bitsPerSample / 8);
  const frameBytes = bytes * info.channels;
  const read = sampleReader(info);
  const out = new Float32Array(Math.ceil(info.frames / factor));
  const fh = await open(path, 'r');
  try {
    const chunkFrames = 65536;
    const buf = Buffer.alloc(chunkFrames * frameBytes);
    let frame = 0;
    let acc = 0;
    let accN = 0;
    let o = 0;
    while (frame < info.frames) {
      const want = Math.min(chunkFrames, info.frames - frame);
      const { bytesRead } = await fh.read(buf, 0, want * frameBytes, info.dataOffset + frame * frameBytes);
      const got = Math.floor(bytesRead / frameBytes);
      if (got <= 0) break;
      for (let i = 0; i < got; i++) {
        const base = i * frameBytes;
        let s = 0;
        for (let c = 0; c < info.channels; c++) s += read(buf, base + c * bytes);
        acc += s / info.channels;
        accN++;
        if (accN === factor) {
          out[o++] = acc / factor;
          acc = 0;
          accN = 0;
        }
      }
      frame += got;
    }
    return { samples: o === out.length ? out : out.subarray(0, o), sampleRate: outRate, durationSec: info.frames / info.sampleRate };
  } finally {
    await fh.close();
  }
}

/** Builds a canonical 16/24/32-bit little-endian WAV from an AIFF file (for Chromium playback). */
export async function aiffToWav(path: string): Promise<Buffer> {
  const info = await readPcmInfo(path);
  if (info.container !== 'aiff') throw new Error('Not AIFF');
  const bytes = Math.ceil(info.bitsPerSample / 8);
  const fh = await open(path, 'r');
  try {
    const data = Buffer.alloc(info.frames * bytes * info.channels);
    await fh.read(data, 0, data.length, info.dataOffset);
    if (info.bigEndian && bytes > 1) {
      for (let i = 0; i + bytes <= data.length; i += bytes) {
        for (let a = 0, b = bytes - 1; a < b; a++, b--) {
          const t = data[i + a];
          data[i + a] = data[i + b];
          data[i + b] = t;
        }
      }
    } else if (bytes === 1) {
      for (let i = 0; i < data.length; i++) data[i] = (data[i] + 128) & 0xff; // signed -> unsigned 8-bit
    }
    const header = Buffer.alloc(44);
    header.write('RIFF', 0, 'ascii');
    header.writeUInt32LE(36 + data.length, 4);
    header.write('WAVE', 8, 'ascii');
    header.write('fmt ', 12, 'ascii');
    header.writeUInt32LE(16, 16);
    header.writeUInt16LE(info.float ? 3 : 1, 20);
    header.writeUInt16LE(info.channels, 22);
    header.writeUInt32LE(Math.round(info.sampleRate), 24);
    header.writeUInt32LE(Math.round(info.sampleRate) * bytes * info.channels, 28);
    header.writeUInt16LE(bytes * info.channels, 32);
    header.writeUInt16LE(bytes * 8, 34);
    header.write('data', 36, 'ascii');
    header.writeUInt32LE(data.length, 40);
    return Buffer.concat([header, data]);
  } finally {
    await fh.close();
  }
}
