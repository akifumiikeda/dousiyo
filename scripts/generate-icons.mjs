/**
 * PWA用アイコンを生成するスクリプト
 * Node.js標準モジュールのみで動作（追加パッケージ不要）
 */
import { createWriteStream, mkdirSync } from 'fs'
import { deflateSync } from 'zlib'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const iconsDir = join(__dirname, '../public/icons')
mkdirSync(iconsDir, { recursive: true })

// #1e40af = RGB(30, 64, 175) をベースカラーに
const BG_R = 30, BG_G = 64, BG_B = 175

function createPng(size) {
  // --- ヘルパー ---
  const crc32Table = (() => {
    const t = new Uint32Array(256)
    for (let i = 0; i < 256; i++) {
      let c = i
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1)
      t[i] = c
    }
    return t
  })()

  function crc32(buf) {
    let c = 0xFFFFFFFF
    for (const b of buf) c = crc32Table[(c ^ b) & 0xFF] ^ (c >>> 8)
    return (c ^ 0xFFFFFFFF) >>> 0
  }

  function chunk(type, data) {
    const typeBytes = Buffer.from(type, 'ascii')
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length)
    const crcBuf = Buffer.concat([typeBytes, data])
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(crc32(crcBuf))
    return Buffer.concat([len, typeBytes, data, crc])
  }

  // --- IHDR ---
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)    // width
  ihdr.writeUInt32BE(size, 4)    // height
  ihdr[8] = 8   // bit depth
  ihdr[9] = 2   // color type: RGB
  ihdr[10] = 0  // compression
  ihdr[11] = 0  // filter
  ihdr[12] = 0  // interlace

  // --- IDAT (スキャンライン) ---
  // 中央に「同」の文字を描くのは複雑なので、シンプルな青い正方形に
  const scanlines = Buffer.alloc(size * (1 + size * 3), 0)
  for (let y = 0; y < size; y++) {
    const base = y * (1 + size * 3)
    scanlines[base] = 0 // filter type: None
    for (let x = 0; x < size; x++) {
      const pos = base + 1 + x * 3
      // 外枠: 白（角丸っぽく見せるため角を白に）
      const inset = Math.floor(size * 0.12)
      const isCorner =
        (x < inset && y < inset) ||
        (x < inset && y >= size - inset) ||
        (x >= size - inset && y < inset) ||
        (x >= size - inset && y >= size - inset)

      if (isCorner) {
        scanlines[pos] = 255
        scanlines[pos + 1] = 255
        scanlines[pos + 2] = 255
      } else {
        scanlines[pos] = BG_R
        scanlines[pos + 1] = BG_G
        scanlines[pos + 2] = BG_B
      }
    }
  }

  const idat = deflateSync(scanlines)

  // --- PNG組み立て ---
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

for (const size of [192, 512]) {
  const png = createPng(size)
  const path = join(iconsDir, `icon-${size}.png`)
  const ws = createWriteStream(path)
  ws.write(png)
  ws.end()
  console.log(`✓ ${path} (${size}x${size}, ${png.length} bytes)`)
}

// apple-touch-icon.png (180x180)
const applePng = createPng(180)
const applePath = join(iconsDir, '../apple-touch-icon.png')
const aws = createWriteStream(applePath)
aws.write(applePng)
aws.end()
console.log(`✓ ${applePath} (180x180)`)
