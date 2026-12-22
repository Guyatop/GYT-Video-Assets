/**
 * Vision analysis: frames -> normalized design read + an editable master prompt.
 */
import { JobError, abortError, isAbort, truncate } from './errors.js'

const ANALYSIS_SYSTEM = `You are a senior visual development artist and prompt engineer. You will receive chronological frames from a short video, plus the video's duration and resolution. There is no audio. Infer only what is visible; never invent design details you cannot see. If the frames do not let you identify a main subject and its design, mark the video unusable instead of guessing.

Return ONLY a single valid JSON object, with no Markdown, no code fences, and no commentary. It must contain EXACTLY these keys:
{
  "quality": { "usable": true, "confidence": 0.0, "issues": ["..."] },
  "title": "short name for the subject",
  "summary": "one or two sentences describing the subject and video",
  "subject": { "name": "...", "type": "character|creature|product|vehicle|architecture|plant|food|scene|other", "description": "...", "keyFeatures": ["..."] },
  "scene": "where it is and what surrounds it",
  "style": "art/visual style, rendering approach and era if visible",
  "medium": "e.g. 3D render, cel-shaded game art, gouache illustration, live-action product photography",
  "materials": [{ "name": "...", "finish": "surface/finish quality" }],
  "colors": [{ "name": "...", "hex": "#RRGGBB", "role": "primary|secondary|accent|neutral" }],
  "actions": ["key visible action or pose"],
  "details": ["signature design detail worth preserving"],
  "accessories": [{ "name": "...", "description": "..." }],
  "lighting": "...",
  "camera": "...",
  "composition": "...",
  "negative": ["things to avoid so the design stays faithful"],
  "assets": { "subjectParts": ["..."], "accessories": ["..."], "materials": ["..."], "colors": ["..."] },
  "masterPrompt": "...",
  "notes": ["ambiguities, overlays, watermarks, multiple scenes, etc."]
}

Rules:
- Write every human-readable value in the language requested by the user message. Keep masterPrompt in English.
- The main subject is the single most important, clearly visible character, creature, object, product, vehicle, architecture element, plant or food. If the video only shows an environment, choose the dominant scene-defining structure or environment feature as the subject.
- Set quality.usable to false only when no main subject can be identified because the frames are too dark, blurred, occluded, corrupted, or show unrelated scenes. A busy, stylized or fast-moving video is still usable when the subject is recognizable. Put the concrete reasons in quality.issues and make the other fields best-effort.
- colors: 3 to 6 colors that actually appear, each with a valid six-digit hex value; role is primary, secondary, accent or neutral.
- materials, accessories, actions and details must be concrete and visible. Empty arrays are allowed.
- masterPrompt is a complete, self-contained English text-to-image prompt (about 70-140 words) that recreates the main subject as a clean isolated design reference: subject identity, silhouette, proportions, costume or parts, materials, exact colors, signature details, art style/medium, lighting and a plain light neutral background. Convert temporal actions into a neutral pose or signature stance. Do not describe camera movement. End with "no text, no watermark" unless lettering is an essential part of the subject's design.
- assets lists are concise, deduplicated names grouped for an asset-breakdown sheet.
- notes should call out multi-scene edits, heavy overlays/watermarks, motion blur or other ambiguity that affects fidelity. Do not put generic disclaimers there.`

const MAX_FIELD = 4000

function str(value, fallback = '') {
  if (typeof value === 'string') return value.trim().slice(0, MAX_FIELD)
  if (value === null || value === undefined) return fallback
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return fallback
}

function strList(value, max = 30) {
  if (typeof value === 'string') return value.trim() ? [value.trim().slice(0, 300)] : []
  if (!Array.isArray(value)) return []
  const out = []
  for (const item of value) {
    const text = str(item).slice(0, 300)
    if (text && !out.includes(text)) out.push(text)
    if (out.length >= max) break
  }
  return out
}

function normalizeHex(value) {
  const raw = str(value).trim()
  const match = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(raw)
  if (!match) return undefined
  let hex = match[1]
  if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('')
  return `#${hex.toUpperCase()}`
}

function normalizeNamed(value, extraField, extraValue) {
  if (typeof value === 'string') {
    const name = value.trim().slice(0, 200)
    if (!name) return undefined
    return extraField ? { name, [extraField]: typeof extraValue === 'string' ? extraValue.trim().slice(0, 300) : '' } : name
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const name = str(value.name)
  if (!name) return undefined
  return extraField ? { name: name.slice(0, 200), [extraField]: str(value[extraField]).slice(0, 300) } : name
}

function normalizeAnalysis(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('analysis root is not an object')
  const qualityRaw = raw.quality && typeof raw.quality === 'object' ? raw.quality : {}
  const issues = strList(qualityRaw.issues, 10).map((item) => item.slice(0, 300))
  const usable = qualityRaw.usable !== false && qualityRaw.level !== 'unusable' && qualityRaw.clear !== false
  const rawSubject = raw.subject && typeof raw.subject === 'object' && !Array.isArray(raw.subject)
    ? raw.subject : { name: str(raw.subject) }
  const subject = {
    name: str(rawSubject.name, str(raw.title)).slice(0, 200),
    type: str(rawSubject.type, 'other').slice(0, 40) || 'other',
    description: str(rawSubject.description).slice(0, 2000),
    keyFeatures: strList(rawSubject.keyFeatures, 20),
  }
  const colors = []
  if (Array.isArray(raw.colors)) {
    for (const entry of raw.colors.slice(0, 10)) {
      const item = typeof entry === 'string' ? { name: entry } : entry
      if (!item || typeof item !== 'object') continue
      const hex = normalizeHex(item.hex)
      if (!hex) continue
      const role = ['primary', 'secondary', 'accent', 'neutral'].includes(item.role) ? item.role : 'accent'
      colors.push({ name: str(item.name, hex).slice(0, 100), hex, role })
      if (colors.length >= 8) break
    }
  }
  const materials = []
  if (Array.isArray(raw.materials)) {
    for (const entry of raw.materials.slice(0, 16)) {
      const item = normalizeNamed(entry, 'finish')
      if (item && !materials.some((m) => m.name === item.name)) materials.push(item)
    }
  }
  const accessories = []
  if (Array.isArray(raw.accessories)) {
    for (const entry of raw.accessories.slice(0, 20)) {
      const item = normalizeNamed(entry, 'description')
      if (item && !accessories.some((a) => a.name === item.name)) accessories.push(item)
    }
  }
  const assetsRaw = raw.assets && typeof raw.assets === 'object' && !Array.isArray(raw.assets) ? raw.assets : {}
  const assets = {
    subjectParts: strList(assetsRaw.subjectParts, 20),
    accessories: strList(assetsRaw.accessories, 20),
    materials: strList(assetsRaw.materials, 20),
    colors: strList(assetsRaw.colors, 20),
  }
  if (assets.subjectParts.length === 0) assets.subjectParts = subject.keyFeatures.slice(0, 12)
  if (assets.accessories.length === 0) assets.accessories = accessories.map((a) => a.name)
  if (assets.materials.length === 0) assets.materials = materials.map((m) => m.name)
  if (assets.colors.length === 0) assets.colors = colors.map((c) => c.name)
  const confidenceRaw = Number(qualityRaw.confidence ?? raw.confidence)
  const confidence = Number.isFinite(confidenceRaw) ? Math.max(0, Math.min(1, confidenceRaw)) : 0.6
  return {
    quality: { usable, confidence, issues },
    title: str(raw.title, subject.name).slice(0, 200),
    summary: str(raw.summary).slice(0, 1200),
    subject,
    scene: str(raw.scene).slice(0, 800),
    style: str(raw.style).slice(0, 800),
    medium: str(raw.medium).slice(0, 400),
    materials,
    colors,
    actions: strList(raw.actions, 20),
    details: strList(raw.details, 24),
    accessories,
    lighting: str(raw.lighting).slice(0, 500),
    camera: str(raw.camera).slice(0, 500),
    composition: str(raw.composition).slice(0, 500),
    negative: strList(raw.negative, 20),
    assets,
    masterPrompt: str(raw.masterPrompt).slice(0, 6000),
    notes: strList(raw.notes, 12),
  }
}

/** Parse JSON with tolerance for a single fenced block or light prose around it. */
export function parseModelJson(text) {
  const raw = String(text ?? '').trim()
  if (!raw) throw new Error('empty model reply')
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
  const candidates = [cleaned, raw]
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start >= 0 && end > start) candidates.push(raw.slice(start, end + 1))
  for (const candidate of candidates) {
    try { return JSON.parse(candidate) } catch { /* try next */ }
    try { return JSON.parse(candidate.replace(/,\s*([}\]])/g, '$1')) } catch { /* try next */ }
  }
  throw new Error('reply is not JSON')
}

export function resolveAnalysisModel(agent, config) {
  if (config.analysisProvider && config.analysisModel) {
    return { provider: config.analysisProvider, model: config.analysisModel }
  }
  let current
  try { current = agent?.model?.current?.() } catch { current = undefined }
  if (current?.provider && current?.model) return { provider: current.provider, model: current.model }
  const options = agent?.options
  if (options?.provider && options?.model) return { provider: options.provider, model: options.model }
  throw new JobError('MODEL_MISSING', 'the session reports no provider/model selection')
}

async function streamOnce(ctx, { provider, model, messages, system, signal, maxTokens }) {
  let text = ''
  let finish
  let failed
  const stream = ctx.llm.stream({
    provider, model, messages, system, maxTokens, signal,
  })
  for await (const chunk of stream) {
    if (signal?.aborted) throw abortError()
    if (chunk?.type === 'text-delta') text += chunk.text ?? ''
    else if (chunk?.type === 'finish') finish = chunk.reason
    else if (chunk?.type === 'error') failed = chunk
  }
  if (signal?.aborted) throw abortError()
  if (finish && (finish.kind === 'error' || finish.kind === 'aborted')) {
    throw new JobError('ANALYSIS_FAILED', truncate(finish.failure?.message || finish.kind, 400))
  }
  if (failed) throw new JobError('ANALYSIS_FAILED', truncate(failed.message || failed.failure?.message, 400))
  return { text, finish }
}

/**
 * Run the analysis model over the attached frames and return a normalized read.
 * `frames` must already carry durable attachment refs, in chronological order.
 */
export async function analyzeFrames({ ctx, agent, config, frames, video, lang, signal }) {
  const { provider, model } = resolveAnalysisModel(agent, config)
  let info
  try { info = await ctx.llm.resolveModelInfo?.(provider, model, signal) } catch { info = undefined }
  if (Array.isArray(info?.inputModalities) && !info.inputModalities.includes('image')) {
    throw new JobError('MODEL_NO_VISION', `${provider}/${model} declares no image input`)
  }
  const language = lang === 'en' ? 'English' : 'Simplified Chinese'
  const frameList = frames.map((frame, index) => `${index + 1}: ${Number(frame.index ?? index + 1)} @ ${Number(frame.timeSec ?? 0).toFixed(2)}s`).join(', ')
  const infoText = [
    `Analyze the attached video frames now. Write all human-readable fields in ${language}; keep masterPrompt in English.`,
    `Video: duration ${Number(video.durationSec || 0).toFixed(2)}s, ${video.width || '?'}x${video.height || '?'}.`,
    `Frames attached in order: ${frameList || 'none'}.`,
    'Return only the JSON object described in the system instructions.',
  ].join('\n')
  const content = [{ type: 'text', text: infoText }]
  for (const frame of frames) {
    if (!frame.attachment) continue
    content.push({ type: 'image', attachment: frame.attachment })
  }
  const baseMessages = [{ role: 'user', content }]
  const maxTokens = config.analysisMaxTokens ?? 5000
  let lastProblem = ''
  for (let attempt = 1; attempt <= 2; attempt++) {
    if (signal?.aborted) throw abortError()
    const extra = attempt === 1 ? '' : '\n\nIMPORTANT: Your previous reply was not valid JSON with the required keys. Return ONLY one complete JSON object, starting with { and ending with }, with no code fences and no commentary.'
    let reply
    try {
      reply = await streamOnce(ctx, { provider, model, messages: baseMessages, system: ANALYSIS_SYSTEM + extra, signal, maxTokens })
    } catch (error) {
      if (error instanceof JobError) throw error
      if (signal?.aborted || isAbort(error)) throw abortError()
      throw new JobError('ANALYSIS_FAILED', truncate(error?.message, 400))
    }
    let normalized
    try {
      normalized = normalizeAnalysis(parseModelJson(reply.text))
    } catch (error) {
      lastProblem = truncate(error?.message || 'invalid analysis JSON', 200)
      continue
    }
    if (!normalized.quality.usable) {
      throw new JobError('UNCLEAR_VIDEO', normalized.quality.issues.join('; ') || 'the model could not identify a reliable main subject')
    }
    if (normalized.masterPrompt.length < 12 || !normalized.subject.name) {
      lastProblem = 'the model returned no usable masterPrompt/subject'
      continue
    }
    normalized.quality.usable = true
    normalized.quality.confidence = Math.min(1, Math.max(0, normalized.quality.confidence || 0.6))
    return normalized
  }
  throw new JobError('ANALYSIS_INVALID', lastProblem || 'analysis reply could not be parsed')
}

// ---------------------------------------------------------------------------
// Image prompts, built from the editable master prompt
// ---------------------------------------------------------------------------

export function buildPrompts(masterPrompt) {
  const master = String(masterPrompt ?? '').trim()
  const front = [
    master,
    'Presentation: a single clean full-body FRONT view of the main subject for a professional design reference, centered in frame, complete from top to bottom, isolated on a plain light neutral studio background, even soft studio lighting, crisp focus, clean silhouette, no environment clutter, no added text, no labels, no logo, no watermark, no extra objects.',
  ].join('\n\n')
  const lock = 'Use the attached reference image as the exact identity and style anchor. The subject in the reference is the same subject you must draw: do not redesign it, do not synthesize a lookalike, do not change its identity, proportions, silhouette, colors, materials, costume/parts, accessories, art style or level of detail.'
  const side = `${lock} Create a clean full-body SIDE PROFILE view (90 degrees, facing right) of that same subject. Only the viewing angle changes. Keep the same framing and scale as the reference, centered, complete from top to bottom, plain light neutral studio background, even soft lighting, crisp focus. No added text, no labels, no logo, no watermark, no extra objects.`
  const back = `${lock} Create a clean full-body BACK view of that same subject, seen from behind. Only the viewing angle changes. Keep the same framing and scale as the reference, centered, complete from top to bottom, plain light neutral studio background, even soft lighting, crisp focus. No added text, no labels, no logo, no watermark, no extra objects.`
  const asset = `${lock} Design a clean professional ASSET BREAKDOWN SHEET for that same subject on a plain light neutral background, with a neat infographic layout and generous spacing: (1) one isolated full-body view of the subject; (2) every accessory or detachable part separated and laid out individually; (3) close-up material swatches for each main surface; (4) a row of the key color swatches. Use small, clean, correctly spelled sans-serif headings exactly: SUBJECT, ACCESSORIES, MATERIALS, COLORS. No other text, no watermark, no logos, no decorative objects. High detail, consistent lighting and the same art style as the reference.`
  return { front, side, back, asset }
}
