// A tiny store-only ZIP writer/reader. A backup is one file: the sqlite
// database next to every image blob, so nothing lives outside it.

const TABLE = (() => {
  const t = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[i] = c >>> 0
  }
  return t
})()

export function crc32(bytes) {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

const enc = (s) => new TextEncoder().encode(String(s))
const dec = (b) => new TextDecoder().decode(b)

function dosTime(date) {
  const d = date instanceof Date && !isNaN(date) ? date : new Date()
  const year = Math.max(1980, d.getFullYear())
  return {
    time: ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | ((d.getSeconds() / 2) & 31),
    date: (((year - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31),
  }
}

function writer(size) {
  const buf = new Uint8Array(size)
  let at = 0
  return {
    buf,
    u16(v) { buf[at++] = v & 0xff; buf[at++] = (v >>> 8) & 0xff },
    u32(v) { buf[at++] = v & 0xff; buf[at++] = (v >>> 8) & 0xff; buf[at++] = (v >>> 16) & 0xff; buf[at++] = (v >>> 24) & 0xff },
    bytes(b) { buf.set(b, at); at += b.length },
    get length() { return at },
  }
}

const asBytes = (data) => (typeof data === 'string' ? enc(data) : data instanceof Uint8Array ? data : new Uint8Array(data))

// files: [{ name, data }] where data is a string, Uint8Array or ArrayBuffer.
export function zipStore(files, { now = new Date() } = {}) {
  const stamp = dosTime(now)
  const entries = (files || []).map((f) => {
    const name = enc(String(f.name || 'file'))
    const data = asBytes(f.data)
    return { name, data, crc: crc32(data) }
  })
  let localSize = 0
  let centralSize = 0
  for (const e of entries) {
    localSize += 30 + e.name.length + e.data.length
    centralSize += 46 + e.name.length
  }
  const out = new Uint8Array(localSize + centralSize + 22)
  let at = 0
  const offsets = []
  for (const e of entries) {
    offsets.push(at)
    const w = writer(30 + e.name.length + e.data.length)
    w.u32(0x04034b50); w.u16(20); w.u16(0x0800); w.u16(0); w.u16(stamp.time); w.u16(stamp.date)
    w.u32(e.crc); w.u32(e.data.length); w.u32(e.data.length); w.u16(e.name.length); w.u16(0)
    w.bytes(e.name); w.bytes(e.data)
    out.set(w.buf, at)
    at += w.length
  }
  const cdStart = at
  entries.forEach((e, i) => {
    const w = writer(46 + e.name.length)
    w.u32(0x02014b50); w.u16(20); w.u16(20); w.u16(0x0800); w.u16(0); w.u16(stamp.time); w.u16(stamp.date)
    w.u32(e.crc); w.u32(e.data.length); w.u32(e.data.length); w.u16(e.name.length)
    w.u16(0); w.u16(0); w.u16(0); w.u16(0); w.u32(0); w.u32(offsets[i])
    w.bytes(e.name)
    out.set(w.buf, at)
    at += w.length
  })
  const cdSize = at - cdStart
  const end = writer(22)
  end.u32(0x06054b50); end.u16(0); end.u16(0); end.u16(entries.length); end.u16(entries.length)
  end.u32(cdSize); end.u32(cdStart); end.u16(0)
  out.set(end.buf, at)
  return out
}

function readU16(b, i) { return b[i] | (b[i + 1] << 8) }
function readU32(b, i) { return (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0 }

// Reads a zip made by zipStore (and most store-only zips). Throws on a file
// that is not a zip, so a caller can fall back to the older JSON backup.
export function unzipStore(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  let eocd = -1
  for (let i = b.length - 22; i >= 0 && i > b.length - 66000; i--) {
    if (readU32(b, i) === 0x06054b50) { eocd = i; break }
  }
  if (eocd < 0) throw new Error('مش ملف مضغوط صالح')
  const count = readU16(b, eocd + 10)
  const cdStart = readU32(b, eocd + 16)
  const out = []
  let p = cdStart
  for (let n = 0; n < count; n++) {
    if (readU32(b, p) !== 0x02014b50) throw new Error('الملف المضغوط تالف')
    const method = readU16(b, p + 10)
    const size = readU32(b, p + 20)
    const nameLen = readU16(b, p + 28)
    const extraLen = readU16(b, p + 30)
    const commentLen = readU16(b, p + 32)
    const offset = readU32(b, p + 42)
    const name = dec(b.subarray(p + 46, p + 46 + nameLen))
    if (method !== 0) throw new Error('الضغط مش مدعوم في النسخة دي')
    const localNameLen = readU16(b, offset + 26)
    const localExtraLen = readU16(b, offset + 28)
    const start = offset + 30 + localNameLen + localExtraLen
    out.push({ name, data: b.slice(start, start + size) })
    p += 46 + nameLen + extraLen + commentLen
  }
  return out
}

export function unzipText(files, name) {
  const hit = (files || []).find((f) => f.name === name)
  return hit ? dec(hit.data) : ''
}
