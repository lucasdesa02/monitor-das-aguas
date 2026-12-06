import { NextResponse } from 'next/server'

// Branch camera-data do mesmo repositório — atualizada pelo GitHub Action
const GITHUB_RAW_URL =
  'https://raw.githubusercontent.com/lucasdesa02/monitor-das-aguas/camera-data/orizania-latest.json'

export const revalidate = 900  // revalida a cada 15 min no cache do Next.js

export async function GET() {
  try {
    const res = await fetch(GITHUB_RAW_URL, {
      next: { revalidate: 900 },
      signal: AbortSignal.timeout(8_000),
    })

    if (!res.ok) {
      return NextResponse.json(
        { level_m: null, error: 'sem_dados', message: 'Branch camera-data ainda não possui dados. Execute o GitHub Action primeiro.' },
        { status: 200 }
      )
    }

    const data = await res.json()

    return NextResponse.json(data, {
      headers: { 'Cache-Control': 's-maxage=900, stale-while-revalidate=300' },
    })
  } catch {
    return NextResponse.json(
      { level_m: null, error: 'timeout', message: 'Falha ao buscar dados da câmera' },
      { status: 200 }
    )
  }
}
