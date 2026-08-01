import { Directory, File, Paths } from 'expo-file-system'

/**
 * Synthesised audio has to become a file before it can become a sound.
 *
 * `expo-audio` plays from a URI, and ElevenLabs returns bytes. Data URIs are not
 * a reliable bridge on iOS (AVPlayer will not decode them), so the bytes land in
 * the cache directory and the player is handed a `file://` URI.
 *
 * The cache directory specifically, not documents: this is regenerable output.
 * The OS is welcome to evict it under storage pressure, and losing it costs one
 * more synthesis call.
 *
 * Isolated in its own module so `elevenlabs.ts` stays free of native filesystem
 * calls and can be unit-tested without mocking them.
 */

const DIRECTORY = 'coach-audio'

/** mp3 by default, because `OUTPUT_FORMAT` in `elevenlabs.ts` asks for mp3. */
const EXTENSIONS: Record<string, string> = {
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/ogg': 'ogg',
  'audio/webm': 'webm',
  'audio/mp4': 'm4a',
  'audio/aac': 'aac',
}

/**
 * Content-Type headers arrive with parameters attached
 * (`audio/mpeg; charset=utf-8`), so match on the media type alone.
 */
export function extensionFor(mimeType: string): string {
  const media = mimeType.split(';')[0]?.trim().toLowerCase() ?? ''
  return EXTENSIONS[media] ?? 'mp3'
}

/**
 * Writes one utterance to the cache and returns its URI.
 *
 * `key` names the file, so the same utterance overwrites rather than
 * accumulating — a conflict brief replayed five times leaves one file, not five.
 * Callers pass something stable and collision-free, e.g. the conflict id.
 */
export function cacheAudio(
  bytes: Uint8Array,
  mimeType: string,
  key: string,
): string {
  const directory = new Directory(Paths.cache, DIRECTORY)
  if (!directory.exists) directory.create({ intermediates: true })

  const file = new File(directory, `${safeKey(key)}.${extensionFor(mimeType)}`)
  // `overwrite` rather than a delete-then-create dance: replaying an utterance
  // must not depend on whether it was ever played before.
  file.create({ overwrite: true, intermediates: true })
  file.write(bytes)

  return file.uri
}

/** Anything that is not a filename character becomes one that is. */
function safeKey(key: string): string {
  const cleaned = key.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '')
  return cleaned || 'utterance'
}

/**
 * Drops every cached utterance. Nothing calls this during the demo; it exists so
 * a real settings screen has an obvious place to hook "clear voice cache" into.
 */
export function clearAudioCache(): void {
  const directory = new Directory(Paths.cache, DIRECTORY)
  if (directory.exists) directory.delete()
}
