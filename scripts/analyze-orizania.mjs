/**
 * Análise de nível do rio em Orizânia/MG a partir da câmera do YouTube — v2.
 * Saída: JSON em stdout  |  Logs de diagnóstico em stderr.
 *
 * Duas leituras independentes:
 *   1. Algoritmo (detectarNivelRegua.cjs): contraste da régua amarela com a vizinhança.
 *      Testado em 20 frames reais (dia e noite) e em cheias simuladas de 0,8 a 2,2 m.
 *   2. IA (Gemini, plano gratuito do Google AI Studio): recebe um recorte ampliado
 *      da régua com as marcas 0, 1, 2 e 3 m desenhadas ao lado.
 * O nível só é publicado como confiável quando as duas concordam.
 *
 * Variáveis de ambiente (GitHub Actions vars):
 *   RULER_SCAN_X  X aproximado da régua em 1080p (o algoritmo procura ±40 px). Padrão 918.
 *   RULER_Y_MAX   Y da marca de RULER_M_MAX (3 m). Padrão 296.
 *   RULER_Y_MIN   Y da marca de RULER_M_MIN (0 m, base). Padrão 611.
 *   RULER_M_MAX / RULER_M_MIN  Padrão 3 / 0.
 *   GEMINI_API_KEY (secret)  Chave gratuita do Google AI Studio. Sem ela, roda só o algoritmo.
 *   GEMINI_MODEL         (opcional) Força o modelo principal; senão usa o Flash estável mais recente.
 *   GEMINI_MODEL_BACKUP  (opcional) Força o modelo reserva; senão usa o Flash-Lite mais recente.
 *   YOUTUBE_COOKIES (secret)  Cookies de uma conta Google (de preferência secundária) para captura ao vivo.
 */

import sharp from 'sharp'
import { execFile } from 'child_process'
import { promisify } from 'util'
import { promises as fs } from 'fs'
import { createRequire } from 'module'
const require = createRequire(import.meta.url)
const { detectarNivel } = require('./detectarNivelRegua.cjs')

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

/**
 * Captura um frame real da live via yt-dlp + ffmpeg.
 * O YouTube entrega formatos diferentes para cada "cliente" (web, tv, safari, celular)
 * e muda isso com frequência. Por isso tentamos vários, em ordem, até um devolver vídeo.
 * Retorna Buffer JPEG ou null.
 */
const CLIENTES_YOUTUBE = [
  'mweb',          // em 11/12/2026 foi o que entregou a live com cookies
  'web_embedded',  // idem
  null,            // padrão do yt-dlp
  'web_safari',
  'tv',
]

async function captureFrameViaYtDlp(videoId) {
  const cookiesFile = process.env.YOUTUBE_COOKIES_FILE
  let usandoCookies = false
  if (cookiesFile) {
    try { await fs.access(cookiesFile); usandoCookies = true } catch {}
  }
  process.stderr.write(usandoCookies
    ? 'yt-dlp: usando cookies do secret YOUTUBE_COOKIES\n'
    : 'yt-dlp: SEM cookies (secret YOUTUBE_COOKIES vazio) — o YouTube deve bloquear\n')

  for (const cliente of CLIENTES_YOUTUBE) {
    const nome = cliente ?? 'padrão'
    const args = [
      // aceita qualquer formato de vídeo até 1080p, inclusive HLS (m3u8), que é o comum em lives
      '-f', 'bv*[height<=1080][height>=720]/bv*[height<=1080]/b',
      '--no-playlist', '--no-warnings', '--get-url',
    ]
    if (usandoCookies) args.unshift('--cookies', cookiesFile)
    if (cliente) args.push('--extractor-args', `youtube:player_client=${cliente}`)
    args.push(`https://www.youtube.com/watch?v=${videoId}`)

    let streamUrl
    try {
      const { stdout } = await execFileAsync('yt-dlp', args, { timeout: 45_000 })
      streamUrl = stdout.trim().split('\n')[0]
      if (!streamUrl?.startsWith('http')) throw new Error('URL de stream inválida')
    } catch (err) {
      const erro = (err.stderr || err.message || '').split('\n').filter((l) => /ERROR/.test(l)).join(' ') || err.message
      process.stderr.write(`yt-dlp [cliente ${nome}]: ${erro.slice(0, 300)}\n`)
      if (/not a bot|Sign in to confirm/i.test(erro)) {
        process.stderr.write(usandoCookies
          ? '⚠ COOKIES RECUSADOS OU EXPIRADOS: exporte de novo (janela anônima) e atualize o secret YOUTUBE_COOKIES\n'
          : '⚠ YouTube pediu login: configure o secret YOUTUBE_COOKIES\n')
        await fs.writeFile('/tmp/orizania-captura.txt', usandoCookies ? 'cookies_expirados' : 'sem_cookies').catch(() => {})
        return null   // trocar de cliente não resolve bloqueio de login
      }
      continue
    }

    try {
      await execFileAsync('ffmpeg', ['-y', '-loglevel', 'error', '-i', streamUrl, '-vframes', '1', '-q:v', '1', FRAME_PATH], { timeout: 60_000 })
      const buffer = await fs.readFile(FRAME_PATH)
      const meta = await sharp(buffer).metadata()
      process.stderr.write(`Frame AO VIVO capturado (cliente ${nome}): ${meta.width}×${meta.height}, ${buffer.length} bytes\n`)
      await fs.writeFile('/tmp/orizania-captura.txt', `ao_vivo ${nome}`).catch(() => {})
      return buffer
    } catch (err) {
      process.stderr.write(`ffmpeg [cliente ${nome}]: ${(err.stderr || err.message).slice(0, 300)}\n`)
    }
  }
  process.stderr.write('yt-dlp: nenhum cliente do YouTube entregou vídeo\n')
  await fs.writeFile('/tmp/orizania-captura.txt', 'sem_formato').catch(() => {})
  return null
}

// Calibração — confirmada com a Defesa Civil: cada número é 1 m, zero na base da régua
const CALIB = {
  xDica: parseInt(process.env.RULER_SCAN_X || '918', 10),
  y3m: parseInt(process.env.RULER_Y_MAX || '296', 10),
  y0m: parseInt(process.env.RULER_Y_MIN || '611', 10),
  mMax: parseFloat(process.env.RULER_M_MAX || '3'),
  mMin: parseFloat(process.env.RULER_M_MIN || '0'),
}
const HISTORICO_URL =
  'https://raw.githubusercontent.com/lucasdesa02/monitor-das-aguas/camera-data/orizania-history.json'

// Tolerâncias
const CONCORDANCIA_M = 0.15   // algoritmo e IA "concordam" se diferirem até 15 cm
const SALTO_MAX_M = 0.5       // variação máxima aceitável sem confirmação da IA
const SALTO_JANELA_MIN = 90   // ...em relação a uma leitura de até 90 min atrás

const yParaMetros = (y) => CALIB.mMin + ((CALIB.y0m - y) / (CALIB.y0m - CALIB.y3m)) * (CALIB.mMax - CALIB.mMin)

/**
 * Recorte da régua para a IA: ampliado 2×, com linhas e rótulos 0 m, 1 m, 2 m, 3 m
 * desenhados na lateral. Sem isso a régua ocupa ~8 px numa imagem de 640 px e a IA chuta.
 */
async function montarRecorteIA(frame1080, xRegua) {
  const x0 = Math.max(0, xRegua - 160)
  const y0 = Math.max(0, CALIB.y3m - 70)
  const largura = 320
  const altura = Math.min(1080 - y0, CALIB.y0m - CALIB.y3m + 170)
  const escala = 2

  const marcas = []
  for (let m = Math.ceil(CALIB.mMin); m <= CALIB.mMax; m++) {
    const y = ((CALIB.y0m - ((m - CALIB.mMin) / (CALIB.mMax - CALIB.mMin)) * (CALIB.y0m - CALIB.y3m)) - y0) * escala
    const xIni = (xRegua - x0 + 22) * escala
    marcas.push(
      `<line x1="${xIni}" y1="${y}" x2="${largura * escala}" y2="${y}" stroke="#00e5ff" stroke-width="3"/>` +
      `<text x="${largura * escala - 8}" y="${y - 8}" font-size="30" font-family="sans-serif" font-weight="bold" fill="#00e5ff" stroke="#000" stroke-width="1" text-anchor="end">${m} m</text>`
    )
  }
  const svg = Buffer.from(
    `<svg width="${largura * escala}" height="${altura * escala}" xmlns="http://www.w3.org/2000/svg">${marcas.join('')}</svg>`
  )

  return sharp(frame1080, { raw: { width: 1920, height: 1080, channels: 3 } })
    .extract({ left: x0, top: y0, width: largura, height: altura })
    .resize({ width: largura * escala, height: altura * escala, kernel: 'lanczos3' })
    .composite([{ input: svg, top: 0, left: 0 }])
    .jpeg({ quality: 90 })
    .toBuffer()
}

/**
 * Escolhe dois modelos do Gemini: principal e reserva.
 *   Principal: GEMINI_MODEL, ou o Flash estável mais recente.
 *   Reserva:   GEMINI_MODEL_BACKUP, ou o Flash-Lite mais recente (mais rápido, usado
 *              quando o principal demora demais, falha ou bate no limite gratuito).
 * Os nomes mudam a cada versão, por isso a lista vem da própria API.
 */
async function escolherModelosGemini(chave) {
  let disponiveis = []
  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {
      headers: { 'x-goog-api-key': chave },
      signal: AbortSignal.timeout(30_000),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 200)}`)
    const { models = [] } = await res.json()
    disponiveis = models
      .filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map((m) => m.name.replace(/^models\//, ''))
      .filter((n) => /flash/i.test(n) && !/(image|tts|audio|live|embedding|thinking-exp)/i.test(n))
  } catch (err) {
    process.stderr.write(`IA: não consegui listar modelos (${err.message})\n`)
  }
  const versao = (n) => parseFloat((n.match(/(\d+(\.\d+)?)/) || [0, 0])[1])
  const instavel = (n) => (/preview|exp/i.test(n) ? 1 : 0)
  const ordenar = (lista) => [...lista].sort((x, y) => instavel(x) - instavel(y) || versao(y) - versao(x))

  const principal = process.env.GEMINI_MODEL || ordenar(disponiveis.filter((n) => !/lite/i.test(n)))[0]
  const reserva = process.env.GEMINI_MODEL_BACKUP
    || ordenar(disponiveis.filter((n) => /lite/i.test(n) && n !== principal))[0]
    || ordenar(disponiveis.filter((n) => n !== principal))[0]
  return [principal, reserva].filter(Boolean)
}

/**
 * Segunda opinião via Gemini (plano gratuito do Google AI Studio; chave no secret GEMINI_API_KEY).
 * @returns {{ nivel_m: number|null, abaixo_de_zero: boolean, visivel: boolean, cena_correta: boolean } | null}
 */
async function consultarIA(recorteJpeg) {
  const chave = process.env.GEMINI_API_KEY
  if (!chave) {
    process.stderr.write('IA: sem GEMINI_API_KEY — pulando segunda opinião\n')
    return null
  }
  const pergunta = [
    'Recorte ampliado de uma câmera de monitoramento de rio em Orizânia/MG.',
    'Há uma régua linimétrica amarela vertical. As linhas ciano desenhadas à direita marcam 0 m, 1 m, 2 m e 3 m',
    '(cada número da régua é 1 metro; o zero fica na base da régua).',
    'Tarefa: encontre onde a superfície da água encosta na régua e diga a altura em metros,',
    'interpolando entre as linhas ciano, com precisão de 0,05 m.',
    'Se a água estiver abaixo da base da régua, responda abaixo_de_zero true e nivel_m 0.',
    'Se não houver régua amarela ou a imagem não for uma câmera de rio, responda cena_correta false.',
    'Se estiver escuro ou borrado demais para ver a linha d\'água, responda visivel false.',
    'Responda SOMENTE com JSON: {"nivel_m": número ou null, "abaixo_de_zero": true/false, "visivel": true/false, "cena_correta": true/false}',
  ].join(' ')

  let etapa = 'escolher modelos'
  try {
    const modelos = await escolherModelosGemini(chave)
    if (!modelos.length) throw new Error('nenhum modelo Flash disponível para esta chave')
    process.stderr.write(`IA: principal=${modelos[0]} reserva=${modelos[1] ?? '(nenhuma)'}\n`)

    const corpo = JSON.stringify({
      contents: [{
        parts: [
          { text: pergunta },
          { inline_data: { mime_type: 'image/jpeg', data: recorteJpeg.toString('base64') } },
        ],
      }],
      generationConfig: { temperature: 0, responseMimeType: 'application/json' },
    })

    // Principal com até 120 s; se falhar, demorar demais, der erro 5xx ou 429, vai para a reserva (90 s)
    let res = null
    let modelo = null
    for (const [i, m] of modelos.entries()) {
      modelo = m
      etapa = `analisar imagem com ${m}`
      const t1 = Date.now()
      try {
        res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
          method: 'POST',
          headers: { 'x-goog-api-key': chave, 'Content-Type': 'application/json' },
          body: corpo,
          signal: AbortSignal.timeout(i === 0 ? 120_000 : 90_000),
        })
        process.stderr.write(`IA: ${m} respondeu em ${Date.now() - t1} ms (HTTP ${res.status})\n`)
        if (res.ok) break
        if (res.status !== 429 && res.status < 500) break   // erro de chave/pedido: trocar de modelo não ajuda
      } catch (err) {
        process.stderr.write(`IA: ${m} falhou após ${Date.now() - t1} ms: ${err.message}\n`)
        res = null
      }
      if (i < modelos.length - 1) process.stderr.write('IA: tentando o modelo reserva\n')
    }
    if (!res) throw new Error('nenhum modelo respondeu')
    const bruto = await res.text()
    process.stderr.write(`IA (${modelo}) HTTP ${res.status}: ${bruto.slice(0, 500)}\n`)
    if (res.status === 429) {
      process.stderr.write('IA: limite gratuito atingido — seguindo só com o algoritmo\n')
      return null
    }
    if (!res.ok) return null
    const texto = (JSON.parse(bruto).candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('')
    const json = texto.match(/\{[\s\S]*\}/)
    if (!json) return null
    const r = JSON.parse(json[0])
    return {
      modelo,
      nivel_m: typeof r.nivel_m === 'number' ? r.nivel_m : null,
      abaixo_de_zero: r.abaixo_de_zero === true,
      visivel: r.visivel !== false,
      cena_correta: r.cena_correta !== false,
    }
  } catch (err) {
    process.stderr.write(`IA falhou na etapa "${etapa}": ${err.message}\n`)
    return null
  }
}

// Última leitura publicada (o /tmp não sobrevive entre execuções do Actions; o histórico sim)
async function ultimaLeitura() {
  try {
    const res = await fetch(`${HISTORICO_URL}?t=${Date.now()}`, { signal: AbortSignal.timeout(8_000) })
    if (!res.ok) return null
    const hist = await res.json()
    const ultima = [...hist].reverse().find((e) => e.level_m != null && e.confidence !== 'low')
    if (!ultima) return null
    const idadeMin = (Date.now() - new Date(ultima.timestamp).getTime()) / 60_000
    return idadeMin <= SALTO_JANELA_MIN ? { ...ultima, idadeMin } : null
  } catch {
    return null
  }
}

/**
 * Junta algoritmo + IA + histórico numa decisão.
 * Regra de ouro: num site de alerta de enchente, "sem leitura" é melhor que número errado.
 */
function decidir({ algo, ia, anterior, usouThumbnail }) {
  const fonte = usouThumbnail ? 'thumbnail' : 'camera-youtube'
  const algoOk = algo.status === 'ok' || algo.status === 'abaixo_de_zero'
  const algoM = algoOk ? algo.nivel_m : null
  const iaOk = ia && ia.cena_correta && ia.visivel
  const iaM = iaOk ? (ia.abaixo_de_zero ? 0 : ia.nivel_m) : null
  const base = { source: fonte, algoritmo_m: algoM, ia_m: iaM, qualidade_algoritmo: algo.qualidade }

  if (ia && ia.cena_correta === false) {
    return { ...base, level_m: null, error: 'cena_incorreta', confidence: 'none' }
  }
  if (!algoOk) {
    return { ...base, level_m: null, error: 'algoritmo_sem_leitura', motivo: algo.motivo, confidence: 'none' }
  }

  const concorda = iaM !== null && Math.abs(iaM - algoM) <= CONCORDANCIA_M
  const discorda = iaM !== null && !concorda

  if (discorda) {
    return { ...base, level_m: null, error: 'divergencia', confidence: 'none' }
  }

  // Salto grande em relação à última leitura confiável só passa se a IA confirmar
  if (anterior && Math.abs(algoM - anterior.level_m) > SALTO_MAX_M && !concorda) {
    return { ...base, level_m: null, error: 'salto_nao_confirmado', anterior_m: anterior.level_m, confidence: 'none' }
  }

  let confidence
  if (concorda) confidence = usouThumbnail ? 'medium' : 'high'
  else confidence = algo.qualidade === 'alta' ? 'medium' : 'low'   // IA indisponível

  const abaixoDeZero = algo.status === 'abaixo_de_zero'
  return { ...base, level_m: abaixoDeZero ? 0 : algoM, below_zero: abaixoDeZero || undefined, confidence }
}

async function main() {
  const videoId = await getLiveVideoId()
  if (!videoId) {
    process.stderr.write('Câmera offline — encerrando sem publicar.\n')
    process.stdout.write(JSON.stringify({ level_m: null, error: 'camera_offline', confidence: 'none' }) + '\n')
    return
  }

  let buffer = await captureFrameViaYtDlp(videoId)
  let usouThumbnail = false
  if (!buffer) {
    process.stderr.write('Fallback: usando thumbnail do YouTube\n')
    try {
      const res = await fetch(`https://img.youtube.com/vi/${videoId}/maxresdefault.jpg?t=${Date.now()}`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (compatible; HydroMonitor/1.0)' },
        signal: AbortSignal.timeout(15_000),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      buffer = Buffer.from(await res.arrayBuffer())
      usouThumbnail = true
    } catch (err) {
      process.stderr.write(`Erro ao baixar thumbnail: ${err.message}\n`)
      process.stdout.write(JSON.stringify({ level_m: null, error: 'download_failed', confidence: 'none' }) + '\n')
      return
    }
  }

  // Normaliza tudo para 1920×1080 RGB (a calibração é em 1080p)
  let frame
  try {
    frame = await sharp(buffer).removeAlpha().resize({ width: 1920, height: 1080, fit: 'fill' }).raw().toBuffer()
    await sharp(buffer).jpeg({ quality: 85 }).toFile(FRAME_PATH)
  } catch (err) {
    process.stderr.write(`Erro ao processar imagem: ${err.message}\n`)
    process.stdout.write(JSON.stringify({ level_m: null, error: 'image_error', confidence: 'none' }) + '\n')
    return
  }

  // 1. Algoritmo
  const algo = detectarNivel(frame, 1920, 1080, 3, CALIB)
  process.stderr.write(`Algoritmo: ${algo.status} nivel=${algo.nivel_m ?? '-'} qualidade=${algo.qualidade} ${algo.motivo ?? ''}\n`)
  process.stderr.write(`Algoritmo diag: ${JSON.stringify(algo.diag)}\n`)

  // 2. IA (recorte da régua no X que o algoritmo achou)
  let ia = null
  try {
    const recorte = await montarRecorteIA(frame, algo.xRegua)
    await fs.writeFile('/tmp/orizania-recorte-ia.jpg', recorte).catch(() => {})
    ia = await consultarIA(recorte)
  } catch (err) {
    process.stderr.write(`Recorte/IA falhou: ${err.message}\n`)
  }
  process.stderr.write(`IA: ${JSON.stringify(ia)}\n`)

  // 3. Histórico + decisão
  const anterior = await ultimaLeitura()
  const decisao = decidir({ algo, ia, anterior, usouThumbnail })
  process.stderr.write(`Decisão: ${JSON.stringify(decisao)}\n`)
  process.stdout.write(JSON.stringify(decisao) + '\n')
}

main().catch((err) => {
  process.stderr.write(`Erro fatal: ${err.stack || err.message}\n`)
  process.stdout.write(JSON.stringify({ level_m: null, error: 'fatal', confidence: 'none' }) + '\n')
})
