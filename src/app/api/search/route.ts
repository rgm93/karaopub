import { Innertube } from 'youtubei.js'

type SearchResult = {
  videoId: string
  title: string
  channel: string
  thumbnail: string
  durationSeconds: number | null
}

// Innertube instance reuse across invocations / dev reloads
const globalTube = globalThis as unknown as { __karaopubTube?: Innertube }
async function getTube() {
  if (!globalTube.__karaopubTube) {
    globalTube.__karaopubTube = await Innertube.create({
      retrieve_player: false,
      generate_session_locally: true,
    })
  }
  return globalTube.__karaopubTube
}

// ── 1. Innertube (gratis, sin cuota; YouTube a veces bloquea IPs de DC) ──
type TubeVideo = {
  type?: string
  id: string
  title?: { text?: string }
  author?: { name?: string }
  thumbnails?: { url: string }[]
  duration?: { seconds?: number }
}
type TubeSearch = {
  results?: TubeVideo[]
  has_continuation?: boolean
  getContinuation?: () => Promise<TubeSearch>
}

// Cache de objetos Search por consulta: permite pedir páginas de
// continuación sin re-buscar (la instancia vive en globalThis)
const globalSearches = globalThis as unknown as {
  __karaopubSearches?: Map<
    string,
    { search: TubeSearch; items: SearchResult[]; exhausted: boolean }
  >
}
function getSearchCache() {
  if (!globalSearches.__karaopubSearches) globalSearches.__karaopubSearches = new Map()
  if (globalSearches.__karaopubSearches.size > 20) globalSearches.__karaopubSearches.clear()
  return globalSearches.__karaopubSearches
}

function mapVideos(videos: TubeVideo[] | undefined): SearchResult[] {
  return ((videos ?? []) as TubeVideo[])
    .filter((v) => v.type === 'Video')
    .map((v) => ({
      videoId: v.id,
      title: v.title?.text ?? '',
      channel: v.author?.name ?? '',
      thumbnail: v.thumbnails?.[0]?.url ?? '',
      durationSeconds: v.duration?.seconds ?? null,
    }))
}

const PAGE = 10

async function searchInnertube(
  query: string,
  page: number,
): Promise<{ results: SearchResult[]; hasMore: boolean }> {
  const yt = await getTube()
  const cache = getSearchCache()
  let entry = cache.get(query)
  if (!entry) {
    const search = (await yt.search(query, { type: 'video' })) as unknown as TubeSearch
    entry = { search, items: mapVideos(search.results), exhausted: false }
    cache.set(query, entry)
  }
  // Avanza con continuaciones hasta tener los items de la página pedida
  while (!entry.exhausted && entry.items.length < page * PAGE) {
    try {
      const next = await entry.search.getContinuation?.()
      const vids = mapVideos(next?.results)
      if (!next || !vids.length) {
        entry.exhausted = true
        break
      }
      const seen = new Set(entry.items.map((i) => i.videoId))
      entry.items = [...entry.items, ...vids.filter((v) => !seen.has(v.videoId))]
      entry.search = next
      if (next.has_continuation === false) entry.exhausted = true
    } catch {
      entry.exhausted = true
    }
  }
  const results = entry.items.slice((page - 1) * PAGE, page * PAGE)
  return { results, hasMore: !entry.exhausted && results.length === PAGE }
}

// ── 2. Invidious (instancias públicas; van y vienen, probamos varias) ──
const INVIDIOUS = [
  'https://inv.nadeko.net',
  'https://invidious.nerdvpn.de',
  'https://iv.melmac.space',
  'https://invidious.privacyredirect.com',
]

async function searchInvidious(query: string, page: number): Promise<SearchResult[]> {
  for (const base of INVIDIOUS) {
    try {
      const res = await fetch(
        `${base}/api/v1/search?q=${encodeURIComponent(query)}&type=video&page=${page}`,
        { signal: AbortSignal.timeout(4000), next: { revalidate: 0 } },
      )
      if (!res.ok) continue
      const items = (await res.json()) as {
        type?: string
        videoId?: string
        title?: string
        author?: string
        lengthSeconds?: number
        videoThumbnails?: { url: string }[]
      }[]
      const results = items
        .filter((v) => v.type === 'video' && v.videoId)
        .slice(0, 10)
        .map((v) => ({
          videoId: v.videoId!,
          title: v.title ?? '',
          channel: v.author ?? '',
          thumbnail: v.videoThumbnails?.[0]?.url
            ? `https:${v.videoThumbnails[0].url}`
            : `https://i.ytimg.com/vi/${v.videoId}/mqdefault.jpg`,
          durationSeconds: v.lengthSeconds ?? null,
        }))
      if (results.length) return results
    } catch {
      continue
    }
  }
  return []
}

// ── 3. YouTube Data API oficial (si hay key; ~100 búsquedas/día gratis) ──
async function searchDataApi(query: string): Promise<SearchResult[]> {
  const key = process.env.YOUTUBE_API_KEY
  if (!key) return []
  const url =
    `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video` +
    `&videoEmbeddable=true&maxResults=10&q=${encodeURIComponent(query)}&key=${key}`
  const res = await fetch(url, { next: { revalidate: 0 } })
  if (!res.ok) return []
  const data = (await res.json()) as {
    items?: {
      id: { videoId: string }
      snippet: { title: string; channelTitle: string; thumbnails?: { medium?: { url: string } } }
    }[]
  }
  return (data.items ?? []).map((v) => ({
    videoId: v.id.videoId,
    title: v.snippet.title,
    channel: v.snippet.channelTitle,
    thumbnail:
      v.snippet.thumbnails?.medium?.url ??
      `https://i.ytimg.com/vi/${v.id.videoId}/mqdefault.jpg`,
    durationSeconds: null,
  }))
}

// Quita los vídeos que YouTube no permite embeber — la tele no podría reproducirlos
async function filterEmbeddable(results: SearchResult[]): Promise<SearchResult[]> {
  if (!results.length) return results
  try {
    const yt = await getTube()
    const checked = await Promise.all(
      results.map(async (r) => {
        try {
          const info = await yt.getBasicInfo(r.videoId)
          const ps = info.playability_status as
            | { status?: string; embeddable?: boolean; playable_in_embed?: boolean }
            | undefined
          // Solo descartar cuando YouTube confirma: reproducible pero no embebible.
          // Si la respuesta está gateada (bot-check, login, etc.) no sabemos nada → conservar.
          if (ps?.status === 'OK' && (ps.embeddable === false || ps.playable_in_embed === false))
            return null
          return r
        } catch {
          return r // si no se puede comprobar, no lo descartamos
        }
      }),
    )
    return checked.filter((r): r is SearchResult => r !== null)
  } catch {
    return results
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const q = searchParams.get('q')?.trim()
  if (!q || q.length < 2) return Response.json({ results: [], hasMore: false })
  const page = Math.min(5, Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1))

  // ?music=1 → canciones normales para la música de fondo (sin filtro karaoke)
  const query = searchParams.get('music') === '1' ? q : `${q} karaoke`

  let results: SearchResult[] = []
  let hasMore = false
  let source = 'none'

  try {
    const it = await searchInnertube(query, page)
    results = it.results
    hasMore = it.hasMore
    if (results.length) source = 'innertube'
  } catch {
    // sigue con el siguiente
  }
  if (!results.length) {
    results = await searchInvidious(query, page)
    if (results.length) {
      source = 'invidious'
      hasMore = results.length === PAGE
    }
  }
  if (!results.length) {
    try {
      results = await searchDataApi(query)
      if (results.length) source = 'data-api'
    } catch {
      // agotado
    }
  }

  results = await filterEmbeddable(results)

  return Response.json({ results, source, hasMore })
}
