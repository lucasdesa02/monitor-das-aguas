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

// Canal do YouTube (env var — configure em Settings > Variables do repo)
// Ex: https://www.youtube.com/@DefesaCivilOrizania
const YOUTUBE_CHANNEL_URL = process.env.YOUTUBE_CHANNEL_URL || ''
const YOUTUBE_FALLBACK_ID = '69yVnUoXeLE'
const FRAME_PATH = '/tmp/orizania-frame.jpg'

/**
 * Busca o ID da live atual no canal do YouTube.
 * Acessa /<canal>/live e extrai o videoId do HTML da página.
 * Se falhar, retorna o ID fixo como fallback.
 */
async function getLiveVideoId() {
  if (YOUTUBE_CHANNEL_URL) {
    try {
      const liveUrl = `${YOUTUBE_CHANNEL_URL.replace(/\/$/, '')}/live`
      process.stderr.write(`Buscando live em: ${liveUrl}\n`)
      const res = await fetch(liveUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' },
        signal: AbortSignal.timeout(12_000),
        redirect: 'follow',
      })

      // Estratégia 1: URL final após redirect aponta para watch?v=ID
      const finalUrl = res.url
      process.stderr.write(`URL final: ${finalUrl}\n`)
      const redirectMatch = finalUrl.match(/youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})/)
      if (redirectMatch) {
        process.stderr.write(`Live detectada via redirect: ID=${redirectMatch[1]}\n`)
        return redirectMatch[1]
      }

      if (res.ok) {
        const html = await res.text()

        // Estratégia 2: ytInitialData / ytInitialPlayerResponse JSON embutido na página
        const m2 = html.match(/"videoId":"([a-zA-Z0-9_-]{11})"/)
        if (m2) {
          process.stderr.write(`Live detectada (ytInitialData): ID=${m2[1]}\n`)
          return m2[1]
        }

        // Estratégia 3: qualquer ocorrência de watch?v= na página
        const m3 = html.match(/\/watch\?v=([a-zA-Z0-9_-]{11})/)
        if (m3) {
          process.stderr.write(`Live detectada (watch URL): ID=${m3[1]}\n`)
          return m3[1]
        }

        process.stderr.write(`Página carregada mas sem videoId — canal provavelmente offline agora\n`)
      } else {
        process.stderr.write(`HTTP ${res.status} ao acessar canal — usando fallback\n`)
      }
    } catch (err) {
      process.stderr.write(`Erro ao detectar live: ${err.message} — usando fallback\n`)
    }
  }
  process.stderr.write(`Usando ID fixo: ${YOUTUBE_FALLBACK_ID}\n`)
  return YOUTUBE_FALLBACK_ID
}

// Calibração — valores padrão derivados da câmera real (1280×720)
const RULER_SCAN_X    = parseInt(process.env.RULER_SCAN_X    || '448', 10)
const RULER_SCAN_WIDTH = parseInt(process.env.RULER_SCAN_WIDTH || '35', 10)
const RULER_Y_MAX     = parseInt(process.env.RULER_Y_MAX     || '177', 10)
const RULER_Y_MIN     = parseInt(process.env.RULER_Y_MIN     || '427', 10)
const RULER_M_MAX     = parseFloat(process.env.RULER_M_MAX   || '3.0')
const RULER_M_MIN     = parseFloat(process.env.RULER_M_MIN   || '0.0')

/**
 * Detecta a superfície da água analisando o perfil de brilho da coluna da régua.
 * Varre de baixo para cima e encontra a transição de "escuro" (água) para "claro" (régua seca).
 * Mais robusto que detecção por cor, funciona tanto de dia quanto à noite.
 */
function findWaterSurface(data, width, height, channels, scanX, scanWidth, yTop, yBottom) {
  const xStart = Math.max(0, scanX - Math.floor(scanWidth / 2))
  const xEnd   = Math.min(width - 1, scanX + Math.floor(scanWidth / 2))
  const span   = xEnd - xStart + 1

  if (span <= 0) return null

  // Perfil de brilho médio para cada linha na faixa da régua
  const profile = []
  for (let y = yTop; y <= yBottom; y++) {
    let sum = 0
    for (let x = xStart; x <= xEnd; x++) {
      const idx = (y * width + x) * channels
      sum += (data[idx] + data[idx + 1] + data[idx + 2]) / 3
    }
    profile.push({ y, brightness: sum / span })
  }

  process.stderr.write(
    `Perfil de brilho — min: ${Math.min(...profile.map(p => p.brightness)).toFixed(1)} ` +
    `max: ${Math.max(...profile.map(p => p.brightness)).toFixed(1)}\n`
  )

  // Estratégia 1: transição nítida de escuro (água) → claro (régua seca)
  // Varre de baixo para cima, procura onde o brilho sobe significativamente
  for (let i = profile.length - 1; i > 2; i--) {
    const darkZone  = (profile[i].brightness + profile[Math.max(0, i-1)].brightness) / 2
    const brightAbove = profile[Math.max(0, i-3)].brightness
    if (darkZone < 90 && brightAbove > 130) {
      process.stderr.write(`Transição água→régua em Y=${profile[i].y} (escuro=${darkZone.toFixed(0)}, claro=${brightAbove.toFixed(0)})\n`)
      return profile[i].y
    }
  }

  // Estratégia 2: encontrar a primeira linha escura vindo de baixo
  // (funciona quando toda a régua está acima da água)
  for (let i = profile.length - 1; i >= 0; i--) {
    if (profile[i].brightness < 80) {
      process.stderr.write(`Estratégia 2 — linha escura mais alta em Y=${profile[i].y}\n`)
      return profile[i].y
    }
  }

  // Estratégia 3: linha de brilho mínimo (água no ponto mais baixo visível)
  const minBright = Math.min(...profile.map(p => p.brightness))
  if (minBright < 110) {
    const minEntry = profile.reduce((a, b) => a.brightness < b.brightness ? a : b)
    process.stderr.write(`Estratégia 3 — brilho mínimo em Y=${minEntry.y} (${minBright.toFixed(0)})\n`)
    return minEntry.y
  }

  return null
}

/**
 * Auto-detecta a coluna X da régua buscando a faixa mais amarela.
 * Usado apenas como fallback se RULER_SCAN_X não estiver definido.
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

async function main() {
  // 1. Resolver ID da live atual (auto-detecção via canal ou fallback fixo)
  const videoId = await getLiveVideoId()
  const thumbnailUrl = `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`

  // 2. Baixar thumbnail da live
  let buffer
  try {
    const res = await fetch(thumbnailUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; HydroMonitor/1.0)' },
      signal: AbortSignal.timeout(15_000),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    buffer = Buffer.from(await res.arrayBuffer())
    process.stderr.write(`Thumbnail: ${buffer.length} bytes\n`)
  } catch (err) {
    process.stderr.write(`Erro ao baixar thumbnail: ${err.message}\n`)
    process.stdout.write(JSON.stringify({ level_m: null, error: 'download_failed', confidence: 'none' }) + '\n')
    return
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
  process.stderr.write(`Calibração: X=${RULER_SCAN_X} ±${RULER_SCAN_WIDTH/2}  Y=[${RULER_Y_MAX}→${RULER_Y_MIN}]  Escala:[${RULER_M_MAX}m→${RULER_M_MIN}m]\n`)

  // 3. Determinar X da régua (env ou auto-detecção como fallback)
  let scanX = RULER_SCAN_X
  if (scanX <= 0) {
    scanX = detectRulerX(data, width, height, channels) ?? Math.floor(width / 2)
  }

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
  const confidence = isCalibrated ? 'high' : 'medium'

  process.stdout.write(JSON.stringify({ level_m: rounded, confidence, source: 'camera-youtube' }) + '\n')
}

main().catch(err => {
  process.stderr.write(`Erro fatal: ${err.message}\n`)
  process.stdout.write(JSON.stringify({ level_m: null, error: 'fatal', confidence: 'none' }) + '\n')
})
