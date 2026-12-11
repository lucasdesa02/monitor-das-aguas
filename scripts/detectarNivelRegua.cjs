/**
 * Detector de nível da régua de Orizânia — v2 (contraste régua × vizinhança).
 *
 * Ideia: acima da água, a régua amarela é muito diferente do que está dos lados
 * (parede, sombra, mato). Abaixo da linha d'água, a faixa da régua e os lados
 * viram "a mesma água". Então, descendo linha a linha, a linha d'água é onde
 * esse contraste despenca e não volta.
 *
 * Funciona de dia e de noite porque compara a régua com a vizinhança na mesma
 * imagem (o limiar é relativo ao contraste da própria régua), e não usa brilho
 * absoluto nem o padrão das marcas.
 *
 * Entrada: pixels RGB crus (Buffer/Uint8Array) de um frame 1920×1080.
 */

const PADRAO = {
  xDica: 918,          // X aproximado do centro da régua (1080p)
  buscaX: 40,          // procura a régua em xDica ± buscaX
  meiaLargura: 5,      // faixa central da régua: x ± 5
  ladoIni: 13,         // vizinhança: de 13 a 20 px para cada lado
  ladoFim: 20,
  y3m: 296,            // Y da marca de 3 m
  y0m: 611,            // Y do zero (base da régua)
  mMax: 3,
  mMin: 0,
  linhasConfirma: 12,  // linhas seguidas com contraste baixo para confirmar a água
  fracaoLimiar: 0.35,  // limiar = 35% do contraste típico da régua seca
}

// sRGB (0–255) → CIE Lab
const srgbParaLinear = (c) => {
  const v = c / 255
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}
const LIN = Array.from({ length: 256 }, (_, i) => srgbParaLinear(i))
const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)

const lab = (data, largura, canais, x, y) => {
  const i = (y * largura + x) * canais
  const r = LIN[data[i]]
  const g = LIN[data[i + 1]]
  const b = LIN[data[i + 2]]
  const X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047
  const Y = 0.2126 * r + 0.7152 * g + 0.0722 * b
  const Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883
  const fy = f(Y)
  return [116 * fy - 16, 500 * (f(X) - fy), 200 * (fy - f(Z))]
}

// Cor média (Lab) de um retângulo
const mediaLab = (img, x0, x1, y0, y1) => {
  const { data, largura, altura, canais } = img
  let L = 0, A = 0, B = 0, n = 0
  for (let y = Math.max(0, y0); y <= Math.min(altura - 1, y1); y++) {
    for (let x = Math.max(0, x0); x <= Math.min(largura - 1, x1); x++) {
      const [l, a, b] = lab(data, largura, canais, x, y)
      L += l; A += a; B += b; n++
    }
  }
  return n ? [L / n, A / n, B / n] : [0, 0, 0]
}

const distancia = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])

// Contraste da régua com os dois lados numa linha (média de ±2 linhas).
// Usa o MENOR dos dois lados: se um lado já é água, a régua ali também é.
const contrasteLinha = (img, cx, y, cfg) => {
  const centro = mediaLab(img, cx - cfg.meiaLargura, cx + cfg.meiaLargura, y - 2, y + 2)
  const esq = mediaLab(img, cx - cfg.ladoFim, cx - cfg.ladoIni, y - 2, y + 2)
  const dir = mediaLab(img, cx + cfg.ladoIni, cx + cfg.ladoFim, y - 2, y + 2)
  return Math.min(distancia(centro, esq), distancia(centro, dir))
}

const mediana = (v) => {
  const s = [...v].sort((a, b) => a - b)
  return s.length ? s[Math.floor(s.length / 2)] : 0
}

// Acha o X da régua: coluna com maior contraste nas linhas de cima (2–3 m),
// que só ficam submersas em cheia grande.
const localizarRegua = (img, cfg) => {
  let melhorX = cfg.xDica
  let melhor = -1
  for (let x = cfg.xDica - cfg.buscaX; x <= cfg.xDica + cfg.buscaX; x += 2) {
    const valores = []
    for (let y = cfg.y3m + 5; y <= cfg.y3m + 95; y += 10) valores.push(contrasteLinha(img, x, y, cfg))
    const score = mediana(valores)
    if (score > melhor) { melhor = score; melhorX = x }
  }
  return { x: melhorX, score: melhor }
}

/**
 * @returns {{
 *   status: 'ok' | 'abaixo_de_zero' | 'invalido',
 *   nivel_m?: number, yAgua?: number, xRegua: number,
 *   qualidade: 'alta' | 'media' | 'baixa', motivo?: string, diag: object
 * }}
 */
const detectarNivel = (data, largura, altura, canais, opcoes = {}) => {
  const cfg = { ...PADRAO, ...opcoes }
  const img = { data, largura, altura, canais }

  const { x: cx, score } = localizarRegua(img, cfg)

  const yIni = cfg.y3m - 20
  const yFim = Math.min(altura - 3, cfg.y0m + 60)
  const perfil = []
  for (let y = yIni; y <= yFim; y++) perfil.push({ y, c: contrasteLinha(img, cx, y, cfg) })

  // Contraste típico da régua seca = mediana do trecho de cima (3 m a ~2,2 m)
  const referencia = mediana(perfil.filter((p) => p.y >= cfg.y3m && p.y <= cfg.y3m + 80).map((p) => p.c))
  const limiar = Math.max(8, cfg.fracaoLimiar * referencia)
  const diag = { xRegua: cx, scoreX: +score.toFixed(1), referencia: +referencia.toFixed(1), limiar: +limiar.toFixed(1) }

  if (referencia < 15) {
    return { status: 'invalido', xRegua: cx, qualidade: 'baixa', motivo: 'régua não visível (noite escura, neblina, câmera mexida ou cheia acima de 2 m)', diag }
  }

  // A régua tem que ser AMARELA no trecho de cima. Isso descarta propaganda,
  // tela de "live offline" ou outro vídeo no lugar da câmera.
  const corRegua = mediaLab(img, cx - cfg.meiaLargura, cx + cfg.meiaLargura, cfg.y3m, cfg.y3m + 80)
  diag.corRegua = corRegua.map((v) => Math.round(v))
  if (corRegua[2] < 10 || Math.abs(corRegua[1]) > 25) {
    return { status: 'invalido', xRegua: cx, qualidade: 'baixa', motivo: 'imagem não parece a câmera de Orizânia (régua amarela não encontrada)', diag }
  }

  // Candidatos a linha d'água: trechos de N linhas seguidas com contraste baixo.
  // Só aceita o candidato se a transição for nítida (régua forte acima, água uniforme
  // abaixo). Quedas falsas (pedra da mesma cor ao lado de um número) têm nitidez ~1.
  const media = (a) => (a.length ? a.reduce((s, p) => s + p.c, 0) / a.length : 0)
  const nitidezEm = (y) => {
    const acima = media(perfil.filter((p) => p.y >= y - 30 && p.y < y - 5))
    const abaixo = media(perfil.filter((p) => p.y > y + 5 && p.y <= y + 30))
    return abaixo > 0 ? acima / abaixo : 99
  }
  let yAgua = null
  let nitidez = 0
  const descartados = []
  let i = 0
  while (i + cfg.linhasConfirma <= perfil.length) {
    if (perfil[i].y < cfg.y3m) { i++; continue }
    let todasBaixas = true
    for (let k = 0; k < cfg.linhasConfirma; k++) {
      if (perfil[i + k].c >= limiar) { todasBaixas = false; break }
    }
    if (!todasBaixas) { i++; continue }
    const n = nitidezEm(perfil[i].y)
    if (n >= 1.8) { yAgua = perfil[i].y; nitidez = n; break }
    descartados.push(`${perfil[i].y}(nit ${n.toFixed(1)})`)
    // pula até o fim desse trecho baixo e continua procurando mais abaixo
    while (i < perfil.length && perfil[i].c < limiar) i++
  }
  diag.descartados = descartados.join(' ')
  diag.perfil = perfil.filter((p) => p.y % 10 === 0).map((p) => `${p.y}:${Math.round(p.c)}`).join(' ')

  if (yAgua === null) {
    return { status: 'invalido', xRegua: cx, qualidade: 'baixa', motivo: 'linha d\'água não encontrada com transição nítida', diag }
  }
  diag.yAgua = yAgua
  diag.nitidez = +nitidez.toFixed(1)

  const qualidade = nitidez >= 3 ? 'alta' : nitidez >= 1.8 ? 'media' : 'baixa'
  const pxPorM = (cfg.y0m - cfg.y3m) / (cfg.mMax - cfg.mMin)
  const nivel = cfg.mMin + (cfg.y0m - yAgua) / pxPorM

  // Margem de ~3 cm: no zero ou abaixo dele, a régua aparece seca até a base
  if (nivel <= 0.03) {
    return { status: 'abaixo_de_zero', nivel_m: 0, yAgua, xRegua: cx, qualidade, diag }
  }
  return { status: 'ok', nivel_m: Math.round(nivel * 100) / 100, yAgua, xRegua: cx, qualidade, diag }
}

module.exports = { detectarNivel, PADRAO }
