'use strict'

/**
 * Detecta a linha da superfície da água num perfil bruto de brilho.
 *
 * @param {Array<{y:number,brightness:number,stdDev:number}>} rawProfile
 *   Perfil bruto (sem suavização), uma entrada por linha Y, do topo (yInicio) à base da régua.
 * @param {{ yInicio: number }} opts
 *   yInicio: coordenada Y do topo da régua (nível máximo, ex: 296 em 1920×1080).
 * @returns {'abaixo_de_zero' | number | null}
 *   'abaixo_de_zero' → régua seca, rio abaixo do zero
 *   number           → Y pixel absoluto da superfície da água
 *   null             → detecção não foi possível
 */
/**
 * Mede o espaçamento periódico das marcas da régua por autocorrelação normalizada.
 * Busca o pico de correlação no intervalo [pMin, pMax] pixels.
 * @returns {Array<{p:number, r:number}>} pontuações por período candidato
 */
function medirPeriodoPx(rawProfile, pMin = 4, pMax = 25) {
  const n = rawProfile.length
  if (n < pMax * 2) return []
  const mean = rawProfile.reduce((s, p) => s + p.brightness, 0) / n
  const variance = rawProfile.reduce((s, p) => s + (p.brightness - mean) ** 2, 0) / n
  if (variance < 1) return []
  const scores = []
  for (let p = pMin; p <= pMax; p++) {
    let sum = 0
    for (let i = 0; i < n - p; i++) {
      sum += (rawProfile[i].brightness - mean) * (rawProfile[i + p].brightness - mean)
    }
    scores.push({ p, r: sum / ((n - p) * variance) })
  }
  return scores
}

function detectarLinhaAgua(rawProfile, { yInicio }) {
  if (!rawProfile || rawProfile.length < 10) return null

  // Mede espaçamento real das marcas finas no frame via autocorrelação normalizada
  const periodoScores = medirPeriodoPx(rawProfile)
  let periodoPx = 10.5  // teórico: 10 cm × (315 px / 300 cm) em 1080p
  if (periodoScores.length > 0) {
    const melhor = periodoScores.reduce((a, b) => a.r > b.r ? a : b)
    periodoPx = melhor.p
    process.stderr.write(
      `Período das marcas: ${periodoPx}px (r=${melhor.r.toFixed(3)}) — ` +
      periodoScores.map(s => `p${s.p}:${s.r.toFixed(3)}`).join(' ') + '\n'
    )
  }

  // Suavização vertical 5px — elimina ruído de marcações (2-3px de altura)
  const SMOOTH = 5, half = Math.floor(SMOOTH / 2)
  const profile = rawProfile.map((_, i) => {
    const s = Math.max(0, i - half), e = Math.min(rawProfile.length - 1, i + half), n = e - s + 1
    const slice = rawProfile.slice(s, e + 1)
    return {
      y:          rawProfile[i].y,
      brightness: slice.reduce((a, p) => a + p.brightness, 0) / n,
      stdDev:     slice.reduce((a, p) => a + p.stdDev, 0) / n,
    }
  })

  const minBright = Math.min(...profile.map(p => p.brightness))
  const maxBright = Math.max(...profile.map(p => p.brightness))
  const contrast  = maxBright - minBright
  const maxStd    = Math.max(...profile.map(p => p.stdDev))

  process.stderr.write(
    `Perfil (yInicio=${yInicio}) — brilho min=${minBright.toFixed(1)} max=${maxBright.toFixed(1)} ` +
    `contrast=${contrast.toFixed(1)} stdMax=${maxStd.toFixed(1)}\n`
  )

  // Pré-check via variância do perfil BRUTO (antes da suavização).
  // Régua seca: marcas escuras (~80) alternando com espaços claros (~200) → std ≈ 60.
  // Água: uniforme escura → std ≈ 5–15.
  const rawBottom  = rawProfile.slice(-50)
  const rawBotMean = rawBottom.reduce((s, p) => s + p.brightness, 0) / rawBottom.length
  const rawBotStd  = Math.sqrt(rawBottom.reduce((s, p) => s + (p.brightness - rawBotMean) ** 2, 0) / rawBottom.length)
  process.stderr.write(`Pré-check: rawBotStd=${rawBotStd.toFixed(1)} rawBotMean=${rawBotMean.toFixed(1)}\n`)
  if (rawBotStd > 25) {
    process.stderr.write('Pré-check: régua seca → abaixo_de_zero\n')
    return 'abaixo_de_zero'
  }

  // Estratégia 1: transição escuro→claro subindo da base
  const darkThresh   = minBright + contrast * 0.35
  const brightThresh = minBright + contrast * 0.55
  for (let i = profile.length - 1; i > 2; i--) {
    const darkZone    = (profile[i].brightness + profile[Math.max(0, i - 1)].brightness) / 2
    const brightAbove = profile[Math.max(0, i - 3)].brightness
    if (darkZone < darkThresh && brightAbove > brightThresh) {
      process.stderr.write(`Est.1 — Y=${profile[i].y} escuro=${darkZone.toFixed(0)} claro=${brightAbove.toFixed(0)}\n`)
      return profile[i].y
    }
  }

  // Estratégia 2: variância — régua tem marcações (alta), água é uniforme (baixa)
  if (maxStd > 4) {
    const varThresh     = maxStd * 0.35
    const BOTTOM_MARGIN = 10
    for (let i = profile.length - 1 - BOTTOM_MARGIN; i >= 2; i--) {
      const varAbove = profile[Math.max(0, i - 3)].stdDev
      if (profile[i].stdDev < varThresh && varAbove > varThresh) {
        process.stderr.write(`Est.2 (variância) — Y=${profile[i].y} stdAbaixo=${profile[i].stdDev.toFixed(1)} stdAcima=${varAbove.toFixed(1)}\n`)
        return profile[i].y
      }
    }
  }

  // Estratégia 3: primeira queda de brilho vindo de baixo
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

module.exports = { detectarLinhaAgua }
