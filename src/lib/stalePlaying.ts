import type { KaraokeRequest } from './types'

// Una petición puede quedarse 'playing' para siempre si la cabina/TV se cerró
// a media canción: se considera colgada pasado el doble de su duración más
// 10 min de margen (pausas, reinicios y charlas entre canciones).
export function isStalePlaying(
  r: Pick<KaraokeRequest, 'played_at' | 'duration_seconds'> | null | undefined,
): boolean {
  if (!r?.played_at) return false
  const limit =
    new Date(r.played_at).getTime() + ((r.duration_seconds ?? 300) * 2 + 600) * 1000
  return Date.now() > limit
}
