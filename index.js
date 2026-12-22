/**
 * gyt-video-assets — video link -> editable prompt -> turnaround & asset sheet.
 * Host side: job runtime, HTTP routes, video/frames/analysis/generation pipeline.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { JobError, describeError, truncate } from './lib/errors.js'
import {
  validateVideoUrl, materializeVideo, resolveFfmpeg, probeVideo, chooseTimestamps, extractFrames,
} from './lib/media.js'
import { analyzeFrames, resolveAnalysisModel } from './lib/analysis.js'
import { generateImages } from './lib/generate.js'
import { buildZip } from './lib/zip.js'

export const name = 'gyt-video-assets'
export const inject = ['tools', 'llm', 'agents', 'attachments']

const API_ROUTE = '/plugins/gyt-video-assets/api'
const STAGE_IDS = ['download', 'extract', 'analyze', 'generate', 'package']
const STATUS_BY_STAGE = {
  download: 'downloading', extract: 'extracting', analyze: 'analyzing', generate: 'generating', package: 'packaging',
}
const IMAGE_KEYS = ['front', 'side', 'back', 'sheet', 'asset']
const MIME_BY_EXT = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
}
const JOB_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const DEFAULTS = {
  outputDir: '.video-assets',
  frameCount: 8,
  maxFrameEdge: 1024,
  jpegQuality: 3,
  ffmpegPath: '',
  autoDownloadFfmpeg: true,
  ytDlpPath: '',
  autoDownloadYtDlp: true,
  maxVideoBytes: 512 * 1024 * 1024,
  downloadTimeoutMs: 300000,
  analysisTimeoutMs: 240000,
  allowPrivateHosts: false,
  analysisProvider: '',
  analysisModel: '',
  analysisMaxTokens: 5000,
  viewAspectRatio: '3:4',
  assetAspectRatio: '16:9',
  maxPromptChars: 12000,
}

export function normalizeConfig(raw) {
  const c = raw && typeof raw === 'object' ? raw : {}
  const int = (value, fallback, min, max) => {
    const n = typeof value === 'number' && Number.isFinite(value) ? Math.trunc(value) : fallback
    return Math.min(max, Math.max(min, n))
  }
  const aspect = (value, fallback) => {
    const v = typeof value === 'string' ? value.trim() : ''
    return ['auto', '', '1:1', '3:2', '2:3', '4:3', '3:4', '4:5', '5:4', '16:9', '9:16', '21:9'].includes(v) ? v || 'auto' : fallback
  }
  return {
    outputDir: typeof c.outputDir === 'string' && c.outputDir.trim() ? c.outputDir.trim() : DEFAULTS.outputDir,
    frameCount: int(c.frameCount, DEFAULTS.frameCount, 2, 12),
    maxFrameEdge: int(c.maxFrameEdge, DEFAULTS.maxFrameEdge, 256, 4096),
    jpegQuality: int(c.jpegQuality, DEFAULTS.jpegQuality, 2, 31),
    ffmpegPath: typeof c.ffmpegPath === 'string' ? c.ffmpegPath.trim() : '',
    autoDownloadFfmpeg: c.autoDownloadFfmpeg !== false,
    ytDlpPath: typeof c.ytDlpPath === 'string' ? c.ytDlpPath.trim() : '',
    autoDownloadYtDlp: c.autoDownloadYtDlp !== false,
    maxVideoBytes: int(c.maxVideoBytes, DEFAULTS.maxVideoBytes, 1024 * 1024, 8 * 1024 * 1024 * 1024),
    downloadTimeoutMs: int(c.downloadTimeoutMs, DEFAULTS.downloadTimeoutMs, 10000, 3600000),
    analysisTimeoutMs: int(c.analysisTimeoutMs, DEFAULTS.analysisTimeoutMs, 30000, 1800000),
    allowPrivateHosts: c.allowPrivateHosts === true,
    analysisProvider: typeof c.analysisProvider === 'string' ? c.analysisProvider.trim() : '',
    analysisModel: typeof c.analysisModel === 'string' ? c.analysisModel.trim() : '',
    analysisMaxTokens: int(c.analysisMaxTokens, DEFAULTS.analysisMaxTokens, 512, 16000),
    viewAspectRatio: aspect(c.viewAspectRatio, DEFAULTS.viewAspectRatio),
    assetAspectRatio: aspect(c.assetAspectRatio, DEFAULTS.assetAspectRatio),
    maxPromptChars: int(c.maxPromptChars, DEFAULTS.maxPromptChars, 200, 50000),
  }
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function langOf(value) {
  // The UI ships Chinese and English. Other requested languages fall back to
  // English rather than to Chinese; an omitted language keeps the Chinese default.
  if (typeof value !== 'string' || !value.trim()) return 'zh'
  return value.trim().toLowerCase().startsWith('zh') ? 'zh' : 'en'
}
function isFinalStatus(status) {
  return status === 'done' || status === 'error' || status === 'cancelled'
}
function stageOfStatus(status) {
  for (const [stage, s] of Object.entries(STATUS_BY_STAGE)) if (s === status) return stage
  return undefined
}
function freshStages() {
  return STAGE_IDS.map((id) => ({ id, status: 'pending' }))
}
function setStage(job, stage) {
  const index = STAGE_IDS.indexOf(stage)
  if (index < 0) return
  job.stages = STAGE_IDS.map((id, i) => ({ id, status: i < index ? 'done' : i === index ? 'active' : 'pending' }))
  job.status = STATUS_BY_STAGE[stage]
  job.error = null
}
function completeJob(job) {
  job.stages = STAGE_IDS.map((id) => ({ id, status: 'done' }))
  job.status = 'done'
  job.error = null
}
function failJob(job, error) {
  const je = error instanceof JobError ? error : new JobError('INTERNAL_ERROR', truncate(error?.message || String(error), 500))
  job.status = 'error'
  const activeIndex = job.stages.findIndex((s) => s.status === 'active')
  const currentIndex = activeIndex >= 0 ? activeIndex : job.stages.findIndex((s) => s.status !== 'done')
  const index = currentIndex >= 0 ? currentIndex : job.stages.length - 1
  job.stages = job.stages.map((s, i) => ({ ...s, status: i < index ? 'done' : i === index ? 'error' : 'pending' }))
  job.error = {
    code: je.code,
    detail: je.detail || '',
    ...(je.params ? { params: je.params } : {}),
    stage: job.stages[index]?.id,
  }
}
function cancelJobState(job) {
  job.status = 'cancelled'
  job.error = { code: 'JOB_CANCELLED' }
  job.stages = job.stages.map((s) => (s.status === 'active' ? { ...s, status: 'pending' } : s))
}
function interruptJob(job) {
  const stage = stageOfStatus(job.status) || job.stages.find((s) => s.status === 'active')?.id || 'download'
  const error = new JobError('JOB_INTERRUPTED', 'the host stopped while this task was running')
  const index = STAGE_IDS.indexOf(stage)
  job.stages = STAGE_IDS.map((id, i) => ({ id, status: i < index ? 'done' : i === index ? 'error' : 'pending' }))
  job.status = 'error'
  job.error = { code: 'JOB_INTERRUPTED', detail: error.detail, stage }
}
function refreshWarnings(job) {
  const warnings = []
  if (job.video?.frameCount) {
    warnings.push({ code: 'SAMPLED_FRAMES', params: { count: job.video.frameCount, durationSec: Math.max(0, Number(job.video.durationSec || 0)) } })
  }
  if (job.analysis) warnings.push({ code: 'AUDIO_IGNORED' })
  if (job.analysis?.quality?.issues?.length) warnings.push({ code: 'QUALITY_ISSUES', params: { issues: job.analysis.quality.issues } })
  if (job.generation?.provider) warnings.push({ code: 'PROVIDER_USED', params: { provider: job.generation.provider, model: job.generation.model || '' } })
  for (const warning of job.generationWarnings || []) warnings.push(warning)
  job.warnings = warnings
}
function pickAttachment(ref) {
  return {
    attachmentId: String(ref.attachmentId),
    mediaType: ref.mediaType,
    bytes: ref.bytes,
    width: ref.width,
    height: ref.height,
    ...(typeof ref.name === 'string' ? { name: ref.name } : {}),
    ...(ref.originalDimensions ? { originalDimensions: { width: ref.originalDimensions.width, height: ref.originalDimensions.height } } : {}),
  }
}
function serializeJob(job) {
  const copy = { ...job }
  delete copy._controller
  delete copy._promise
  return copy
}
async function persistJob(runtime, job) {
  job.updatedAt = Date.now()
  const file = path.join(job.dir, 'job.json')
  try {
    const json = JSON.stringify(serializeJob(job), null, 2)
    const tmp = `${file}.tmp-${process.pid}-${Date.now()}`
    await fs.writeFile(tmp, json, 'utf8')
    try { await fs.rename(tmp, file) } catch { await fs.writeFile(file, json, 'utf8'); await fs.rm(tmp, { force: true }).catch(() => {}) }
  } catch (error) {
    try { runtime.ctx?.logger?.warn?.(`[gyt-video-assets] failed to persist ${job.id}: ${error?.message || error}`) } catch { /* ignore */ }
  }
}

function imageUrl(job, image) {
  const rel = image.file.split('/').map(encodeURIComponent).join('/')
  const base = `${API_ROUTE}/file/${encodeURIComponent(job.id)}/${rel}?sessionId=${encodeURIComponent(job.sessionId)}`
  return { url: base, downloadUrl: `${base}&download=1` }
}

/** Public, client-safe view of a job (no host paths). */
export function toPublicJob(job, lang) {
  const L = langOf(lang || job.lang)
  const images = {}
  for (const key of IMAGE_KEYS) {
    const image = job.images?.[key]
    if (!image) continue
    images[key] = {
      ...imageUrl(job, image),
      width: image.width, height: image.height, bytes: image.bytes, mediaType: image.mediaType,
    }
  }
  return {
    id: job.id,
    url: job.url,
    lang: job.lang,
    status: job.status,
    stages: job.stages,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    ...(job.error ? { error: { ...describeError(job.error.code, L, job.error.detail, job.error.params), ...(job.error.stage ? { stage: job.error.stage } : {}) } } : {}),
    warnings: job.warnings || [],
    video: job.video || null,
    analysis: job.analysis || null,
    prompt: job.prompt || '',
    images,
    analysisModel: job.analysisModel || null,
    generation: job.generation || null,
  }
}

// ---------------------------------------------------------------------------
// Session & job runtime
// ---------------------------------------------------------------------------

function resolveSessionContext(ctx, sessionId) {
  if (typeof sessionId !== 'string' || !sessionId) throw new JobError('SESSION_NOT_FOUND', 'missing sessionId')
  const agent = ctx.agents?.get?.(sessionId)
  if (!agent) throw new JobError('SESSION_NOT_FOUND', 'no live agent for this session')
  const cwd = agent.session?.header?.cwd
  if (typeof cwd !== 'string' || !cwd) throw new JobError('SESSION_NOT_FOUND', 'the session has no workspace path')
  return { agent, cwd }
}

function resetForFreshJob(job) {
  job.status = 'downloading'
  job.stages = freshStages()
  job.error = null
  job.warnings = []
  job.video = null
  job.analysis = null
  job.prompt = ''
  job.images = {}
  job.generation = null
  job.generationWarnings = []
  job.analysisModel = null
  job.version = 0
}

async function executeJob(runtime, job, { ctx, agent, config, signal, mode, promptOverride }) {
  let materialized
  let ffmpegPromise
  const getFfmpeg = () => {
    if (!ffmpegPromise) ffmpegPromise = resolveFfmpeg(ctx, config, job.cwd, signal)
    return ffmpegPromise
  }
  try {
    const keepAnalysis = mode !== 'fresh' && Boolean(job.analysis && job.prompt)
    let promptToUse
    if (!keepAnalysis) {
      resetForFreshJob(job)
      promptToUse = undefined
      setStage(job, 'download')
      await persistJob(runtime, job)
      const url = validateVideoUrl(job.url, config)
      materialized = await materializeVideo({
        url, cwd: job.cwd, config, ctx, ensureFfmpeg: getFfmpeg, signal,
      })
      if (signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' })
      job.video = {
        name: materialized.name, bytes: materialized.bytes, source: job.url,
      }
      await persistJob(runtime, job)
      setStage(job, 'extract')
      await persistJob(runtime, job)
      const ffmpeg = await getFfmpeg()
      const probe = await probeVideo(ffmpeg, materialized.videoPath, signal)
      if (!probe.hasVideo || !probe.durationSec) {
        throw new JobError('VIDEO_UNREADABLE', 'no usable video stream or duration was found')
      }
      const times = chooseTimestamps({ durationSec: probe.durationSec, count: config.frameCount })
      const extracted = await extractFrames({
        ffmpeg, videoPath: materialized.videoPath, times, outputDir: path.join(job.dir, 'frames'),
        maxFrameEdge: config.maxFrameEdge, jpegQuality: config.jpegQuality, signal,
      })
      const frames = []
      for (const frame of extracted.frames) {
        if (signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' })
        const data = await fs.readFile(frame.path)
        const ref = await ctx.attachments.saveImage({ data, mediaType: 'image/jpeg', name: path.basename(frame.path) })
        frames.push({ index: frame.index, timeSec: frame.timeSec, attachment: pickAttachment(ref) })
      }
      job.video = {
        ...job.video,
        durationSec: probe.durationSec,
        width: probe.width,
        height: probe.height,
        frameCount: frames.length,
        frameTimes: frames.map((frame) => frame.timeSec),
      }
      await persistJob(runtime, job)
      setStage(job, 'analyze')
      await persistJob(runtime, job)
      const analysisAbort = new AbortController()
      let analysisTimedOut = false
      const onJobAbort = () => analysisAbort.abort()
      signal.addEventListener('abort', onJobAbort, { once: true })
      const analysisTimer = setTimeout(() => {
        analysisTimedOut = true
        analysisAbort.abort()
      }, config.analysisTimeoutMs)
      let analysis
      try {
        analysis = await analyzeFrames({
          ctx, agent, config, frames, video: job.video, lang: job.lang, signal: analysisAbort.signal,
        })
      } catch (error) {
        if (signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' })
        if (analysisTimedOut) throw new JobError('TIMEOUT', 'video analysis timed out')
        throw error
      } finally {
        clearTimeout(analysisTimer)
        signal.removeEventListener('abort', onJobAbort)
      }
      job.analysis = analysis
      job.prompt = analysis.masterPrompt
      job.analysisModel = resolveAnalysisModel(agent, config)
      job.generation = null
      job.generationWarnings = []
      refreshWarnings(job)
      await persistJob(runtime, job)
      promptToUse = job.prompt
      // The temporary source video is no longer needed once frames exist.
      await materialized.cleanup().catch(() => {})
      materialized = undefined
      setStage(job, 'generate')
      await persistJob(runtime, job)
    } else {
      if (promptOverride !== undefined) promptToUse = String(promptOverride).trim()
      else promptToUse = job.prompt
      setStage(job, 'generate')
      await persistJob(runtime, job)
    }
    if (!promptToUse) throw new JobError('PROMPT_REQUIRED', 'no prompt is available for image generation')
    const ffmpeg = await getFfmpeg()
    const version = (Number(job.version) || 0) + 1
    const versionDir = path.join(job.dir, 'versions', `v${version}`)
    const generated = await generateImages({
      ctx, config, cwd: job.cwd, versionDir, version, prompt: promptToUse, ffmpeg, signal,
    })
    if (signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' })
    job.version = version
    job.prompt = promptToUse
    job.images = generated.images
    job.generation = generated.generation
    job.generationWarnings = generated.warnings || []
    refreshWarnings(job)
    setStage(job, 'package')
    await persistJob(runtime, job)
    try {
      await writeResultFiles(job)
    } catch (error) {
      try { runtime.ctx?.logger?.warn?.(`[gyt-video-assets] could not write result files for ${job.id}: ${error?.message || error}`) } catch { /* ignore */ }
    }
    completeJob(job)
    await persistJob(runtime, job)
  } catch (error) {
    if (signal?.aborted || error?.name === 'AbortError') {
      cancelJobState(job)
      await persistJob(runtime, job)
      return
    }
    failJob(job, error)
    await persistJob(runtime, job)
  } finally {
    if (materialized?.cleanup) await materialized.cleanup().catch(() => {})
  }
}

function kickJob(runtime, job, { ctx, agent, config, mode, promptOverride }) {
  if (runtime.active.has(job.id)) return false
  const controller = new AbortController()
  const record = { controller, agent, sessionId: job.sessionId, mode }
  runtime.active.set(job.id, record)
  runtime.bySession.set(job.sessionId, job.id)
  job._controller = controller
  const promise = (async () => {
    try {
      await executeJob(runtime, job, { ctx, agent, config, signal: controller.signal, mode, promptOverride })
    } catch (error) {
      if (controller.signal.aborted) cancelJobState(job)
      else failJob(job, error)
      await persistJob(runtime, job)
    } finally {
      if (runtime.active.get(job.id) === record) runtime.active.delete(job.id)
      if (runtime.bySession.get(job.sessionId) === job.id) runtime.bySession.delete(job.sessionId)
      delete job._controller
      job._promise = undefined
    }
  })()
  job._promise = promise
  return true
}

async function writeResultFiles(job) {
  const dir = job.dir
  await fs.writeFile(path.join(dir, 'prompt.txt'), `${job.prompt || ''}\n`, 'utf8')
  await fs.writeFile(path.join(dir, 'analysis.json'), JSON.stringify(job.analysis || {}, null, 2), 'utf8')
  await fs.writeFile(path.join(dir, 'breakdown.md'), buildBreakdown(job, job.lang), 'utf8')
}

/**
 * A job can publish its final status a tick before the runner's finally
 * removes the active record. Callers that start another run should wait for
 * that cleanup instead of reporting a spurious "still running".
 */
async function ensureJobSettled(runtime, job) {
  if (!isFinalStatus(job.status)) throw new JobError('JOB_ACTIVE', 'the job is still running', { httpStatus: 409 })
  if (!runtime.active.has(job.id)) return
  const pending = job._promise
  if (pending) await pending.catch(() => {})
  if (runtime.active.has(job.id)) throw new JobError('JOB_ACTIVE', 'the job is still finishing', { httpStatus: 409 })
}

async function loadJob(runtime, ctx, jobId, sessionId) {
  if (typeof jobId !== 'string' || !JOB_ID_RE.test(jobId)) throw new JobError('JOB_NOT_FOUND', 'invalid job id')
  const existing = runtime.jobs.get(jobId)
  if (existing) {
    if (existing.sessionId !== sessionId) throw new JobError('JOB_NOT_FOUND', 'job belongs to another session')
    return existing
  }
  if (typeof sessionId !== 'string' || !sessionId) throw new JobError('SESSION_NOT_FOUND', 'missing sessionId')
  const { cwd } = resolveSessionContext(ctx, sessionId)
  const config = runtime.config
  const dir = path.join(cwd, config.outputDir, jobId)
  let data
  try { data = JSON.parse(await fs.readFile(path.join(dir, 'job.json'), 'utf8')) } catch { throw new JobError('JOB_NOT_FOUND', 'job.json is missing') }
  if (!data || data.id !== jobId || data.sessionId !== sessionId) throw new JobError('JOB_NOT_FOUND', 'job identity does not match')
  const loaded = { ...data, dir, cwd }
  if (!isFinalStatus(loaded.status)) {
    if (runtime.active.has(jobId)) return loaded
    interruptJob(loaded)
    await persistJob(runtime, loaded)
  }
  runtime.jobs.set(jobId, loaded)
  return loaded
}

async function createJob(runtime, { ctx, sessionId, url, lang }) {
  const config = runtime.config
  validateVideoUrl(url, config)
  const { agent, cwd } = resolveSessionContext(ctx, sessionId)
  const activeId = runtime.bySession.get(sessionId)
  if (activeId) {
    const existing = runtime.jobs.get(activeId)
    if (existing && !isFinalStatus(existing.status) && runtime.active.has(activeId)) {
      if (existing.url === url) return existing
      throw new JobError('JOB_ACTIVE', 'another job is running in this session', { httpStatus: 409, extra: { jobId: activeId } })
    }
    runtime.bySession.delete(sessionId)
  }
  const id = randomUUID()
  const dir = path.join(cwd, config.outputDir, id)
  await fs.mkdir(dir, { recursive: true })
  const now = Date.now()
  const job = {
    id, sessionId, url, lang: langOf(lang), cwd, dir,
    status: 'downloading', stages: freshStages(), createdAt: now, updatedAt: now,
    warnings: [], video: null, analysis: null, prompt: '', images: {}, version: 0,
    generation: null, generationWarnings: [], analysisModel: null, error: null,
  }
  runtime.jobs.set(id, job)
  kickJob(runtime, job, { ctx, agent, config, mode: 'fresh' })
  return job
}

// ---------------------------------------------------------------------------
// HTTP helpers
// ---------------------------------------------------------------------------

function sameOrigin(req) {
  const origin = req.headers?.origin
  const host = req.headers?.host
  return origin === undefined || host === undefined || origin === `http://${host}` || origin === `https://${host}`
}

async function readJsonBody(req, maxBytes = 128 * 1024) {
  const type = String(req.headers?.['content-type'] || '').toLowerCase()
  if (!type.startsWith('application/json')) throw new JobError('BAD_REQUEST', 'content-type must be application/json')
  const chunks = []
  let bytes = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    bytes += buffer.byteLength
    if (bytes > maxBytes) throw new JobError('BAD_REQUEST', 'request body is too large')
    chunks.push(buffer)
  }
  if (bytes === 0) return {}
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object')
    return parsed
  } catch {
    throw new JobError('BAD_REQUEST', 'request body is not valid JSON')
  }
}

function sendJson(res, status, value) {
  if (res.writableEnded || res.destroyed || res.headersSent) return
  const body = Buffer.from(JSON.stringify(value))
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': String(body.byteLength),
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  })
  res.end(body)
}

function httpStatusFor(error) {
  if (!(error instanceof JobError)) return 500
  if (error.httpStatus) return error.httpStatus
  switch (error.code) {
    case 'URL_INVALID': case 'BAD_REQUEST': case 'PROMPT_REQUIRED': case 'ANALYSIS_REQUIRED': return 400
    case 'URL_NOT_ALLOWED': return 403
    case 'SESSION_NOT_FOUND': case 'JOB_NOT_FOUND': return 404
    case 'JOB_ACTIVE': return 409
    case 'TIMEOUT': return 504
    case 'INTERNAL_ERROR': return 500
    default: return 400
  }
}

function sendError(res, error, lang) {
  const status = httpStatusFor(error)
  const L = langOf(lang)
  const je = error instanceof JobError ? error : new JobError('INTERNAL_ERROR', truncate(error?.message || String(error), 500))
  sendJson(res, status, {
    error: describeError(je.code, L, je.detail, je.params),
    ...(je.extra && typeof je.extra === 'object' ? je.extra : {}),
  })
}

function withWebAdmission(route, admission) {
  return {
    ...route,
    auth: 'required',
    handler: (req, res, peer) => {
      let rejection
      if (peer !== undefined) {
        if (peer.signal?.aborted) rejection = 401
      } else {
        try { rejection = admission()?.(req) } catch { rejection = 503 }
      }
      if (rejection === undefined) return route.handler(req, res, peer)
      sendJson(res, rejection, {
        error: {
          code: rejection === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN',
          message: rejection === 401 ? 'Authentication required.' : 'The request was refused.',
          hint: rejection === 401 ? 'Refresh the page or sign in again.' : 'Check that you are using the Harness web page on its own origin.',
        },
      })
    },
  }
}

function decodeSegments(segments) {
  return segments.map((segment) => {
    let value
    try { value = decodeURIComponent(segment) } catch { throw new JobError('BAD_REQUEST', 'malformed URL path') }
    if (value === '.' || value === '..' || value.includes('/') || value.includes('\\') || value.includes('\0')) {
      throw new JobError('BAD_REQUEST', 'unsafe URL path')
    }
    return value
  })
}

function extOf(file) {
  return path.extname(file).toLowerCase()
}

function buildBreakdown(job, lang) {
  const L = langOf(lang)
  const a = job.analysis || {}
  const t = L === 'en'
    ? {
        title: 'Video asset breakdown', source: 'Source', prompt: 'Master prompt', summary: 'Summary', subject: 'Subject',
        scene: 'Scene', style: 'Style', materials: 'Materials', colors: 'Colors', actions: 'Actions', details: 'Details',
        accessories: 'Accessories', parts: 'Subject parts', notes: 'Notes', limits: 'Scope',
        limitText: 'Frames were sampled at points in time; audio and lip sync were not analyzed.',
      }
    : {
        title: '视频资产拆分说明', source: '来源', prompt: '主提示词', summary: '概述', subject: '主体',
        scene: '场景', style: '风格', materials: '材质', colors: '配色', actions: '关键动作', details: '细节',
        accessories: '配件', parts: '主体部件', notes: '说明', limits: '范围说明',
        limitText: '抽帧为时间点采样，未分析音频与口型对位。',
      }
  const list = (value, sep = ', ') => (Array.isArray(value) && value.length > 0 ? value.join(sep) : '—')
  const lines = [
    `# ${t.title}`, '', `- ${t.source}: ${job.url}`, '',
    `## ${t.prompt}`, '', '```text', job.prompt || '', '```', '',
    `## ${t.summary}`, '', a.summary || '—', '',
    `- ${t.subject}: ${a.subject?.name || '—'}${a.subject?.description ? ` — ${a.subject.description}` : ''}`,
    `- ${t.scene}: ${a.scene || '—'}`,
    `- ${t.style}: ${a.style || '—'}`,
    `- ${t.materials}: ${list((a.materials || []).map((m) => m.finish ? `${m.name} (${m.finish})` : m.name))}`,
    `- ${t.colors}: ${list((a.colors || []).map((c) => `${c.name} ${c.hex}`))}`,
    `- ${t.actions}: ${list(a.actions)}`,
    `- ${t.details}: ${list(a.details)}`,
    `- ${t.accessories}: ${list((a.accessories || []).map((x) => x.name || x))}`,
    `- ${t.parts}: ${list(a.assets?.subjectParts)}`,
    '', `## ${t.notes}`, '', ...(a.notes?.length ? a.notes.map((note) => `- ${note}`) : ['—']),
    '', `## ${t.limits}`, '', t.limitText, '',
  ]
  return lines.join('\n')
}

// ---------------------------------------------------------------------------
// Route handler
// ---------------------------------------------------------------------------

async function handleRequest(runtime, req, res) {
  const method = (req.method || 'GET').toUpperCase()
  let lang = 'zh'
  try {
    const originalUrl = req.url || '/'
    const suffix = originalUrl.startsWith(API_ROUTE) ? originalUrl.slice(API_ROUTE.length) || '/' : originalUrl
    const url = new URL(suffix, 'http://localhost')
    const segments = decodeSegments(url.pathname.split('/').filter(Boolean))
    lang = langOf(url.searchParams.get('lang') || 'zh')
    if (method !== 'GET' && method !== 'HEAD' && !sameOrigin(req)) {
      throw new JobError('BAD_REQUEST', 'cross-origin request rejected', { httpStatus: 403 })
    }
    if (segments[0] === 'jobs') {
      if (segments.length === 1 && method === 'POST') {
        const body = await readJsonBody(req)
        lang = langOf(body.lang)
        const job = await createJob(runtime, { ctx: runtime.ctx, sessionId: body.sessionId, url: body.url, lang })
        sendJson(res, 202, { job: toPublicJob(job, lang) })
        return
      }
      if (segments.length === 2 && (method === 'GET' || method === 'HEAD')) {
        const job = await loadJob(runtime, runtime.ctx, segments[1], url.searchParams.get('sessionId'))
        sendJson(res, 200, { job: toPublicJob(job, lang) })
        return
      }
      if (segments.length === 2 && method === 'DELETE') {
        throw new JobError('BAD_REQUEST', 'deleting jobs is not supported')
      }
      const jobId = segments[1]
      const action = segments[2]
      if (action === 'regenerate' && segments.length === 3 && method === 'POST') {
        const body = await readJsonBody(req)
        lang = langOf(body.lang)
        const job = await loadJob(runtime, runtime.ctx, jobId, body.sessionId)
        await ensureJobSettled(runtime, job)
        if (!job.analysis || !job.prompt) throw new JobError('ANALYSIS_REQUIRED', 'no analysis is available')
        const prompt = String(body.prompt ?? '').trim()
        if (!prompt) throw new JobError('PROMPT_REQUIRED', 'prompt is empty')
        if (prompt.length > runtime.config.maxPromptChars) throw new JobError('BAD_REQUEST', `prompt exceeds ${runtime.config.maxPromptChars} characters`)
        const { agent } = resolveSessionContext(runtime.ctx, job.sessionId)
        kickJob(runtime, job, { ctx: runtime.ctx, agent, config: runtime.config, mode: 'regenerate', promptOverride: prompt })
        sendJson(res, 202, { job: toPublicJob(job, lang) })
        return
      }
      if (action === 'retry' && segments.length === 3 && method === 'POST') {
        const body = await readJsonBody(req)
        lang = langOf(body.lang)
        const job = await loadJob(runtime, runtime.ctx, jobId, body.sessionId)
        await ensureJobSettled(runtime, job)
        const { agent } = resolveSessionContext(runtime.ctx, job.sessionId)
        kickJob(runtime, job, { ctx: runtime.ctx, agent, config: runtime.config, mode: 'retry' })
        sendJson(res, 202, { job: toPublicJob(job, lang) })
        return
      }
      if (action === 'cancel' && segments.length === 3 && method === 'POST') {
        const body = await readJsonBody(req)
        lang = langOf(body.lang)
        const job = await loadJob(runtime, runtime.ctx, jobId, body.sessionId)
        const record = runtime.active.get(job.id)
        if (record && !isFinalStatus(job.status)) record.controller.abort()
        sendJson(res, 202, { job: toPublicJob(job, lang) })
        return
      }
      if (action === 'download.zip' && segments.length === 3 && (method === 'GET' || method === 'HEAD')) {
        const job = await loadJob(runtime, runtime.ctx, jobId, url.searchParams.get('sessionId'))
        lang = langOf(url.searchParams.get('lang') || job.lang)
        const entries = []
        for (const key of IMAGE_KEYS) {
          const image = job.images?.[key]
          if (!image) continue
          try {
            const data = await fs.readFile(path.join(job.dir, ...image.file.split('/')))
            const ext = extOf(image.file)
            const name = key === 'front' ? `front${ext}` : key === 'side' ? `side${ext}` : key === 'back' ? `back${ext}`
              : key === 'sheet' ? `turnaround-sheet${ext}` : `asset-breakdown${ext}`
            entries.push({ name, data })
          } catch { /* a missing optional file is skipped */ }
        }
        entries.push({ name: 'prompt.txt', data: `${job.prompt || ''}\n` })
        entries.push({ name: 'analysis.json', data: JSON.stringify(job.analysis || {}, null, 2) })
        entries.push({ name: 'breakdown.md', data: buildBreakdown(job, lang) })
        const zip = buildZip(entries)
        if (res.writableEnded || res.destroyed) return
        res.writeHead(200, {
          'content-type': 'application/zip',
          'content-length': String(zip.byteLength),
          'content-disposition': `attachment; filename="video-assets-${job.id}.zip"`,
          'cache-control': 'no-store',
          'x-content-type-options': 'nosniff',
        })
        res.end(method === 'HEAD' ? undefined : zip)
        return
      }
      throw new JobError('BAD_REQUEST', `unsupported route: ${method} ${url.pathname}`)
    }
    if (segments[0] === 'file' && segments.length >= 3 && (method === 'GET' || method === 'HEAD')) {
      const jobId = segments[1]
      const relParts = segments.slice(2)
      const job = await loadJob(runtime, runtime.ctx, jobId, url.searchParams.get('sessionId'))
      const ext = extOf(relParts[relParts.length - 1])
      const mime = MIME_BY_EXT[ext]
      if (!mime) throw new JobError('JOB_NOT_FOUND', 'not a downloadable result file')
      const base = path.resolve(job.dir)
      const target = path.resolve(base, ...relParts)
      if (target !== base && !target.startsWith(base + path.sep)) throw new JobError('BAD_REQUEST', 'file path escapes the job folder')
      let data
      try { data = await fs.readFile(target) } catch { throw new JobError('JOB_NOT_FOUND', 'file is missing') }
      const download = url.searchParams.get('download') === '1'
      const name = relParts[relParts.length - 1].replace(/[^A-Za-z0-9._-]/g, '_')
      if (res.writableEnded || res.destroyed) return
      res.writeHead(200, {
        'content-type': mime,
        'content-length': String(data.byteLength),
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
        ...(download ? { 'content-disposition': `attachment; filename="${name}"` } : {}),
      })
      res.end(method === 'HEAD' ? undefined : data)
      return
    }
    throw new JobError('JOB_NOT_FOUND', 'unknown route')
  } catch (error) {
    sendError(res, error, lang)
  }
}

// ---------------------------------------------------------------------------
// Plugin entry
// ---------------------------------------------------------------------------

export function apply(ctx, rawConfig) {
  const config = normalizeConfig(rawConfig)
  const runtime = { ctx, config, jobs: new Map(), active: new Map(), bySession: new Map() }
  let admissionCheck
  ctx.inject(['connection'], (connectionCtx) => {
    const connection = connectionCtx.connection ?? connectionCtx.get?.('connection')
    if (!connection || typeof connection.requestRejection !== 'function') return undefined
    const check = (request) => connection.requestRejection(request)
    admissionCheck = check
    return () => { if (admissionCheck === check) admissionCheck = undefined }
  })
  ctx.inject(['webServer'], (webCtx) => {
    const webServer = webCtx.webServer ?? webCtx.get?.('webServer')
    if (!webServer) return
    const register = (route) => webCtx.effect(
      () => webServer.register(withWebAdmission(route, () => admissionCheck)),
      'gyt-video-assets: routes',
    )
    register({
      kind: 'prefix',
      path: API_ROUTE,
      handler: (req, res) => handleRequest(runtime, req, res),
    })
  })
  ctx.effect(() => () => {
    for (const record of runtime.active.values()) {
      try { record.controller.abort() } catch { /* ignore */ }
    }
    runtime.active.clear()
    runtime.bySession.clear()
  }, 'gyt-video-assets: abort active jobs')
}

export const __testing = {
  executeJob, createJob, kickJob, loadJob, handleRequest, toPublicJob, withWebAdmission, buildBreakdown,
}
