import { readdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/** Чтение начертаний с диска — для тестов и CLI. Сервер берёт их из server assets. */
export function fontsFromDisk(
  dir = resolve(process.cwd(), 'server/pdf/fonts'),
): Record<string, Uint8Array> {
  const out: Record<string, Uint8Array> = {}
  for (const name of readdirSync(dir)) {
    if (name.endsWith('.woff')) out[name] = readFileSync(resolve(dir, name))
  }
  return out
}
