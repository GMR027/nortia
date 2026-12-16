/**
 * Decodificador/codificador PNG mínimo (8 bits, RGB/RGBA, sin entrelazado)
 * usando CompressionStream/DecompressionStream. Evita pasar los DEM por
 * canvas, donde la gestión de color puede alterar los bytes RGB y corromper
 * las elevaciones Terrarium (un bit en rojo equivale a 256 m).
 */

export type DecodedPng = {
  data: Uint8ClampedArray
  width: number
  height: number
}

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10]
const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
    table[n] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array, start: number, end: number): number {
  let crc = 0xffffffff
  for (let index = start; index < end; index += 1) {
    crc = (CRC_TABLE[(crc ^ bytes[index]) & 0xff] ?? 0) ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c
  const pa = Math.abs(p - a)
  const pb = Math.abs(p - b)
  const pc = Math.abs(p - c)
  if (pa <= pb && pa <= pc) return a
  if (pb <= pc) return b
  return c
}

function readUint32(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] ?? 0) << 24) |
    ((bytes[offset + 1] ?? 0) << 16) |
    ((bytes[offset + 2] ?? 0) << 8) |
    (bytes[offset + 3] ?? 0)
  ) >>> 0
}

function writeUint32(bytes: Uint8Array, offset: number, value: number): void {
  bytes[offset] = (value >>> 24) & 0xff
  bytes[offset + 1] = (value >>> 16) & 0xff
  bytes[offset + 2] = (value >>> 8) & 0xff
  bytes[offset + 3] = value & 0xff
}

function buildChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length)
  writeUint32(chunk, 0, data.length)
  for (let index = 0; index < 4; index += 1) {
    chunk[4 + index] = type.charCodeAt(index)
  }
  chunk.set(data, 8)
  writeUint32(chunk, 8 + data.length, crc32(chunk, 4, 8 + data.length))
  return chunk
}

export async function decodePngToRgba(
  buffer: ArrayBuffer,
): Promise<DecodedPng | null> {
  if (typeof DecompressionStream === 'undefined') return null
  try {
    const bytes = new Uint8Array(buffer)
    if (bytes.length < 33) return null
    for (let index = 0; index < PNG_SIGNATURE.length; index += 1) {
      if (bytes[index] !== PNG_SIGNATURE[index]) return null
    }

    let width = 0
    let height = 0
    let bitDepth = 0
    let colorType = 0
    let interlace = 0
    const idatParts: Uint8Array[] = []
    let offset = 8
    while (offset + 12 <= bytes.length) {
      const length = readUint32(bytes, offset)
      if (offset + 12 + length > bytes.length) return null
      const type = String.fromCharCode(
        bytes[offset + 4] ?? 0,
        bytes[offset + 5] ?? 0,
        bytes[offset + 6] ?? 0,
        bytes[offset + 7] ?? 0,
      )
      const dataStart = offset + 8
      if (type === 'IHDR') {
        if (length < 13) return null
        width = readUint32(bytes, dataStart)
        height = readUint32(bytes, dataStart + 4)
        bitDepth = bytes[dataStart + 8] ?? 0
        colorType = bytes[dataStart + 9] ?? 0
        interlace = bytes[dataStart + 12] ?? 0
      } else if (type === 'IDAT') {
        idatParts.push(bytes.subarray(dataStart, dataStart + length))
      } else if (type === 'IEND') {
        break
      }
      offset = dataStart + length + 4
    }

    if (
      width < 1 ||
      height < 1 ||
      bitDepth !== 8 ||
      interlace !== 0 ||
      (colorType !== 2 && colorType !== 6)
    ) {
      return null
    }

    const compressedLength = idatParts.reduce(
      (total, part) => total + part.length,
      0,
    )
    const compressed = new Uint8Array(compressedLength)
    let cursor = 0
    for (const part of idatParts) {
      compressed.set(part, cursor)
      cursor += part.length
    }

    const stream = new Blob([compressed])
      .stream()
      .pipeThrough(new DecompressionStream('deflate'))
    const raw = new Uint8Array(await new Response(stream).arrayBuffer())
    const bytesPerPixel = colorType === 6 ? 4 : 3
    const stride = width * bytesPerPixel
    if (raw.length < height * (stride + 1)) return null

    const pixels = new Uint8Array(height * stride)
    for (let row = 0; row < height; row += 1) {
      const inputRow = row * (stride + 1)
      const filter = raw[inputRow] ?? 0
      const outputRow = row * stride
      for (let x = 0; x < stride; x += 1) {
        const filtered = raw[inputRow + 1 + x] ?? 0
        const left = x >= bytesPerPixel ? pixels[outputRow + x - bytesPerPixel] ?? 0 : 0
        const up = row > 0 ? pixels[outputRow - stride + x] ?? 0 : 0
        const upLeft =
          row > 0 && x >= bytesPerPixel
            ? pixels[outputRow - stride + x - bytesPerPixel] ?? 0
            : 0
        let value: number
        switch (filter) {
          case 0:
            value = filtered
            break
          case 1:
            value = filtered + left
            break
          case 2:
            value = filtered + up
            break
          case 3:
            value = filtered + Math.floor((left + up) / 2)
            break
          case 4:
            value = filtered + paethPredictor(left, up, upLeft)
            break
          default:
            return null
        }
        pixels[outputRow + x] = value & 0xff
      }
    }

    const rgba = new Uint8ClampedArray(width * height * 4)
    for (let pixel = 0; pixel < width * height; pixel += 1) {
      const destination = pixel * 4
      const source = pixel * bytesPerPixel
      rgba[destination] = pixels[source] ?? 0
      rgba[destination + 1] = pixels[source + 1] ?? 0
      rgba[destination + 2] = pixels[source + 2] ?? 0
      rgba[destination + 3] = bytesPerPixel === 4 ? pixels[source + 3] ?? 255 : 255
    }
    return { data: rgba, width, height }
  } catch {
    return null
  }
}

/** Codifica RGBA como PNG RGB de 8 bits sin pérdida. */
export async function encodeRgbaToPng(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
): Promise<ArrayBuffer | null> {
  if (
    typeof CompressionStream === 'undefined' ||
    width < 1 ||
    height < 1 ||
    rgba.length < width * height * 4
  ) {
    return null
  }
  try {
    const stride = width * 3
    const raw = new Uint8Array((stride + 1) * height)
    for (let row = 0; row < height; row += 1) {
      const outputRow = row * (stride + 1)
      raw[outputRow] = 0
      for (let col = 0; col < width; col += 1) {
        const source = (row * width + col) * 4
        const destination = outputRow + 1 + col * 3
        raw[destination] = rgba[source] ?? 0
        raw[destination + 1] = rgba[source + 1] ?? 0
        raw[destination + 2] = rgba[source + 2] ?? 0
      }
    }
    const compressed = new Uint8Array(
      await new Response(
        new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate')),
      ).arrayBuffer(),
    )
    const ihdr = new Uint8Array(13)
    writeUint32(ihdr, 0, width)
    writeUint32(ihdr, 4, height)
    ihdr[8] = 8
    ihdr[9] = 2
    ihdr[10] = 0
    ihdr[11] = 0
    ihdr[12] = 0
    const chunks = [
      Uint8Array.from(PNG_SIGNATURE),
      buildChunk('IHDR', ihdr),
      buildChunk('IDAT', compressed),
      buildChunk('IEND', new Uint8Array(0)),
    ]
    const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0)
    const output = new Uint8Array(total)
    let offset = 0
    for (const chunk of chunks) {
      output.set(chunk, offset)
      offset += chunk.length
    }
    return output.buffer
  } catch {
    return null
  }
}
