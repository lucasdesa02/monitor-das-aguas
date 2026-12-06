/**
 * Análise de nível do rio em Orizânia/MG a partir da câmera do YouTube.
 * Saída: JSON em stdout  |  Logs de diagnóstico em stderr.
 *
 * Variáveis de ambiente (GitHub Actions vars — opcional, para calibração):
 *   RULER_SCAN_X      Coluna X central da régua (px). Padrão: auto-detectado.
 *   RULER_SCAN_WIDTH  Largura da faixa de análise (px). Padrão: 60.
 *   RULER_Y_MAX       Y pixel correspondente ao valor máximo da régua. Padrão: 10% da altura.
 *   RULER_Y_MIN       Y pixel correspondente ao valor mínimo da régua. Padrão: 90% da altura.
 *   RULER_M_MAX       Metros no Y_MAX. Padrão: 3.0.
 *   RULER_M_MIN       Metros no Y_MIN. Padrão: 0.0.
 */

import sharp from 'sharp'
import { writeFileSync } from 'fs'

const YOUTUBE_ID    = '69yVnUoXeLE'
const THUMBNAIL_URL = `https://img.youtube.com/vi/${YOUTUBE_ID}/maxresdefault.jpg`
const FRAME_PATH    = '/tmp/orizania-frame.jpg'

// Calibração via env ou defaults
const RULER_SCAN_X    = parseInt(process.env.RULER_SCAN_X    || '0', 10)
const RULER_SCAN_WIDTH = parseInt(process.env.RULER_SCAN_WIDTH || '60', 10)
const RULER_Y_MAX     = parseInt(process.env.RULER_Y_MAX     || '0', 10)  // 0 = auto
const RULER_Y_MIN     = parseInt(process.env.RULER_Y_MIN     || '0', 10)  // 0 = auto
const RULER_M_MAX     = parseFloat(process.env.RULER_M_MAX   || '3.0')
const RULER_M_MIN     = parseFloat(process.env.RULER_M_MIN   || '0.0')

// --- Heurísticas de cor ---

function isWater(r, g, b) {
  // Água turva/barrenta: tonalidade marrom-ocre
  return r > 90 && g > 55 && b < 110 &&
         r > g && r > b &&
         (r - b) > 25 && r < 230 &&
         (r - g) < 90  // não é amarelo puro
}

function isYellowRuler(r, g, b) {
  // Régua amarela: R e G altos, B baixo
  return r > 160 && g > 130 && b < 110 &&
         Math.abs(r - g) < 70 &&
         r > b * 1.8 && g > b * 1.5
}

// --- Auto-detecção da coluna da régua ---

function detectRulerX(data, width, height, channels) {
  const colScore = new Float32Array(width)
  const yStart = Math.floor(height * 0.15)
  const yEnd   = Math.floor(height * 0.90)

  for (let x = 0; x < width; x++) {
    let count = 0
    for (let y = yStart; y < yEnd; y++) {
      const idx = (y * width + x) * channels
      if (isYellowRuler(data[idx], data[idx + 1], data[idx + 2])) count++
    }
    colScore[x] = count
  }

  let maxVal = 0, maxX = Math.floor(width / 2)
  for (let x = 0; x < width; x++) {
    if (colScore[x] > maxVal) { maxVal = colScore[x]; maxX = x }
  }

  if (maxVal < 5) {
    process.stderr.write('Aviso: coluna da régua não detectada automaticamente\n')
    return null
  }
  process.stderr.write(`Régua detectada em X=${maxX} (score=${maxVal})\n`)
  return maxX
}

// --- Detecção da superfície da água ---

function findWaterSurface(data, width, height, channels, scanX, scanWidth, yTop, yBottom) {
  const xStart = Math.max(0, scanX - Math.floor(scanWidth / 2))
  const xEnd   = Math.min(width - 1, scanX + Math.floor(scanWidth / 2))
  const span   = xEnd - xStart + 1

  for (let y = yBottom; y >= yTop; y--) {
    let waterPx = 0
    for (let x = xStart; x <= xEnd; x++) {
      const idx = (y * width + x) * channels
      if (isWater(data[idx], data[idx + 1], data[idx + 2])) waterPx++
    }
    if (span > 0 && waterPx / span > 0.35) {
      return y
    }
  }
  return null
}

// --- Main ---

async function main() {
  // 1. Baixar thumbnail
  let buffer
  try {
    const res = await fetch(THUMBNAIL_URL, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; HydroMonitor/1.0; +https://github.com/lucasdesa02/monitor-das-aguas)' },
      signal: AbortSignal.timeout(15_000),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    buffer = Buffer.from(await res.arrayBuffer())
    process.stderr.write(`Thumbnail baixado: ${buffer.length} bytes\n`)
  } catch (err) {
    process.stderr.write(`Erro ao baixar thumbnail: ${err.message}\n`)
    process.stdout.write(JSON.stringify({ level_m: null, error: 'download_failed', confidence: 'none' }) + '\n')
    process.exit(0)
  }

  // 2. Decodificar e redimensionar
  let data, info
  try {
    ;({ data, info } = await sharp(buffer)
      .resize({ width: 1280, withoutEnlargement: true })
      .raw()
      .toBuffer({ resolveWithObject: true }))

    // Salvar frame para inspeção/calibração
    await sharp(buffer).jpeg({ quality: 85 }).toFile(FRAME_PATH)
    process.stderr.write(`Frame salvo em ${FRAME_PATH}\n`)
  } catch (err) {
    process.stderr.write(`Erro ao processar imagem: ${err.message}\n`)
    process.stdout.write(JSON.stringify({ level_m: null, error: 'image_error', confidence: 'none' }) + '\n')
    process.exit(0)
  }

  const { width, height, channels } = info
  process.stderr.write(`Dimensões: ${width}x${height}  channels=${channels}\n`)

  // 3. Determinar X da régua
  let scanX = RULER_SCAN_X > 0 ? RULER_SCAN_X : null
  if (scanX === null) {
    scanX = detectRulerX(data, width, height, channels) ?? Math.floor(width * 0.5)
  }
  process.stderr.write(`X de scan: ${scanX}  largura: ${RULER_SCAN_WIDTH}\n`)

  // 4. Determinar faixa Y
  const yTop    = RULER_Y_MAX > 0 ? RULER_Y_MAX : Math.floor(height * 0.10)
  const yBottom = RULER_Y_MIN > 0 ? RULER_Y_MIN : Math.floor(height * 0.92)
  process.stderr.write(`Faixa Y: ${yTop}..${yBottom}  Escala: ${RULER_M_MAX}m (topo) → ${RULER_M_MIN}m (base)\n`)

  // 5. Encontrar superfície da água
  const waterY = findWaterSurface(data, width, height, channels, scanX, RULER_SCAN_WIDTH, yTop, yBottom)

  if (waterY === null) {
    process.stderr.write('Superfície da água não detectada. Câmera pode estar offline ou calibração necessária.\n')
    process.stderr.write(`Dica: inspecione ${FRAME_PATH} e ajuste RULER_SCAN_X, RULER_Y_MAX, RULER_Y_MIN nas Variables do repo.\n`)
    process.stdout.write(JSON.stringify({ level_m: null, error: 'not_detected', confidence: 'none' }) + '\n')
    process.exit(0)
  }

  process.stderr.write(`Superfície da água em Y=${waterY}\n`)

  // 6. Converter Y → metros (interpolação linear)
  const yRange = yBottom - yTop
  if (yRange <= 0) {
    process.stderr.write('Erro: RULER_Y_MAX >= RULER_Y_MIN\n')
    process.stdout.write(JSON.stringify({ level_m: null, error: 'calib_error', confidence: 'none' }) + '\n')
    process.exit(0)
  }

  const fraction = (yBottom - waterY) / yRange  // 0 = base, 1 = topo
  const levelM   = RULER_M_MIN + fraction * (RULER_M_MAX - RULER_M_MIN)
  const rounded  = Math.round(levelM * 100) / 100

  process.stderr.write(`Fração: ${fraction.toFixed(3)}  Nível calculado: ${rounded}m\n`)

  // 7. Validar range plausível
  if (rounded < -0.5 || rounded > 6.0) {
    process.stderr.write(`Nível fora do intervalo plausível (${rounded}m) — calibração necessária\n`)
    process.stdout.write(JSON.stringify({ level_m: null, error: 'out_of_range', confidence: 'none', raw_m: rounded }) + '\n')
    process.exit(0)
  }

  // 8. Confidence: se régua foi auto-detectada = medium, se calibrada = high
  const confidence = (RULER_SCAN_X > 0 && RULER_Y_MAX > 0) ? 'high' : 'medium'

  process.stdout.write(JSON.stringify({ level_m: rounded, confidence, source: 'camera-youtube' }) + '\n')
}

main().catch(err => {
  process.stderr.write(`Erro fatal: ${err.message}\n${err.stack}\n`)
  process.stdout.write(JSON.stringify({ level_m: null, error: 'fatal', confidence: 'none' }) + '\n')
  process.exit(0)
})
