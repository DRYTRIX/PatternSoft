import { isTauri } from './repository'

function bytesToBase64(bytes: Uint8Array): string {
  // Chunked encoding to avoid call stack / argument limits.
  const chunkSize = 0x8000
  let binary = ''
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize)
    binary += String.fromCharCode(...chunk)
  }
  return btoa(binary)
}

export async function tauriWriteBinaryFile(path: string, bytes: Uint8Array): Promise<void> {
  if (!isTauri()) throw new Error('tauriWriteBinaryFile is only available in Tauri')
  const mod = await import('@tauri-apps/api/core')
  await mod.invoke<void>('ps_write_binary_file', { path, bytesBase64: bytesToBase64(bytes) })
}

export async function tauriReadBinaryFile(path: string): Promise<Uint8Array> {
  if (!isTauri()) throw new Error('tauriReadBinaryFile is only available in Tauri')
  const mod = await import('@tauri-apps/api/core')
  const base64 = await mod.invoke<string>('ps_read_binary_file', { path })
  const bin = atob(base64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

