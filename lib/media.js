/**
 * Video acquisition and frame extraction.
 * No npm dependencies: FFmpeg and (for web-page links) yt-dlp come from config,
 * a managed copy under DSH_HOME, PATH, or a first-use download.
 */
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import fs from 'node:fs/promises'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { gunzipSync } from 'node:zlib'
import { JobError, abortError, isAbort, isTimeout, truncate } from './errors.js'

const CONTENT_TYPE_EXT = {
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
  'video/x-matroska': '.mkv',
  'video/x-msvideo': '.avi',
  'video/mpeg': '.mpeg',
  'video/mp2t': '.ts',
  'video/x-flv': '.flv',
  'video/3gpp': '.3gp',
}
export const VIDEO_EXTENSIONS = new Set([...Object.values(CONTENT_TYPE_EXT), '.m4v', '.wmv', '.mpg'])

const FFMPEG_PLATFORMS = ['win32-x64', 'win32-ia32', 'linux-x64', 'linux-arm64', 'linux-arm', 'linux-ia32', 'darwin-x64', 'darwin-arm64']
const FFMPEG_REGISTRIES = ['https://registry.npmmirror.com', 'https://registry.npmjs.org']
const EXE = process.platform === 'win32' ? '.exe' : ''

function dshHome() {
  return process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
}
function managedFfmpegPath() {
  return path.join(dshHome(), 'video-assets', 'bin', `ffmpeg${EXE}`)
}
function sharedFfmpegPaths() {
  return [
    path.join(dshHome(), 'video-blooper-check', 'bin', `ffmpeg${EXE}`),
  ]
}
function managedYtDlpPath() {
  return path.join(dshHome(), 'video-assets', 'bin', `yt-dlp${EXE}`)
}

async function fileExists(target) {
  try { await fs.access(target); return true } catch { return false }
}

function describeFetchError(error) {
  const cause = error?.cause
  if (cause?.code) return String(cause.code)
  if (error?.code) return String(error.code)
  return truncate(error?.message || 'network error', 160)
}

/** Run a child process with file-backed stdio (works in restricted Windows sandboxes). */
export async function runProcess(command, args, { signal, cwd, env } = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'gyt-video-assets-'))
  const outPath = path.join(dir, 'stdout')
  const errPath = path.join(dir, 'stderr')
  let outHandle
  let errHandle
  let child
  try {
    outHandle = await fs.open(outPath, 'w')
    errHandle = await fs.open(errPath, 'w')
    child = spawn(command, args, {
      cwd, env, windowsHide: true,
      stdio: ['ignore', outHandle.fd, errHandle.fd],
    })
  } catch (error) {
    await outHandle?.close().catch(() => {})
    await errHandle?.close().catch(() => {})
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {})
    throw error
  }
  const result = new Promise((resolve, reject) => {
    let aborted = false
    const onAbort = () => {
      aborted = true
      try { child.kill() } catch { /* ignore */ }
    }
    if (signal) {
      if (signal.aborted) onAbort()
      else signal.addEventListener('abort', onAbort, { once: true })
    }
    const cleanup = () => { if (signal) signal.removeEventListener('abort', onAbort) }
    child.on('error', (error) => { cleanup(); reject(error) })
    child.on('close', (code) => {
      cleanup()
      if (aborted || signal?.aborted) { reject(abortError()); return }
      resolve({ code: code ?? 1 })
    })
  })
  result.catch(() => {})
  await outHandle.close().catch(() => {})
  await errHandle.close().catch(() => {})
  try {
    const done = await result
    const limit = 1024 * 1024
    const [stdout, stderr] = await Promise.all([
      fs.readFile(outPath, 'utf8').then((t) => t.slice(0, limit)).catch(() => ''),
      fs.readFile(errPath, 'utf8').then((t) => t.slice(0, limit)).catch(() => ''),
    ])
    return { code: done.code, stdout, stderr }
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}

async function probeExecutable(command, args, signal) {
  try {
    const result = await runProcess(command, args, { signal })
    return result.code === 0
  } catch {
    return false
  }
}

// ---------------------------------------------------------------------------
// Reference validation
// ---------------------------------------------------------------------------

function isPrivateIPv4(host) {
  const parts = host.split('.').map(Number)
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false
  const [a, b] = parts
  return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127)
    || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19))
    || a >= 224
}

function isPrivateIPv6(host) {
  const value = host.toLowerCase()
  if (value === '::1' || value === '::') return true
  if (value.startsWith('fc') || value.startsWith('fd')) return true
  if (value.startsWith('fe8') || value.startsWith('fe9') || value.startsWith('fea') || value.startsWith('feb')) return true
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(value)
  if (mapped) return isPrivateIPv4(mapped[1])
  return false
}

/** Validate one user-supplied http(s) link and reject local/private literals by default. */
export function validateVideoUrl(raw, config) {
  const input = typeof raw === 'string' ? raw.trim() : ''
  if (!input) throw new JobError('URL_INVALID', 'empty link')
  let url
  try { url = new URL(input) } catch { throw new JobError('URL_INVALID', 'not a URL') }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new JobError('URL_INVALID', `unsupported scheme ${url.protocol}`)
  if (!url.hostname) throw new JobError('URL_INVALID', 'missing host')
  if (config.allowPrivateHosts !== true) {
    const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase()
    const ipVersion = net.isIP(host)
    const blocked = host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')
      || (ipVersion === 4 && isPrivateIPv4(host)) || (ipVersion === 6 && isPrivateIPv6(host))
    if (blocked) throw new JobError('URL_NOT_ALLOWED', host)
  }
  return url
}

// ---------------------------------------------------------------------------
// FFmpeg resolution and first-use download
// ---------------------------------------------------------------------------

function platformAssetKey() {
  const key = `${process.platform}-${process.arch}`
  if (FFMPEG_PLATFORMS.includes(key)) return key
  throw new JobError('FFMPEG_UNAVAILABLE', `no managed FFmpeg build for ${key}; install FFmpeg and set ffmpegPath`)
}
function readCString(buffer, start, length) {
  const slice = buffer.subarray(start, start + length)
  const end = slice.indexOf(0)
  return (end === -1 ? slice : slice.subarray(0, end)).toString('utf8')
}
function extractTarEntry(tar, predicate) {
  let offset = 0
  let longName = null
  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512)
    if (header.every((byte) => byte === 0)) break
    let entryName = readCString(header, 0, 100)
    const prefix = readCString(header, 345, 155)
    if (prefix) entryName = `${prefix}/${entryName}`
    let size = Number.parseInt(readCString(header, 124, 12).trim() || '0', 8)
    if (!Number.isFinite(size) || size < 0) size = 0
    const type = String.fromCharCode(header[156] || 48)
    const dataStart = offset + 512
    const dataEnd = Math.min(dataStart + size, tar.length)
    const data = tar.subarray(dataStart, dataEnd)
    if (type === 'L') {
      longName = data.toString('utf8').replace(/\0+$/, '')
      offset = dataStart + Math.ceil(size / 512) * 512
      continue
    }
    if (longName) { entryName = longName; longName = null }
    if ((type === '0' || type === '\0' || type === '7') && predicate(entryName)) return Buffer.from(data)
    offset = dataStart + Math.ceil(size / 512) * 512
  }
  return null
}

const pendingFfmpeg = new Map()
async function downloadFfmpeg(target, config, signal) {
  let pending = pendingFfmpeg.get(target)
  if (!pending) {
    pending = doDownloadFfmpeg(target, config).finally(() => pendingFfmpeg.delete(target))
    pendingFfmpeg.set(target, pending)
  }
  if (!signal) return pending
  if (signal.aborted) throw abortError()
  return new Promise((resolve, reject) => {
    const onAbort = () => reject(abortError())
    signal.addEventListener('abort', onAbort, { once: true })
    pending.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort))
  })
}

async function doDownloadFfmpeg(target, config) {
  const key = platformAssetKey()
  const binaryName = `ffmpeg${EXE}`
  const errors = []
  for (const registry of FFMPEG_REGISTRIES) {
    const signal = AbortSignal.timeout(config.downloadTimeoutMs)
    try {
      const metaResponse = await fetch(`${registry}/@ffmpeg-installer/${key}`, {
        signal, headers: { accept: 'application/json', 'user-agent': 'gyt-video-assets' },
      })
      if (!metaResponse.ok) { errors.push(`${registry}: HTTP ${metaResponse.status}`); continue }
      const meta = await metaResponse.json()
      const version = meta?.['dist-tags']?.latest
      const tarball = meta?.versions?.[version]?.dist?.tarball
      if (typeof tarball !== 'string' || !/^https:\/\//.test(tarball)) { errors.push(`${registry}: no tarball`); continue }
      const tarResponse = await fetch(tarball, { signal, headers: { 'user-agent': 'gyt-video-assets' } })
      if (!tarResponse.ok) { errors.push(`${registry}: HTTP ${tarResponse.status}`); continue }
      const tar = gunzipSync(Buffer.from(await tarResponse.arrayBuffer()))
      const binary = extractTarEntry(tar, (entry) => path.posix.basename(entry) === binaryName)
      if (!binary) { errors.push(`${registry}: package has no ${binaryName}`); continue }
      await fs.mkdir(path.dirname(target), { recursive: true })
      const tmp = `${target}.part-${process.pid}-${Date.now()}-${randomUUID().slice(0, 8)}`
      try {
        await fs.writeFile(tmp, binary, { mode: 0o755 })
        await fs.chmod(tmp, 0o755).catch(() => {})
        await fs.rename(tmp, target)
      } catch (error) {
        await fs.rm(tmp, { force: true }).catch(() => {})
        throw error
      }
      return target
    } catch (error) {
      if (isTimeout(error) || isAbort(error)) errors.push(`${registry}: timeout`)
      else errors.push(`${registry}: ${describeFetchError(error)}`)
    }
  }
  throw new JobError('FFMPEG_UNAVAILABLE', `download failed (${errors.slice(0, 3).join('; ')})`)
}

export async function resolveFfmpeg(ctx, config, cwd, signal) {
  if (config.ffmpegPath) {
    const configured = path.isAbsolute(config.ffmpegPath) ? config.ffmpegPath : path.resolve(cwd, config.ffmpegPath)
    if (!(await fileExists(configured))) throw new JobError('FFMPEG_UNAVAILABLE', `configured ffmpegPath does not exist: ${configured}`)
    return configured
  }
  const managed = managedFfmpegPath()
  if (await fileExists(managed)) return managed
  for (const candidate of sharedFfmpegPaths()) {
    if (await fileExists(candidate)) return candidate
  }
  if (await probeExecutable('ffmpeg', ['-version'], signal)) return 'ffmpeg'
  if (!config.autoDownloadFfmpeg) throw new JobError('FFMPEG_UNAVAILABLE', 'no FFmpeg on PATH and autoDownloadFfmpeg is off')
  try { ctx?.logger?.info?.('[gyt-video-assets] Downloading FFmpeg for first use (about 30 MB)…') } catch { /* ignore */ }
  await downloadFfmpeg(managed, config, signal)
  try { ctx?.logger?.info?.(`[gyt-video-assets] FFmpeg saved to ${managed}`) } catch { /* ignore */ }
  return managed
}

// ---------------------------------------------------------------------------
// yt-dlp (page links only)
// ---------------------------------------------------------------------------

function ytDlpAssetName() {
  if (process.platform === 'win32') return 'yt-dlp.exe'
  if (process.platform === 'darwin') return 'yt-dlp_macos'
  if (process.platform === 'linux' && process.arch === 'arm64') return 'yt-dlp_linux_aarch64'
  if (process.platform === 'linux' && process.arch === 'arm') return 'yt-dlp_linux_armv7l'
  if (process.platform === 'linux' && process.arch === 'ia32') return 'yt-dlp_linux_x86'
  return 'yt-dlp_linux'
}

async function downloadYtDlp(target, config) {
  const asset = ytDlpAssetName()
  const url = `https://github.com/yt-dlp/yt-dlp/releases/latest/download/${asset}`
  try {
    const response = await fetch(url, {
      redirect: 'follow', signal: AbortSignal.timeout(config.downloadTimeoutMs),
      headers: { 'user-agent': 'gyt-video-assets' },
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const data = Buffer.from(await response.arrayBuffer())
    if (data.byteLength < 100_000) throw new Error('downloaded file is too small')
    await fs.mkdir(path.dirname(target), { recursive: true })
    const tmp = `${target}.part-${process.pid}-${Date.now()}-${randomUUID().slice(0, 8)}`
    try {
      await fs.writeFile(tmp, data, { mode: 0o755 })
      await fs.chmod(tmp, 0o755).catch(() => {})
      await fs.rename(tmp, target)
    } catch (error) {
      await fs.rm(tmp, { force: true }).catch(() => {})
      throw error
    }
    return target
  } catch (error) {
    throw new JobError('YTDLP_UNAVAILABLE', `download failed: ${isTimeout(error) ? 'timeout' : describeFetchError(error)}`)
  }
}

export async function resolveYtDlp(ctx, config, cwd, signal) {
  if (config.ytDlpPath) {
    const configured = path.isAbsolute(config.ytDlpPath) ? config.ytDlpPath : path.resolve(cwd, config.ytDlpPath)
    if (!(await fileExists(configured))) throw new JobError('YTDLP_UNAVAILABLE', `configured ytDlpPath does not exist: ${configured}`)
    return configured
  }
  const managed = managedYtDlpPath()
  if (await fileExists(managed)) return managed
  if (await probeExecutable('yt-dlp', ['--version'], signal)) return 'yt-dlp'
  if (!config.autoDownloadYtDlp) throw new JobError('YTDLP_UNAVAILABLE', 'no yt-dlp on PATH and autoDownloadYtDlp is off')
  try { ctx?.logger?.info?.('[gyt-video-assets] Downloading yt-dlp for a page link (about 30 MB)…') } catch { /* ignore */ }
  return downloadYtDlp(managed, config)
}

// ---------------------------------------------------------------------------
// Video materialization
// ---------------------------------------------------------------------------

function combineSignals(timeoutMs, signal) {
  const timeout = AbortSignal.timeout(timeoutMs)
  return signal ? AbortSignal.any([signal, timeout]) : timeout
}

async function waitCleanup(handles, cleanup) {
  for (const handle of handles) await handle?.close?.().catch(() => {})
  await cleanup?.().catch(() => {})
}

async function saveResponseToFile(response, file, config, signal) {
  const limit = config.maxVideoBytes
  const limitMb = Math.round(limit / (1024 * 1024))
  const declared = Number(response.headers.get('content-length') || 0)
  if (declared > limit) throw new JobError('VIDEO_TOO_LARGE', `declared ${declared} bytes`, { params: { limitMb } })
  let bytes = 0
  const handle = await fs.open(file, 'w')
  try {
    if (!response.body) throw new JobError('VIDEO_UNREADABLE', 'empty HTTP response body')
    for await (const chunk of response.body) {
      if (signal?.aborted) throw abortError()
      bytes += chunk.length
      if (bytes > limit) throw new JobError('VIDEO_TOO_LARGE', `downloaded more than ${limit} bytes`, { params: { limitMb } })
      await handle.write(chunk)
    }
  } finally {
    await handle.close().catch(() => {})
  }
  if (bytes === 0) throw new JobError('VIDEO_UNREADABLE', 'downloaded file is empty')
  return bytes
}

/** Download a direct file URL, or return a page marker so the caller can use yt-dlp. */
async function tryDirectFetch(url, dir, config, signal) {
  const combined = combineSignals(config.downloadTimeoutMs, signal)
  let response
  try {
    response = await fetch(url, {
      redirect: 'follow', signal: combined,
      headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36' },
    })
  } catch (error) {
    if (signal?.aborted) throw abortError()
    if (isTimeout(error)) throw new JobError('TIMEOUT', 'video download timed out')
    throw new JobError('VIDEO_FETCH_FAILED', describeFetchError(error))
  }
  const type = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase()
  if (!response.ok) {
    await response.body?.cancel?.().catch(() => {})
    return { kind: 'page', status: response.status, contentType: type }
  }
  const isVideoType = type === '' || type === 'application/octet-stream' || type === 'binary/octet-stream' || type.startsWith('video/') || type === 'application/mp4' || type === 'application/x-matroska'
  if (!isVideoType) {
    await response.body?.cancel?.().catch(() => {})
    return { kind: 'page', status: response.status, contentType: type }
  }
  let ext = path.extname(url.pathname).toLowerCase()
  if (!VIDEO_EXTENSIONS.has(ext)) ext = CONTENT_TYPE_EXT[type] || '.mp4'
  const file = path.join(dir, `video${ext}`)
  const bytes = await saveResponseToFile(response, file, config, signal)
  let leaf = 'video'
  try { leaf = decodeURIComponent(url.pathname.split('/').filter(Boolean).pop() || 'video') } catch { /* keep default */ }
  return { kind: 'file', videoPath: file, bytes, name: leaf }
}

async function extractWithYtDlp({ url, config, ctx, cwd, signal, ffmpegPath }) {
  const ytdlp = await resolveYtDlp(ctx, config, cwd, signal)
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'gyt-video-assets-ytdlp-'))
  const cleanup = () => fs.rm(dir, { recursive: true, force: true }).catch(() => {})
  const pattern = path.join(dir, 'video.%(ext)s')
  const args = [
    '--no-playlist', '--no-progress', '--no-warnings', '--no-color',
    '--no-write-thumbnail', '--no-write-subs', '--no-write-info-json',
    '--restrict-filenames', '--socket-timeout', '20', '--retries', '2',
    '-f', 'b[height<=720][ext=mp4]/b[height<=720]/bv*[height<=720]/b',
    '-o', pattern,
    ...(ffmpegPath ? ['--ffmpeg-location', path.dirname(ffmpegPath)] : []),
    url.toString(),
  ]
  let result
  try {
    result = await runProcess(ytdlp, args, { signal: combineSignals(config.downloadTimeoutMs, signal) })
  } catch (error) {
    await cleanup()
    if (signal?.aborted) throw abortError()
    if (isTimeout(error)) throw new JobError('TIMEOUT', 'yt-dlp timed out')
    throw new JobError('YTDLP_UNAVAILABLE', truncate(error?.message, 200))
  }
  if (result.code !== 0) {
    const detail = truncate(result.stderr || result.stdout || `yt-dlp exit code ${result.code}`, 400)
    await cleanup()
    throw new JobError('PAGE_EXTRACT_FAILED', detail)
  }
  const entries = await fs.readdir(dir).catch(() => [])
  const files = []
  for (const entry of entries) {
    if (/\.(part|ytdl|temp|json|jpg|png|webp|vtt|srt)$/i.test(entry)) continue
    const file = path.join(dir, entry)
    const stat = await fs.stat(file).catch(() => undefined)
    if (stat?.isFile() && stat.size > 0) files.push({ file, size: stat.size })
  }
  files.sort((a, b) => b.size - a.size)
  if (files.length === 0) {
    const detail = truncate(result.stderr || result.stdout || 'yt-dlp produced no video file', 300)
    await cleanup()
    throw new JobError('PAGE_EXTRACT_FAILED', detail)
  }
  const selected = files[0]
  const limitMb = Math.round(config.maxVideoBytes / (1024 * 1024))
  if (selected.size > config.maxVideoBytes) {
    await cleanup()
    throw new JobError('VIDEO_TOO_LARGE', `${selected.size} bytes`, { params: { limitMb } })
  }
  return { videoPath: selected.file, bytes: selected.size, name: path.basename(selected.file), cleanup }
}

/**
 * Turn a validated URL into a local file. Direct files use fetch; pages fall
 * back to yt-dlp. The returned cleanup removes the temporary download folder.
 */
export async function materializeVideo({ url, cwd, config, ctx, ensureFfmpeg, signal }) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'gyt-video-assets-'))
  const cleanup = () => fs.rm(dir, { recursive: true, force: true }).catch(() => {})
  try {
    let direct
    try {
      direct = await tryDirectFetch(url, dir, config, signal)
    } catch (error) {
      if (error instanceof JobError && (error.code === 'URL_NOT_ALLOWED' || error.code === 'URL_INVALID')) throw error
      // A page-like URL can fail a naked fetch and still work through yt-dlp.
      const ext = path.extname(url.pathname).toLowerCase()
      if (VIDEO_EXTENSIONS.has(ext) || signal?.aborted) throw error
      direct = { kind: 'page', status: 0, contentType: '' }
    }
    if (direct.kind === 'file') {
      return { videoPath: direct.videoPath, name: direct.name, bytes: direct.bytes, cleanup }
    }
    // A direct-looking link that failed with a hard HTTP error is reported as
    // a fetch error rather than guessing with a page extractor.
    const ext = path.extname(url.pathname).toLowerCase()
    const status = direct.status
    // A hard "not found" or "gone" answer is reported as an invalid link
    // directly; page extraction cannot turn that into a playable video.
    if (status === 404 || status === 410) throw new JobError('VIDEO_FETCH_FAILED', `HTTP ${status}`)
    if (VIDEO_EXTENSIONS.has(ext) && status >= 400) {
      throw new JobError('VIDEO_FETCH_FAILED', `HTTP ${status}`)
    }
    if (VIDEO_EXTENSIONS.has(ext) && status === 0) {
      throw new JobError('VIDEO_FETCH_FAILED', 'network error')
    }
    let ffmpegPath
    if (typeof ensureFfmpeg === 'function') {
      try { ffmpegPath = await ensureFfmpeg() } catch { /* yt-dlp can still fetch a single-file stream */ }
    }
    let extracted
    try {
      extracted = await extractWithYtDlp({ url, config, ctx, cwd, signal, ffmpegPath })
    } catch (error) {
      await cleanup()
      if (error instanceof JobError) {
        if (error.code === 'YTDLP_UNAVAILABLE') {
          throw new JobError('YTDLP_UNAVAILABLE', error.detail)
        }
        if (error.code === 'PAGE_EXTRACT_FAILED' && status >= 400) {
          // Both the bare fetch and page extraction failed: report the page
          // parse failure, but keep the HTTP status in the detail.
          throw new JobError('PAGE_EXTRACT_FAILED', `HTTP ${status}; ${error.detail}`)
        }
      }
      throw error
    }
    return {
      videoPath: extracted.videoPath, name: extracted.name, bytes: extracted.bytes,
      cleanup: async () => { await extracted.cleanup(); await cleanup() },
    }
  } catch (error) {
    await cleanup()
    throw error
  }
}

// ---------------------------------------------------------------------------
// Probe, sample and frame extraction
// ---------------------------------------------------------------------------

export async function probeVideo(ffmpeg, videoPath, signal) {
  let result
  try {
    result = await runProcess(ffmpeg, ['-hide_banner', '-i', videoPath], { signal })
  } catch (error) {
    if (signal?.aborted) throw abortError()
    throw new JobError('FFMPEG_UNAVAILABLE', truncate(error?.message, 200))
  }
  const stderr = result.stderr || ''
  const match = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(stderr)
  const durationSec = match ? Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]) : undefined
  const videoLine = stderr.split(/\r?\n/).find((line) => /Stream #\d+:\d+.*Video:/.test(line)) || ''
  const dim = /(\d{2,5})x(\d{2,5})/.exec(videoLine)
  return {
    hasVideo: Boolean(videoLine),
    durationSec: Number.isFinite(durationSec) && durationSec > 0 ? durationSec : undefined,
    width: dim ? Number(dim[1]) : undefined,
    height: dim ? Number(dim[2]) : undefined,
    stderr: truncate(stderr, 600),
  }
}

export function chooseTimestamps({ durationSec, count }) {
  if (!Number.isFinite(durationSec) || durationSec <= 0) throw new JobError('VIDEO_UNREADABLE', 'no readable duration')
  const n = Math.max(2, Math.min(12, Math.trunc(Number(count) || 8)))
  const endT = Math.max(0, durationSec * 0.98)
  const times = []
  for (let i = 0; i < n; i++) {
    const t = i === n - 1 ? endT : Math.min(Math.max(0, durationSec * i / (n - 1)), endT)
    times.push(Math.round(t * 100) / 100)
  }
  return [...new Set(times)]
}

export async function extractFrames({ ffmpeg, videoPath, times, outputDir, maxFrameEdge, jpegQuality, signal }) {
  await fs.mkdir(outputDir, { recursive: true })
  const existing = await fs.readdir(outputDir).catch(() => [])
  await Promise.all(existing
    .filter((entry) => /^frame-\d+_.*\.jpg$/i.test(entry))
    .map((entry) => fs.rm(path.join(outputDir, entry), { force: true }).catch(() => {})))
  const frames = []
  const notes = []
  let lastError = ''
  const filter = `scale='min(${maxFrameEdge},iw)':-2`
  for (let i = 0; i < times.length; i++) {
    if (signal?.aborted) throw abortError()
    const requested = times[i]
    const candidates = [requested]
    if (requested > 0.05) candidates.push(Math.max(0, Math.round((requested - 0.25) * 100) / 100))
    let extracted = null
    let failure = ''
    for (const t of candidates) {
      const outPath = path.join(outputDir, `frame-${String(i + 1).padStart(2, '0')}_${t.toFixed(2)}s.jpg`)
      const args = ['-hide_banner', '-loglevel', 'error', '-y', '-ss', t.toFixed(3), '-i', videoPath,
        '-frames:v', '1', '-vf', filter, '-q:v', String(jpegQuality), '-an', outPath]
      let result
      try {
        result = await runProcess(ffmpeg, args, { signal })
      } catch (error) {
        if (signal?.aborted) throw abortError()
        result = { code: 1, stderr: error?.message || '' }
      }
      if (result.code !== 0) { failure = (result.stderr || '').trim() || `ffmpeg exit code ${result.code}`; continue }
      try {
        const stat = await fs.stat(outPath)
        if (stat.size > 0) { extracted = { timeSec: t, path: outPath }; break }
        failure = 'FFmpeg produced an empty file'
      } catch { failure = 'FFmpeg produced no file' }
    }
    if (extracted) frames.push(extracted)
    else { lastError = failure; notes.push(`frame ${i + 1} @ ${requested.toFixed(2)}s failed: ${truncate(failure, 160)}`) }
  }
  if (frames.length === 0) throw new JobError('NO_FRAMES', truncate(lastError || 'FFmpeg produced no frames', 300))
  return { frames: frames.map((frame, index) => ({ index: index + 1, ...frame })), notes }
}

/** Join equal-height front/side/back views into one deterministic turnaround sheet. */
export async function composeTurnaroundSheet(ffmpeg, inputs, output, signal, height = 1024) {
  if (inputs.length < 2) throw new Error('need at least two images for a turnaround sheet')
  const labels = inputs.map((_, i) => `[${i}:v]scale=-2:${height}:flags=lanczos,format=rgb24,setsar=1[v${i}]`).join(';')
  const stack = `${inputs.map((_, i) => `[v${i}]`).join('')}hstack=inputs=${inputs.length}[out]`
  const args = [
    '-hide_banner', '-loglevel', 'error', '-y',
    ...inputs.flatMap((file) => ['-i', file]),
    '-filter_complex', `${labels};${stack}`,
    '-map', '[out]', '-frames:v', '1', '-q:v', '2', output,
  ]
  const result = await runProcess(ffmpeg, args, { signal })
  if (result.code !== 0) throw new Error(truncate(result.stderr || `ffmpeg exit code ${result.code}`, 300))
  const stat = await fs.stat(output).catch(() => undefined)
  if (!stat?.size) throw new Error('FFmpeg produced an empty turnaround sheet')
  return output
}
