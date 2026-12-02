<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Notas operativas (para agentes)

## Deploy

```bash
npx vercel --prod --yes   # alias automático → https://karaopub.pubify.es
```

- En una VM/sesión cloud hace falta `VERCEL_TOKEN` en env o `vercel login` antes.
- El dominio `karaopub.pubify.es` se resuelve por CNAME a Vercel; `karaopub.vercel.app` también sigue vivo (ojo: el localStorage es por dominio).

## Variables de entorno

`.env.local` (no se commitea) necesita solo:

```
NEXT_PUBLIC_SUPABASE_URL=https://flyqqxrkgebekbcrloxy.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon key — está en el .env.local local / dashboard>
```

## Supabase

- **Proyecto**: ref `flyqqxrkgebekbcrloxy` (org "Pubify", eu-north-1). El MCP de Supabase acepta ese `project_id` en `execute_sql`.
- Toda la lógica de cola son **RPCs `security definer`** (`karaoke_*`); el cliente solo usa la anon key. Las claves de host viven en `karaoke_room_keys` (inaccesible por RLS desde el cliente).
- **Lag de PostgREST**: tras `CREATE OR REPLACE FUNCTION`, una firma nueva puede dar 404 ~1 minuto por caché de esquema — no es un fallo del código.
- `REPLICA IDENTITY FULL` en karaoke_requests/rooms/bgm → realtime emite UPDATEs filtrados.

## Sala de pruebas

- Código `RK85K` (pub "Pub Raymi"). El `host_key` está en `karaoke_room_keys` (join por `karaoke_rooms.code='RK85K'`); la cabina acepta `?k=<host_key>` por URL.
- En QR/URLs va el `pub_id` (uuid), NO el `room_id` — filtrar realtime o requests por el id correcto.

## Verificación

```bash
npx next build   # ~3s, es el único check; no hay suite de tests
```

## Arquitectura rápida

- `src/lib/useRoom.ts` — suscripción `postgres_changes` event `*` a karaoke_requests/rooms/bgm filtrada por `room_id`/`id`.
- Cliente: `src/app/[pub]/[code]/client.tsx`. Cabina: `src/app/pub-owner/cabina/[code]/client.tsx` (acepta `?k=`). TV: `src/app/pub-owner/tv/[code]/client.tsx` — **la TV es el motor de cola** (llama `karaoke_start_next`/`karaoke_finish_current`).
- `played_at` marca el inicio de una 'playing'; `src/lib/stalePlaying.ts` detecta colgadas (duración×2 + 10min) y TV/cabina las cierran solas. El player además tiene watchdog por si YouTube no emite ENDED.
- localStorage: `karaopub_device` (deviceKey), `karaopub_my_{code}` (ids propios), `karaopub_name`, `karaopub_emoji`, `karaopub_host_{code}`, `karaopub_lang`.
- i18n: `src/lib/i18n.ts` (ES/EN; el idioma se autodetecta por `navigator.language`).
- Node 20 en tests standalone de realtime necesita el paquete `ws`.
