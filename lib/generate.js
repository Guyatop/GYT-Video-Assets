/**
 * Image generation. Uses dsh-image-gen's registered tools directly so every
 * provider it supports (and its saved configuration) works without duplicating
 * provider transports here.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { buildPrompts } from './analysis.js'
import { composeTurnaroundSheet } from './media.js'
import { JobError, abortError, isAbort, truncate } from './errors.js'

const ASPECTS = new Set(['auto', '', '1:1', '3:2', '2:3', '4:3', '3:4', '4:5', '5:4', '16:9', '9:16', '21:9'])
const IMAGE_EXT = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
}

function toolByName(ctx, name) {
  try {
    return ctx.tools?.get?.(name) ?? ctx.tools?.executable?.(name)
  } catch {
    return undefined
  }
}

function aspectValue(value) {
  const cleaned = String(value ?? '').trim()
  return ASPECTS.has(cleaned) && cleaned !== 'auto' && cleaned ? cleaned : undefined
}

function imageError(error, code) {
  if (error instanceof JobError) return error
  if (isAbort(error)) return error
  const message = truncate(error?.message || String(error), 500)
  if (/api key|api_key|api-key|requires the .* key|requires a base url|base url; set it in settings|尚未配置|not configured|no credential|缺少.*密钥/i.test(message)) {
    return new JobError('IMAGE_PROVIDER_UNCONFIGURED', message)
  }
  return new JobError(code, message)
}

function extFor(mediaType) {
  const normalized = String(mediaType || '').toLowerCase().split(';')[0].trim()
  return IMAGE_EXT[normalized]
}

async function saveResultImage(ctx, result, dir, fileName, fileRel, signal) {
  const attachment = result?.attachment
  if (!attachment) {
    if (result?.svg) throw new JobError('IMAGE_SAVE_FAILED', 'the provider returned SVG instead of a raster image')
    throw new JobError('IMAGE_SAVE_FAILED', 'the image tool returned no attachment')
  }
  const ext = extFor(attachment.mediaType)
  if (!ext) throw new JobError('IMAGE_SAVE_FAILED', `unsupported image media type: ${attachment.mediaType || 'unknown'}`)
  let stored
  try {
    stored = await ctx.attachments.readImage(attachment, signal)
  } catch (error) {
    throw new JobError('IMAGE_SAVE_FAILED', truncate(error?.message || String(error), 300))
  }
  const data = Buffer.from(stored.data)
  if (data.byteLength === 0) throw new JobError('IMAGE_SAVE_FAILED', 'the image tool returned empty bytes')
  const finalName = fileName.replace(/\.[a-z0-9]+$/i, '') + ext
  const absolute = path.join(dir, finalName)
  try {
    await fs.writeFile(absolute, data)
  } catch (error) {
    throw new JobError('IMAGE_SAVE_FAILED', truncate(error?.message || String(error), 300))
  }
  return {
    image: {
      file: `${fileRel}/${finalName}`,
      width: Number(attachment.width) || undefined,
      height: Number(attachment.height) || undefined,
      mediaType: ext === '.jpg' ? 'image/jpeg' : attachment.mediaType,
      bytes: data.byteLength,
    },
    absolute,
  }
}

/**
 * Generate front, side, back, turnaround sheet and asset sheet into versionDir.
 * Front is the identity anchor; side/back/assets are edits of that same file.
 */
export async function generateImages({ ctx, config, cwd, versionDir, version, prompt, ffmpeg, signal }) {
  const generateTool = toolByName(ctx, 'generate_image')
  const editTool = toolByName(ctx, 'edit_image')
  if (!generateTool || typeof generateTool.execute !== 'function' || !editTool || typeof editTool.execute !== 'function') {
    throw new JobError('IMAGE_TOOL_UNAVAILABLE', 'generate_image/edit_image are not registered; dsh-image-gen is required')
  }
  const fileRel = `versions/v${version}`
  await fs.mkdir(versionDir, { recursive: true })
  const prompts = buildPrompts(prompt)
  const viewAspect = aspectValue(config.viewAspectRatio)
  const assetAspect = aspectValue(config.assetAspectRatio)
  const images = {}
  const steps = {}
  const editExec = { signal, agent: { session: { header: { cwd } } } }

  // 1) Front view = base identity image. No agent means no duplicate copy in
  // image-gen's own workspace folder; we persist the exact bytes ourselves.
  let frontResult
  try {
    const args = { prompt: prompts.front, ...(viewAspect ? { aspect_ratio: viewAspect } : {}) }
    frontResult = await generateTool.execute(args, { signal })
  } catch (error) {
    if (signal?.aborted || isAbort(error)) throw abortError()
    throw imageError(error, 'IMAGE_GENERATION_FAILED')
  }
  if (signal?.aborted) throw abortError()
  const frontSaved = await saveResultImage(ctx, frontResult, versionDir, 'front.png', fileRel, signal)
  images.front = frontSaved.image
  steps.front = { provider: frontResult?.provider, model: frontResult?.model }

  const editStep = async (key, fileName, editPrompt, aspect) => {
    if (signal?.aborted) throw abortError()
    let result
    try {
      result = await editTool.execute({
        prompt: editPrompt,
        source_path: frontSaved.absolute,
        ...(aspect ? { aspect_ratio: aspect } : {}),
      }, editExec)
    } catch (error) {
      if (signal?.aborted || isAbort(error)) throw abortError()
      throw imageError(error, 'IMAGE_EDIT_FAILED')
    }
    if (signal?.aborted) throw abortError()
    const saved = await saveResultImage(ctx, result, versionDir, fileName, fileRel, signal)
    images[key] = saved.image
    steps[key] = { provider: result?.provider, model: result?.model }
    return saved
  }

  await editStep('side', 'side.png', prompts.side, viewAspect)
  await editStep('back', 'back.png', prompts.back, viewAspect)
  await editStep('asset', 'asset.png', prompts.asset, assetAspect)

  const warnings = []
  // Deterministic composite of the three already-consistent views. Failure is
  // non-fatal: the individual front/side/back images remain downloadable.
  try {
    const sheetName = 'sheet.jpg'
    const sheetPath = path.join(versionDir, sheetName)
    await composeTurnaroundSheet(ffmpeg, [frontSaved.absolute, path.join(versionDir, images.side.file.split('/').pop()), path.join(versionDir, images.back.file.split('/').pop())], sheetPath, signal)
    const stat = await fs.stat(sheetPath)
    images.sheet = { file: `${fileRel}/${sheetName}`, mediaType: 'image/jpeg', bytes: stat.size }
  } catch (error) {
    if (signal?.aborted || isAbort(error)) throw abortError()
    warnings.push({ code: 'SHEET_COMPOSITE_FAILED', detail: truncate(error?.message || String(error), 300) })
  }
  const first = steps.front
  return {
    images,
    generation: {
      provider: first.provider,
      model: first.model,
      steps,
    },
    warnings,
  }
}
