/**
 * Stable failure vocabulary and bilingual user-facing explanations.
 * Lower layers throw JobError(code, detail); the HTTP layer fills in the
 * localized message and hint, so job records store only code + raw detail.
 */
export class JobError extends Error {
  constructor(code, detail, options = {}) {
    super(detail ? `${code}: ${detail}` : code)
    this.name = 'JobError'
    this.code = code
    this.detail = detail ? String(detail) : ''
    this.httpStatus = options.httpStatus
    this.params = options.params && typeof options.params === 'object' ? options.params : undefined
    this.extra = options.extra
  }
}

export function truncate(text, max = 400) {
  const value = String(text ?? '').replace(/\s+/g, ' ').trim()
  return value.length > max ? `${value.slice(0, max)}…` : value
}

export function isAbort(error) {
  return error?.name === 'AbortError' || error?.code === 'ABORT_ERR'
}

export function isTimeout(error) {
  return error?.name === 'TimeoutError' || error?.code === 'ETIMEDOUT'
}

export function abortError() {
  const error = new Error('The operation was aborted.')
  error.name = 'AbortError'
  return error
}

const TEXT = {
  BAD_REQUEST: {
    zh: ['请求内容无效。', '请检查输入后重试。'],
    en: ['The request is not valid.', 'Check the input and try again.'],
  },
  URL_INVALID: {
    zh: ['视频链接格式无效。', '请粘贴以 http:// 或 https:// 开头的完整链接。'],
    en: ['That video link is not valid.', 'Paste a complete http:// or https:// link.'],
  },
  URL_NOT_ALLOWED: {
    zh: ['该地址指向本机或内网，出于安全考虑默认不允许访问。', '如果这是你自己的本地服务，可在插件配置中设置 allowPrivateHosts: true。'],
    en: ['This address points to the local machine or a private network and is blocked by default.', 'If it is your own local service, set allowPrivateHosts: true in the plugin config.'],
  },
  SESSION_NOT_FOUND: {
    zh: ['找不到对应会话，无法读取工作区。', '请先打开一个会话并发送一条消息，然后重试。'],
    en: ['The session could not be found, so its workspace is unavailable.', 'Open a session and send a message first, then try again.'],
  },
  JOB_NOT_FOUND: {
    zh: ['找不到这个生成任务。', '它可能已被删除或来自另一个工作区，请新建任务。'],
    en: ['This generation task could not be found.', 'It may have been removed or belong to another workspace. Start a new task.'],
  },
  JOB_ACTIVE: {
    zh: ['当前会话已有一个任务正在进行。', '等它结束或先取消，再开始新的任务。'],
    en: ['Another task is already running in this session.', 'Wait for it to finish or cancel it before starting a new one.'],
  },
  JOB_INTERRUPTED: {
    zh: ['任务因宿主重启或页面关闭而中断。', '点击重试可以重新执行；已完成的提示词和图片会保留。'],
    en: ['The task was interrupted by a host restart or shutdown.', 'Retry to run it again; completed prompts and images are kept.'],
  },
  JOB_CANCELLED: {
    zh: ['任务已取消。', '可以点击重试重新开始。'],
    en: ['The task was cancelled.', 'Retry to start it again.'],
  },
  PROMPT_REQUIRED: {
    zh: ['提示词不能为空。', '请先填写要用于生成图片的提示词。'],
    en: ['The prompt cannot be empty.', 'Fill in the prompt used for image generation first.'],
  },
  ANALYSIS_REQUIRED: {
    zh: ['还没有可用的视频分析结果。', '请先重新分析视频，再生成或重试图片。'],
    en: ['No usable video analysis is available yet.', 'Analyze the video again before generating or retrying images.'],
  },
  VIDEO_FETCH_FAILED: {
    zh: ['无法下载视频。', '请检查链接是否仍然有效、是否公开可访问，以及网络是否正常。'],
    en: ['The video could not be downloaded.', 'Check that the link is still valid and publicly reachable, and that the network works.'],
  },
  VIDEO_TOO_LARGE: {
    zh: ['视频超过大小上限（{limitMb} MB）。', '请换一个更短或更低分辨率的视频，或调大插件配置 maxVideoBytes。'],
    en: ['The video exceeds the size limit ({limitMb} MB).', 'Use a shorter or lower-resolution video, or raise maxVideoBytes in the plugin config.'],
  },
  PAGE_EXTRACT_FAILED: {
    zh: ['这个链接是网页而不是视频直链，而且页面中的视频未能解析。', '请改用可直接下载的 mp4 / webm / mov 链接，或确认页面可公开访问。'],
    en: ['This link is a web page rather than a direct video, and its video could not be extracted.', 'Use a direct mp4 / webm / mov link, or make sure the page is publicly accessible.'],
  },
  YTDLP_UNAVAILABLE: {
    zh: ['处理网页视频需要 yt-dlp，但本机没有可用的 yt-dlp。', '请安装 yt-dlp 并加入 PATH，在插件配置中设置 ytDlpPath，或改用视频直链。'],
    en: ['Extracting videos from web pages needs yt-dlp, and no usable copy is available.', 'Install yt-dlp on PATH, set ytDlpPath in the plugin config, or use a direct video link.'],
  },
  VIDEO_UNREADABLE: {
    zh: ['视频无法解码，或文件里没有可用的画面。', '请确认视频没有损坏，并且确实包含视频轨道。'],
    en: ['The video cannot be decoded or contains no usable picture.', 'Make sure the file is intact and contains a video track.'],
  },
  FFMPEG_UNAVAILABLE: {
    zh: ['找不到可用的 FFmpeg。', '请安装 FFmpeg 并加入 PATH，或在插件配置中设置 ffmpegPath。'],
    en: ['No usable FFmpeg was found.', 'Install FFmpeg on PATH, or set ffmpegPath in the plugin config.'],
  },
  NO_FRAMES: {
    zh: ['没有抽取到可用的画面。', '请换一个画面更清晰的视频，或调大插件配置 frameCount。'],
    en: ['No usable frames could be extracted.', 'Try a clearer video, or raise frameCount in the plugin config.'],
  },
  MODEL_MISSING: {
    zh: ['当前会话没有可用的模型。', '请先选择一个支持图片输入的模型，再重新分析。'],
    en: ['The current session has no usable model.', 'Select a model that accepts image input, then analyze again.'],
  },
  MODEL_NO_VISION: {
    zh: ['当前会话模型不支持图片输入，无法理解视频画面。', '请切换到支持图片输入的模型（例如 deepseek-flash）后重试。'],
    en: ['The current session model does not accept images, so it cannot read the video frames.', 'Switch to an image-capable model (for example deepseek-flash) and try again.'],
  },
  ANALYSIS_FAILED: {
    zh: ['视频画面分析失败。', '请确认当前会话模型可用、额度充足，然后重试。'],
    en: ['Video analysis failed.', 'Make sure the session model is available and has quota, then retry.'],
  },
  ANALYSIS_INVALID: {
    zh: ['模型返回的分析结果无法解析。', '请重试；如果持续出现，请切换一个支持图片输入的模型。'],
    en: ['The model returned an analysis that could not be parsed.', 'Retry; if it keeps happening, switch to another image-capable model.'],
  },
  UNCLEAR_VIDEO: {
    zh: ['视频画面不够清晰，或无法可靠识别主体。', '请换一段光线充足、主体清晰的视频，或截取更接近主体的片段。'],
    en: ['The video is too unclear, or the main subject cannot be identified reliably.', 'Try a brighter, sharper clip that shows the subject more directly.'],
  },
  IMAGE_TOOL_UNAVAILABLE: {
    zh: ['没有找到可用的图像生成工具。', '请安装并启用 dsh-image-gen 插件后重试。'],
    en: ['No usable image-generation tool was found.', 'Install and enable the dsh-image-gen plugin, then retry.'],
  },
  IMAGE_PROVIDER_UNCONFIGURED: {
    zh: ['图片生成渠道尚未配置好。', '请到 设置 → 插件 → 图像生成 配置并测试生图渠道后重试。'],
    en: ['The image-generation provider is not configured.', 'Configure and test a provider in Settings → Plugins → Image generation, then retry.'],
  },
  IMAGE_GENERATION_FAILED: {
    zh: ['生成基准图（正面）时失败。', '请检查生图渠道的余额、限流和网络后重试。'],
    en: ['Generating the base (front) image failed.', 'Check the provider balance, rate limits and network, then retry.'],
  },
  IMAGE_EDIT_FAILED: {
    zh: ['基于基准图生成侧面、背面或资产图时失败。', '当前生图渠道可能不支持图生图（编辑）；请在图像生成插件中换用支持编辑的渠道后重试。'],
    en: ['Generating the side, back or asset sheet from the base image failed.', 'The configured provider may not support image editing; switch to a provider with edit support in the image-generation plugin and retry.'],
  },
  IMAGE_SAVE_FAILED: {
    zh: ['生成成功，但保存图片到工作区失败。', '请检查磁盘空间和工作区写入权限后重试。'],
    en: ['The image was generated but could not be saved to the workspace.', 'Check free disk space and workspace write access, then retry.'],
  },
  TIMEOUT: {
    zh: ['操作超时。', '请稍后重试；如果视频或生成时间过长，可以换一个更短的视频。'],
    en: ['The operation timed out.', 'Try again later; for very long videos, use a shorter clip.'],
  },
  INTERNAL_ERROR: {
    zh: ['生成过程中出现了未预期的错误。', '请重试；如果持续失败，请查看 DSH 日志。'],
    en: ['An unexpected error occurred while generating the result.', 'Retry; if it keeps failing, check the DSH logs.'],
  },
}

/** Fill one localized explanation, interpolating simple {name} placeholders. */
export function describeError(code, lang, detail, params) {
  const entry = TEXT[code] ?? TEXT.INTERNAL_ERROR
  const table = lang === 'en' ? entry.en : entry.zh
  const fill = (value) => {
    let out = value
    if (params && typeof params === 'object') {
      for (const [key, raw] of Object.entries(params)) out = out.split(`{${key}}`).join(String(raw))
    }
    return out
  }
  const cleanDetail = truncate(detail, 600)
  return {
    code: code in TEXT ? code : 'INTERNAL_ERROR',
    message: fill(table[0]),
    hint: fill(table[1]),
    ...(cleanDetail ? { detail: cleanDetail } : {}),
  }
}

export function errorEnvelope(code, lang, detail, params) {
  return { error: describeError(code, lang, detail, params) }
}
