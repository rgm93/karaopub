'use client'

import { useEffect, useRef, useState } from 'react'

type YTPlayer = {
  loadVideoById: (id: string) => void
  cueVideoById: (id: string) => void
  pauseVideo: () => void
  playVideo: () => void
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void
  getDuration: () => number
  getCurrentTime: () => number
  setVolume: (v: number) => void
  unloadModule?: (m: string) => void
  destroy: () => void
}

export type PlayerApi = {
  pause: () => void
  resume: () => void
  restart: () => void
  nearEnd: () => void
  setVolume: (v: number) => void
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement,
        opts: {
          width?: string
          height?: string
          videoId?: string
          playerVars?: Record<string, number | string>
          events?: {
            onReady?: () => void
            onStateChange?: (e: { data: number }) => void
            onError?: (e: { data: number }) => void
            onAutoplayBlocked?: () => void
          }
        },
      ) => YTPlayer
      PlayerState: { ENDED: number }
    }
    onYouTubeIframeAPIReady?: () => void
  }
}

let apiPromise: Promise<NonNullable<Window['YT']>> | null = null
export function loadYouTubeApi() {
  if (!apiPromise) {
    apiPromise = new Promise((resolve) => {
      if (window.YT?.Player) return resolve(window.YT)
      const prev = window.onYouTubeIframeAPIReady
      window.onYouTubeIframeAPIReady = () => {
        prev?.()
        resolve(window.YT!)
      }
      const s = document.createElement('script')
      s.src = 'https://www.youtube.com/iframe_api'
      document.head.appendChild(s)
    })
  }
  return apiPromise
}

type Props = {
  videoId: string | null
  apiRef?: React.MutableRefObject<PlayerApi | null>
  onEnded: () => void
  onError: () => void
  onAutoplayBlocked: () => void
}

export function KaraokePlayer({ videoId, apiRef, onEnded, onError, onAutoplayBlocked }: Props) {
  const containerRef = useRef<HTMLDivElement>(null)
  const playerRef = useRef<YTPlayer | null>(null)
  const [ready, setReady] = useState(false)
  const cbRef = useRef({ onEnded, onError, onAutoplayBlocked })
  cbRef.current = { onEnded, onError, onAutoplayBlocked }

  useEffect(() => {
    let mounted = true
    loadYouTubeApi().then((YT) => {
      if (!mounted || !containerRef.current) return
      if (apiRef) {
        apiRef.current = {
          pause: () => playerRef.current?.pauseVideo(),
          resume: () => playerRef.current?.playVideo(),
          restart: () => playerRef.current?.seekTo(0, true),
          nearEnd: () => {
            const d = playerRef.current?.getDuration() ?? 0
            if (d > 6) playerRef.current?.seekTo(d - 5, true)
          },
          setVolume: (v) => playerRef.current?.setVolume(v),
        }
      }
      playerRef.current = new YT.Player(containerRef.current, {
        width: '100%',
        height: '100%',
        playerVars: {
          autoplay: 1,
          controls: 0,
          rel: 0,
          modestbranding: 1,
          iv_load_policy: 3,
          disablekb: 1,
          fs: 0,
          cc_load_policy: 0,
        },
        events: {
          onReady: () => {
            // Quita el módulo de subtítulos del embed (no queremos CC en la tele)
            playerRef.current?.unloadModule?.('captions')
            if (mounted) setReady(true)
          },
          onStateChange: (e) => {
            if (e.data === YT.PlayerState.ENDED) cbRef.current.onEnded()
          },
          onError: () => cbRef.current.onError(),
          onAutoplayBlocked: () => cbRef.current.onAutoplayBlocked(),
        },
      })
    })
    return () => {
      mounted = false
      if (apiRef) apiRef.current = null
      playerRef.current?.destroy()
      playerRef.current = null
      setReady(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Carga el vídeo solo cuando el player ha disparado onReady
  useEffect(() => {
    if (ready && videoId && playerRef.current) {
      playerRef.current.loadVideoById(videoId)
    }
  }, [ready, videoId])

  // Watchdog: a veces el iframe no dispara ENDED (p.ej. si seekTo al final
  // deja el vídeo stallado en buffering). Si el tiempo queda clavado a
  // <1.5s del final durante 3s, lo tratamos como terminado.
  useEffect(() => {
    if (!ready || !videoId) return
    let frozen = 0
    const t = setInterval(() => {
      const p = playerRef.current
      if (!p) return
      const d = p.getDuration() || 0
      const c = p.getCurrentTime() || 0
      if (d > 0 && c >= d - 1.5) {
        if (++frozen >= 3) cbRef.current.onEnded()
      } else {
        frozen = 0
      }
    }, 1000)
    return () => clearInterval(t)
  }, [ready, videoId])

  return <div ref={containerRef} className="h-full w-full" />
}
