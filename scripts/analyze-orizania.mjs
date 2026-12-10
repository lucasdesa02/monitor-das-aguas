/**
 * Análise de nível do rio em Orizânia/MG a partir da câmera do YouTube.
 * Saída: JSON em stdout  |  Logs de diagnóstico em stderr.
 *
 * Calibração padrão derivada da câmera da Defesa Civil de Orizânia/MG
 * (imagem 1280×720px, régua amarela vertical).
 *
 * Variáveis de ambiente (GitHub Actions vars — para ajuste fino):
 *   RULER_SCAN_X      Coluna X central da régua (px). Padrão: 448.
 *   RULER_SCAN_WIDTH  Largura da faixa de análise (px). Padrão: 35.
 *   RULER_Y_MAX       Y pixel correspondente a RULER_M_MAX. Padrão: 177.
 *   RULER_Y_MIN       Y pixel correspondente a RULER_M_MIN. Padrão: 427.
 *   RULER_M_MAX       Metros no Y_MAX. Padrão: 3.0.
 *   RULER_M_MIN       Metros no Y_MIN. Padrão: 0.0.
 */

import sharp from 'sharp'
import { execFile } from 'child_process'
import { promisify } from 'util'
import { promises as fs } from 'fs'

const execFileAsync = promisify(execFile)

// Canal dedicado à câmera de Orizânia/MG.
// Se o stream reiniciar com novo ID, a detecção automática o encontra
// desde que o título contenha "ORIZÂNIA" ou "CARANGOLA".
const YOUTUBE_CHANNEL_URL = process.env.YOUTUBE_CHANNEL_URL || 'https://www.youtube.com/@Iotec.solucoes'
const YOUTUBE_FALLBACK_ID = process.env.YOUTUBE_VIDEO_ID || '69yVnUoXeLE'
const KEYWORDS = ['ORIZÂNIA', 'ORIZANIA', 'CARANGOLA']
const FRAME_PATH = '/tmp/orizania-frame.jpg'

/**
 * Busca o videoId da live de Orizânia na página do canal.
 * Só aceita um ID se o título/contexto contiver keyword da câmera.
 * Se o canal estiver offline ou sem stream relevante, retorna null.
 */
async function getLiveVideoId() {
  try {
    const channelUrl = YOUTUBE_CHANNEL_URL.replace(/\/$/, '')
    process.stderr.write(`Buscando live em: ${channelUrl}\n`)
    const res = await fetch(channelUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' },
      signal: AbortSignal.timeout(12_000),
      redirect: 'follow',
    })

    if (!res.ok) {
      process.stderr.write(`HTTP ${res.status} ao acessar canal\n`)
      return YOUTUBE_FALLBACK_ID
    }

    const html = await res.text()

    // Percorre todos os videoIds na página e aceita apenas o que aparece
    // próximo a uma keyword da câmera de Orizânia (±3000 chars)
    const videoIdRe = /"videoId":"([a-zA-Z0-9_-]{11})"/g
    let m
    while ((m = videoIdRe.exec(html)) !== null) {
      const id = m[1]
      const start = Math.max(0, m.index - 3000)
      const end   = Math.min(html.length, m.index + 3000)
      const ctx   = html.substring(start, end).toUpperCase()
      const kw    = KEYWORDS.find(k => ctx.includes(k))
      if (kw) {
        process.stderr.write(`Live detectada (keyword "${kw}"): ID=${id}\n`)
        return id
      }
    }

    process.stderr.write('Nenhuma live de Orizânia detectada — câmera offline ou sem transmissão\n')
    return null  // null = não captura frame, não publica level_m
  } catch (err) {
    process.stderr.write(`Erro ao detectar live: ${err.message} — usando fallback\n`)
    return YOUTUBE_FALLBACK_ID
  }
}

// Calibração — valores padrão derivados da câmera real (1280×720)
// RULER_SCAN_X=0 → auto-detecção por pixel amarelo (padrão quando não definido)
const RULER_SCAN_X    = process.env.RULER_SCAN_X ? parseInt(process.env.RULER_SCAN_X, 10) : 0
const RULER_SCAN_WIDTH = parseInt(process.env.RULER_SCAN_WIDTH || '15', 10)
const RULER_Y_MAX     = parseInt(process.env.RULER_Y_MAX     || '177', 10)
const RULER_Y_MIN     = parseInt(process.env.RULER_Y_MIN     || '427', 10)
const RULER_M_MAX     = parseFloat(process.env.RULER_M_MAX   || '3.0')
const RULER_M_MIN     = parseFloat(process.env.RULER_M_MIN   || '0.0')

/**
 * Detecta a superfície da água analisando o perfil de brilho da coluna da régua.
 *
 * Melhorias v2:
 *  - Suavização vertical 5px: elimina falsos mínimos de marcações da régua
 *  - Variância horizontal: régua tem textura (marcações) → alta variância;
 *    água é uniforme → baixa variância. Robusto à noite quando contraste cai.
 *  - Estratégias reclassificadas: 1=transição, 2=variância, 3=queda brilho, 4=mínimo
 */
function findWaterSurface(data, width, height, channels, scanX, scanWidth, yTop, yBottom) {
  const xStart = Math.max(0, scanX - Math.floor(scanWidth / 2))
  const xEnd   = Math.min(width - 1, scanX + Math.floor(scanWidth / 2))
  const span   = xEnd - xStart + 1

  if (span <= 0) return null

  // Perfil bruto: brilho médio + desvio padrão horizontal por linha
  const rawProfile = []
  for (let y = yTop; y <= yBottom; y++) {
    let sum = 0, sumSq = 0
    for (let x = xStart; x <= xEnd; x++) {
      const idx = (y * width + x) * channels
      const b = (data[idx] + data[idx + 1] + data[idx + 2]) / 3
      sum += b; sumSq += b * b
    }
    const mean = sum / span
    const stdDev = Math.sqrt(Math.max(0, sumSq / span - mean * mean))
    rawProfile.push({ y, brightness: mean, stdDev })
  }

  // Suavização vertical 5px — elimina ruído de marcações (2-3px de altura)
  const SMOOTH = 5, half = Math.floor(SMOOTH / 2)
  const profile = rawProfile.map((_, i) => {
    const s = Math.max(0, i - half), e = Math.min(rawProfile.length - 1, i + half), n = e - s + 1
    const slice = rawProfile.slice(s, e + 1)
    return {
      y: rawProfile[i].y,
      brightness: slice.reduce((a, p) => a + p.brightness, 0) / n,
      stdDev:     slice.reduce((a, p) => a + p.stdDev,     0) / n,
    }
  })

  const minBright = Math.min(...profile.map(p => p.brightness))
  const maxBright = Math.max(...profile.map(p => p.brightness))
  const contrast  = maxBright - minBright
  const maxStd    = Math.max(...profile.map(p => p.stdDev))

  process.stderr.write(
    `Perfil — brilho min=${minBright.toFixed(1)} max=${maxBright.toFixed(1)} contrast=${contrast.toFixed(1)} ` +
    `stdMax=${maxStd.toFixed(1)}\n`
  )

  // Estratégia 1: transição nítida brilho escuro (água) → claro (régua seca) — perfil suavizado
  // + validação de zona sustentada: marcações são estreitas (2-3px), água é contínua
  const darkThresh   = minBright + contrast * 0.35
  const brightThresh = minBright + contrast * 0.55
  for (let i = profile.length - 1; i > 2; i--) {
    const darkZone    = (profile[i].brightness + profile[Math.max(0, i-1)].brightness) / 2
    const brightAbove = profile[Math.max(0, i-3)].brightness
    if (darkZone < darkThresh && brightAbove > brightThresh) {
      // Superfície real: abaixo = água (escura), acima = régua seca (clara) → grande diferença.
      // Marcação falsa: acima e abaixo são régua seca → brilho médio similar → rejeitar.
      const checkEnd   = Math.min(profile.length, i + 20)
      const belowAvg   = profile.slice(i, checkEnd).reduce((s, p) => s + p.brightness, 0) / (checkEnd - i)
      const aboveSlice = profile.slice(Math.max(0, i - 10), i)
      const aboveAvg   = aboveSlice.length ? aboveSlice.reduce((s, p) => s + p.brightness, 0) / aboveSlice.length : brightAbove
      if (belowAvg < aboveAvg * 0.75) {
        process.stderr.write(`Est.1 — Y=${profile[i].y} validada (abaixo=${belowAvg.toFixed(0)} vs acima=${aboveAvg.toFixed(0)})\n`)
        return profile[i].y
      }
      process.stderr.write(`Est.1 — Y=${profile[i].y} rejeitada (abaixo=${belowAvg.toFixed(0)} ≥ acima*0.75=${(aboveAvg*0.75).toFixed(0)})\n`)
    }
  }

  // Estratégia 2: variância — régua tem marcações (alta variância), água é uniforme (baixa)
  // Varre de baixo para cima procurando onde variância sobe: isso é a superfície da água
  if (maxStd > 4) {
    const varThresh    = maxStd * 0.35
    const BOTTOM_MARGIN = 10
    for (let i = profile.length - 1 - BOTTOM_MARGIN; i >= 2; i--) {
      const varAbove = profile[Math.max(0, i - 3)].stdDev
      if (profile[i].stdDev < varThresh && varAbove > varThresh) {
        process.stderr.write(`Est.2 (variância) — Y=${profile[i].y} stdAbaixo=${profile[i].stdDev.toFixed(1)} stdAcima=${varAbove.toFixed(1)}\n`)
        return profile[i].y
      }
    }
  }

  // Estratégia 3: primeira queda de brilho vindo de baixo (com margem anti-borda)
  const BOTTOM_MARGIN = 10
  const darkLine = minBright + contrast * 0.35
  for (let i = profile.length - 1 - BOTTOM_MARGIN; i >= 0; i--) {
    if (profile[i].brightness < darkLine) {
      process.stderr.write(`Est.3 (brilho) — Y=${profile[i].y} b=${profile[i].brightness.toFixed(0)} < ${darkLine.toFixed(0)}\n`)
      return profile[i].y
    }
  }

  // Estratégia 4: linha de brilho mínimo (último recurso)
  if (contrast > 15) {
    const minEntry = profile.reduce((a, b) => a.brightness < b.brightness ? a : b)
    process.stderr.write(`Est.4 (mínimo) — Y=${minEntry.y} b=${minBright.toFixed(0)}\n`)
    return minEntry.y
  }

  return null
}

/**
 * Auto-detecta a coluna X da régua buscando a faixa mais amarela (R>150, G>120, B<120).
 * Usado por padrão quando RULER_SCAN_X não está definido como variável de ambiente.
 */
function detectRulerX(data, width, height, channels) {
  const colScore = new Float32Array(width)
  const yStart   = Math.floor(height * 0.15)
  const yEnd     = Math.floor(height * 0.80)

  for (let x = 0; x < width; x++) {
    let count = 0
    for (let y = yStart; y < yEnd; y++) {
      const idx = (y * width + x) * channels
      const r = data[idx], g = data[idx + 1], b = data[idx + 2]
      // Amarelo: R e G altos, B baixo
      if (r > 150 && g > 120 && b < 120 && r > b * 1.8) count++
    }
    colScore[x] = count
  }

  let maxVal = 0, maxX = Math.floor(width / 2)
  for (let x = 0; x < width; x++) {
    if (colScore[x] > maxVal) { maxVal = colScore[x]; maxX = x }
  }

  if (maxVal < 5) return null
  process.stderr.write(`Régua auto-detectada em X=${maxX} (score=${maxVal})\n`)
  return maxX
}

/**
 * Captura um frame real da live via yt-dlp + ffmpeg (qualidade FullHD).
 * Retorna Buffer com os bytes JPEG, ou null se yt-dlp/ffmpeg não disponível.
 */
async function captureFrameViaYtDlp(videoId) {
  try {
    process.stderr.write(`Capturando frame 1080p via yt-dlp (ID=${videoId})...\n`)
    const { stdout } = await execFileAsync('yt-dlp', [
      '-f', 'bestvideo[height=1080][ext=mp4]/bestvideo[height>=720][ext=mp4]/bestvideo',
      '--no-playlist',
      '--get-url',
      `https://www.youtube.com/watch?v=${videoId}`,
    ], { timeout: 30_000 })

    const streamUrl = stdout.trim().split('\n')[0]
    if (!streamUrl || !streamUrl.startsWith('http')) throw new Error('URL de stream inválida')

    await execFileAsync('ffmpeg', [
      '-y', '-i', streamUrl,
      '-vframes', '1', '-q:v', '1',
      FRAME_PATH,
    ], { timeout: 60_000 })

    const buffer = await fs.readFile(FRAME_PATH)
    process.stderr.write(`Frame capturado: ${buffer.length} bytes\n`)
    return buffer
  } catch (err) {
    process.stderr.write(`yt-dlp/ffmpeg: ${err.message}\n`)
    return null
  }
}

async function main() {
  // 1. Resolver ID da live atual (apenas se keyword de Orizânia for encontrada)
  const videoId = await getLiveVideoId()
  if (!videoId) {
    process.stderr.write('Câmera offline — encerrando sem publicar.\n')
    process.stdout.write(JSON.stringify({ level_m: null, error: 'camera_offline', confidence: 'none' }) + '\n')
    return
  }

  // 2. Capturar frame da live (1080p via yt-dlp ou thumbnail 720p como fallback)
  let buffer = await captureFrameViaYtDlp(videoId)

  if (!buffer) {
    process.stderr.write('Fallback: usando thumbnail estático do YouTube\n')
    const thumbnailUrl = `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`
    try {
      const res = await fetch(thumbnailUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; HydroMonitor/1.0)' },
        signal: AbortSignal.timeout(15_000),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      buffer = Buffer.from(await res.arrayBuffer())
      process.stderr.write(`Thumbnail fallback: ${buffer.length} bytes\n`)
    } catch (err) {
      process.stderr.write(`Erro ao baixar thumbnail: ${err.message}\n`)
      process.stdout.write(JSON.stringify({ level_m: null, error: 'download_failed', confidence: 'none' }) + '\n')
      return
    }
  }

  // 2. Decodificar e redimensionar para 1280px de largura
  let data, info
  try {
    ;({ data, info } = await sharp(buffer)
      .resize({ width: 1280, withoutEnlargement: true })
      .raw()
      .toBuffer({ resolveWithObject: true }))

    // Salvar frame para inspeção/calibração na branch camera-data
    await sharp(buffer).jpeg({ quality: 85 }).toFile(FRAME_PATH)
  } catch (err) {
    process.stderr.write(`Erro ao processar imagem: ${err.message}\n`)
    process.stdout.write(JSON.stringify({ level_m: null, error: 'image_error', confidence: 'none' }) + '\n')
    return
  }

  const { width, height, channels } = info
  process.stderr.write(`Dimensões: ${width}×${height}  channels=${channels}\n`)

  // 3. Determinar X da régua (env var manual > auto-detecção amarelo > centro)
  let scanX
  if (RULER_SCAN_X > 0) {
    scanX = RULER_SCAN_X
    process.stderr.write(`RULER_SCAN_X definido manualmente: X=${scanX}\n`)
  } else {
    scanX = detectRulerX(data, width, height, channels)
    if (scanX === null) {
      scanX = Math.floor(width / 2)
      process.stderr.write(`Auto-detecção da régua falhou — usando centro X=${scanX}\n`)
    }
  }

  process.stderr.write(`Calibração: X=${scanX} ±${RULER_SCAN_WIDTH/2}  Y=[${RULER_Y_MAX}→${RULER_Y_MIN}]  Escala:[${RULER_M_MAX}m→${RULER_M_MIN}m]\n`)

  // 4. Detectar superfície da água por perfil de brilho
  const waterY = findWaterSurface(data, width, height, channels, scanX, RULER_SCAN_WIDTH, RULER_Y_MAX, RULER_Y_MIN)

  if (waterY === null) {
    process.stderr.write('Superfície da água não detectada.\n')
    process.stderr.write(`Dica: inspecione o frame salvo em ${FRAME_PATH} e ajuste as Variables do repo.\n`)
    process.stdout.write(JSON.stringify({ level_m: null, error: 'not_detected', confidence: 'none' }) + '\n')
    return
  }

  process.stderr.write(`Superfície da água em Y=${waterY}\n`)

  // 5. Converter Y → metros (interpolação linear)
  const yRange = RULER_Y_MIN - RULER_Y_MAX
  if (yRange <= 0) {
    process.stderr.write('Erro de calibração: RULER_Y_MAX >= RULER_Y_MIN\n')
    process.stdout.write(JSON.stringify({ level_m: null, error: 'calib_error', confidence: 'none' }) + '\n')
    return
  }

  // fraction = 0 → fundo (RULER_M_MIN) | fraction = 1 → topo (RULER_M_MAX)
  const fraction = (RULER_Y_MIN - waterY) / yRange
  const levelM   = RULER_M_MIN + fraction * (RULER_M_MAX - RULER_M_MIN)
  const rounded  = Math.round(levelM * 100) / 100

  process.stderr.write(`Fração=${fraction.toFixed(3)}  Nível=${rounded}m\n`)

  // 6. Rejeitar leituras nas extremidades da escala: indica stream offline,
  //    thumbnail padrão ou câmera fora de foco/calibração.
  if (fraction <= 0.02) {
    process.stderr.write('Fração ≤ 2% — provável thumbnail offline ou stream indisponível. Ignorando.\n')
    process.stdout.write(JSON.stringify({ level_m: null, error: 'stream_offline_or_uncalibrated', confidence: 'none' }) + '\n')
    return
  }
  if (fraction >= 0.98) {
    process.stderr.write('Fração ≥ 98% — imagem sem zona escura detectável; câmera fora de enquadramento ou recalibração necessária. Ignorando.\n')
    process.stdout.write(JSON.stringify({ level_m: null, error: 'recalibration_needed', confidence: 'none' }) + '\n')
    return
  }

  // 7. Validar range plausível
  if (rounded < -0.5 || rounded > 6.0) {
    process.stderr.write(`Nível fora do intervalo plausível (${rounded}m)\n`)
    process.stdout.write(JSON.stringify({ level_m: null, error: 'out_of_range', raw_m: rounded, confidence: 'none' }) + '\n')
    return
  }

  // Confiança: alta se calibrado via vars, média se usando defaults
  const isCalibrated = process.env.RULER_SCAN_X || process.env.RULER_Y_MAX
  let confidence = isCalibrated ? 'high' : 'medium'

  // Validação temporal — lê leitura anterior do arquivo de saída (se existir)
  // e rejeita saltos > 1.0m em 10 min (implausível fisicamente)
  try {
    const prevJson = JSON.parse(await fs.readFile('/tmp/orizania-prev.json', 'utf8').catch(() => 'null'))
    if (prevJson?.level_m != null) {
      const delta = Math.abs(rounded - prevJson.level_m)
      if (delta > 1.0) {
        process.stderr.write(`Salto implausível: ${prevJson.level_m}m → ${rounded}m (Δ=${delta.toFixed(2)}m). Rejeitando.\n`)
        process.stdout.write(JSON.stringify({ level_m: null, error: 'implausible_jump', raw_m: rounded, prev_m: prevJson.level_m, confidence: 'none' }) + '\n')
        return
      }
      if (delta > 0.5) {
        process.stderr.write(`Salto grande: ${prevJson.level_m}m → ${rounded}m (Δ=${delta.toFixed(2)}m). Confiança reduzida.\n`)
        confidence = 'low'
      }
    }
  } catch { /* sem leitura anterior — ok */ }

  // Salva leitura atual para próxima validação temporal
  await fs.writeFile('/tmp/orizania-prev.json', JSON.stringify({ level_m: rounded, ts: Date.now() })).catch(() => {})

  process.stdout.write(JSON.stringify({ level_m: rounded, confidence, source: 'camera-youtube' }) + '\n')
}

main().catch(err => {
  process.stderr.write(`Erro fatal: ${err.message}\n`)
  process.stdout.write(JSON.stringify({ level_m: null, error: 'fatal', confidence: 'none' }) + '\n')
})
