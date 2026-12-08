export interface CptecDayForecast {
  date: string;
  condition: string;
  conditionLabel: string;
  conditionRain: boolean;
  maxTemp: number;
  minTemp: number;
  uvIndex: number;
}

export interface CptecForecast {
  city: string;
  state: string;
  updatedAt: string;
  days: CptecDayForecast[];
}

const TEMPO: Record<string, { label: string; rain: boolean }> = {
  cl:   { label: 'Céu Claro',                rain: false },
  ps:   { label: 'Predomínio de Sol',         rain: false },
  pn:   { label: 'Parcialmente Nublado',      rain: false },
  n:    { label: 'Nublado',                   rain: false },
  e:    { label: 'Encoberto',                 rain: false },
  nv:   { label: 'Nevoeiro',                  rain: false },
  g:    { label: 'Geada',                     rain: false },
  ne:   { label: 'Neve',                      rain: false },
  in:   { label: 'Instável',                  rain: true  },
  ci:   { label: 'Chuvas Isoladas',           rain: true  },
  c:    { label: 'Chuva',                     rain: true  },
  ch:   { label: 'Chuvoso',                   rain: true  },
  cv:   { label: 'Chuvisco',                  rain: true  },
  pc:   { label: 'Pancadas de Chuva',         rain: true  },
  pp:   { label: 'Poss. de Pancadas',         rain: true  },
  psc:  { label: 'Possibilidade de Chuva',    rain: true  },
  pscm: { label: 'Poss. Chuva de Manhã',      rain: true  },
  psct: { label: 'Poss. Chuva à Tarde',       rain: true  },
  pscn: { label: 'Poss. Chuva à Noite',       rain: true  },
  cm:   { label: 'Chuva de Manhã',            rain: true  },
  ct:   { label: 'Chuva à Tarde',             rain: true  },
  cn:   { label: 'Chuva à Noite',             rain: true  },
  pm:   { label: 'Pancadas de Manhã',         rain: true  },
  pt:   { label: 'Pancadas à Tarde',          rain: true  },
  pnt:  { label: 'Pancadas à Noite',          rain: true  },
  npt:  { label: 'Nublado c/ Pancadas',       rain: true  },
  npn:  { label: 'Nublado c/ Pancadas',       rain: true  },
  t:    { label: 'Tempestade',                rain: true  },
  nd:   { label: 'Não Definido',              rain: false },
};

function getTag(xml: string, tag: string): string | null {
  const m = xml.match(new RegExp(`<${tag}[^>]*>([^<]*)<\\/${tag}>`));
  return m ? m[1].trim() : null;
}

function getAllBlocks(xml: string, tag: string): string[] {
  const regex = new RegExp(`<${tag}[^>]*>[\\s\\S]*?<\\/${tag}>`, 'g');
  return [...xml.matchAll(regex)].map(m => m[0]);
}

export async function fetchCptecForecast(lat: number, lon: number): Promise<CptecForecast | null> {
  const url = `http://servicos.cptec.inpe.br/XML/cidade/7dias/${lat}/${lon}/previsaoLatLon.xml`;
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(8000),
      next: { revalidate: 3600 },
    });
    if (!res.ok) return null;

    const buf = await res.arrayBuffer();
    const xml = new TextDecoder('iso-8859-1').decode(buf);

    const city = getTag(xml, 'nome') ?? '';
    const state = getTag(xml, 'uf') ?? '';
    const updatedAt = getTag(xml, 'atualizacao') ?? '';

    const days: CptecDayForecast[] = getAllBlocks(xml, 'previsao').map(block => {
      const condition = getTag(block, 'tempo') ?? 'nd';
      const info = TEMPO[condition] ?? { label: 'Não Definido', rain: false };
      return {
        date: getTag(block, 'dia') ?? '',
        condition,
        conditionLabel: info.label,
        conditionRain: info.rain,
        maxTemp: parseInt(getTag(block, 'maxima') ?? '0', 10),
        minTemp: parseInt(getTag(block, 'minima') ?? '0', 10),
        uvIndex: parseFloat(getTag(block, 'iuv') ?? '0'),
      };
    });

    return { city, state, updatedAt, days };
  } catch {
    return null;
  }
}
