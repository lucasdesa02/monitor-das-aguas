import { NextResponse } from 'next/server'

const GITHUB_LATEST_URL =
  'https://raw.githubusercontent.com/lucasdesa02/monitor-das-aguas/camera-data/orizania-latest.json'
const GITHUB_HISTORY_URL =
  'https://raw.githubusercontent.com/lucasdesa02/monitor-das-aguas/camera-data/orizania-history.json'

export async function GET() {
  try {
    const [latestResult, historyResult] = await Promise.allSettled([
      fetch(GITHUB_LATEST_URL, { next: { revalidate: 300 }, signal: AbortSignal.timeout(8_000) }),
      fetch(GITHUB_HISTORY_URL, { next: { revalidate: 300 }, signal: AbortSignal.timeout(8_000) }),
    ])

    if (latestResult.status === 'rejected' || !latestResult.value.ok) {
      return NextResponse.json(
        { level_m: null, error: 'sem_dados', history: [], message: 'Branch camera-data ainda não possui dados.' },
        { status: 200 }
      )
    }

    const data = await latestResult.value.json()

    let history: Array<{ level_m: number; timestamp: string; confidence: string }> = []
    if (historyResult.status === 'fulfilled' && historyResult.value.ok) {
      history = await historyResult.value.json()
    }

    return NextResponse.json({ ...data, history }, {
      headers: { 'Cache-Control': 's-maxage=300, stale-while-revalidate=120' },
    })
  } catch {
    return NextResponse.json(
      { level_m: null, error: 'timeout', history: [], message: 'Falha ao buscar dados da câmera' },
      { status: 200 }
    )
  }
}
