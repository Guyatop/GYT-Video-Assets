# GYT 光影探 · 视频反推三视图 / Video Turnaround Studio

`gyt-video-assets` — a DeepSeek Harness plugin that turns a video link into an editable prompt, a front/side/back turnaround and an asset breakdown sheet.

`GYT` 取自 **光影探**（Guāng Yǐng Tàn）：光影指视频画面，探指分析。命名和仓库结构沿用同作者的 [`GYT-Video-Blooper-Check`](https://github.com/Guyatop/GYT-Video-Blooper-Check)：GitHub 仓库名为 `GYT-Video-Assets`，DSH 包名为 `gyt-video-assets`，插件源码、`locale/`、`icon.svg`、`cordis.patch.yml` 和 `README.md` 放在仓库根目录。

把一段视频链接变成一套可直接使用的视觉设定：**可编辑提示词、正面/侧面/背面三视图、资产拆分图**（主体、配件、材质、颜色），并附上画面解析和结果说明。全程不需要你提供语音、字幕或文字描述。

## English quick guide

**What it does.** Paste an `http(s)` video link. The plugin samples frames, asks the current session's vision model to read the subject, scene, style, materials, palette, key actions and details, and writes an editable English image prompt. It then uses the image-generation plugin to draw a base front view, front/side/back views and an asset breakdown sheet (subject, accessories, materials, colors).

**Install.** Clone or download [GYT-Video-Assets](https://github.com/Guyatop/GYT-Video-Assets), then open **Plugins → Add plugin** in DSH and choose the `GYT-Video-Assets` directory. The installed plugin is titled "Video turnaround studio".

**Open it.** There are three entry points inside a session:
1. the **Video turnaround** tab in the conversation header;
2. the three-figure turnaround icon with a rotation arrow at the right of the composer (next to the image studio button), tooltip "Open video turnaround";
3. the **Video turnaround** entry in the right-sidebar guide.

**Use it.** Paste a video link and choose **Analyze & generate**. When it finishes, edit the prompt and choose **Save & regenerate** if needed, enlarge images for preview, download images one by one, or use **Download all (ZIP)**. Use **New task** to start over.

**Requirements.** The current session model must accept image input. The `dsh-image-gen` plugin must have a working provider that supports image editing (`edit_image`). FFmpeg (about 30 MB) is downloaded on first use when missing; page links may additionally download yt-dlp (about 30 MB), while direct video links do not need yt-dlp.

**Privacy.** The video is downloaded and sampled on this machine. A few JPEG frames go to the current session model, and the crafted prompt goes to the configured image provider. Direct video links are fetched directly; page links go through yt-dlp.

**Limits.** Visuals only: audio, speech and lip sync are not analyzed. Frame sampling is not a frame-by-frame check. Style consistency is enforced with one front-reference image plus identity-preserving edit prompts and a deterministic FFmpeg composite, not a guarantee of pixel-identical generations. Local/private URL literals are blocked by default (`allowPrivateHosts`); full DNS-chain SSRF filtering is not implemented. The web API requires the Harness connection admission and same-origin checks; it is not an unauthenticated public API.

A full Chinese reference (configuration, error table, architecture and verification) follows below.

---

## 怎么用

1. 克隆或下载本仓库，然后在 DSH 的插件页点击 **Plugins → Add plugin**，选择 `GYT-Video-Assets` 目录安装；安装后插件条目名为“视频反推三视图”。

   ```sh
   git clone https://github.com/Guyatop/GYT-Video-Assets.git
   ```
2. 打开任意会话，用下面任意一个入口打开面板：
   - 会话顶部的 **视频三视图** 标签页；
   - 输入框右侧的三视图人形图标（三个并排人形 + 旋转箭头，与图像工作台按钮并排）；
   - 右侧边栏的引导页里点击 **视频三视图**。
3. 粘贴视频链接，点击 **分析并生成**。面板会依次显示：获取视频 → 抽取关键帧 → 理解画面、反推提示词 → 生成基准图、三视图与资产图 → 整理结果。
4. 完成后可以：
   - 在“图像生成提示词”里直接修改英文提示词，点击 **保存并重新生成**；
   - 点击 **三视图** / **资产图** 放大预览，逐张下载，或点击 **下载全部（ZIP）** 打包下载。
   - 点 **新建任务** 换下一个视频。

ZIP 包里包含：`front`、`side`、`back` 三张单图、拼好的 `turnaround-sheet`、`asset-breakdown`、`prompt.txt`、`analysis.json` 和中文/英文 `breakdown.md`。任务目录里也会写入同样的 `prompt.txt`、`analysis.json` 和 `breakdown.md`。

界面支持中文和英文；其他语言环境回退到英文界面。视频分析的说明文字按分析时的界面语言生成，之后切换界面语言不会重写已经生成的分析内容。

## 开始前的准备

- 当前会话需要选择一个**支持图片输入**的模型（例如本机默认的 `deepseek-flash`）。插件会把抽出的关键帧作为图片发给当前会话模型。
- 图片由 **dsh-image-gen** 生成。请先在该插件的设置页配置好一个可用的生图渠道；正面、侧面、背面和资产图都需要渠道支持**图生图/编辑**（`edit_image`）。
- 需要 FFmpeg 来抽帧和拼合三视图。找不到 FFmpeg 时，首次使用会自动下载（约 30 MB）。
- 视频直链不需要 yt-dlp。B 站、抖音、YouTube 等**页面链接**在直接下载失败时会尝试用 yt-dlp 解析；找不到 yt-dlp 时也会自动下载（约 30 MB）。如果网络访问不了 GitHub，可以手动安装 yt-dlp 并在配置里写 `ytDlpPath`。

## 它如何保持风格一致

1. 先用你的提示词生成一张**正面基准图**（白色/浅中性背景、全身、无文字）。
2. 侧面、背面和资产图都通过 `edit_image` 以这张正面图为唯一参考图，并带有严格的“同一主体、同身份、同比例、同配色、同材质，不重新设计”约束。
3. 三视图拼合图不是再次生成的，而是用 FFmpeg 把已经一致的正面、侧面、背面图按等高拼在一起，避免第四次生成带来的漂移。
4. 修改提示词后会重新生成整套图片，旧图片保留到新结果成功；某一步失败时会显示具体错误，并允许**重试分析**或**重新生成图片**。

## 异常提示

| 情况 | 面板中的提示 / 处理 |
|---|---|
| 空链接、`ftp://` 等非法协议 | 直接提示“链接格式无效 / 请粘贴 http(s) 链接” |
| 本机或内网地址（默认禁止） | 提示出于安全考虑被拦截；可在配置里设置 `allowPrivateHosts: true` |
| 404/403、网络超时、下载中断 | 归为“无法下载视频”，附带 HTTP 状态或网络错误细节，可重试 |
| 链接是网页而非直链 | 自动尝试 yt-dlp；失败则提示“页面中的视频未能解析”并建议用直链或检查公开访问 |
| 视频过大 | 提示大小上限（默认 512 MB）和 `maxVideoBytes` 配置项 |
| 视频损坏、没有视频轨、抽不到帧 | 分别提示“视频无法解码”或“没有抽取到可用的画面” |
| 视频过暗、模糊、无法确认主体 | 模型返回 `quality.usable=false`，任务以 `UNCLEAR_VIDEO` 结束，提示换更清晰的片段 |
| 当前模型不能看图 | 分析前检查模型能力，提示切换到支持图片输入的模型 |
| 没配置生图渠道、没有 `dsh-image-gen` | 明确提示配置生图或启用 `dsh-image-gen` |
| 生图渠道不支持编辑、额度不足、限流 | 展示工具返回的原因；可重试，或换一个支持编辑的渠道 |
| 任务在生成中被取消或宿主重启 | 状态变为“已取消/未完成”，提示可重试；已生成的提示词和旧图片保留 |
| 提示词为空 | 拒绝提交并提示先填写提示词 |

## 配置项

插件条目的 `config`（`cordis.patch.yml`）支持以下字段：

| 字段 | 默认值 | 说明 |
|---|---|---|
| `outputDir` | `.video-assets` | 任务结果相对会话工作区的保存目录，每个任务一个子目录 |
| `frameCount` | `8` | 均匀抽帧数量，2–12 |
| `maxFrameEdge` | `1024` | 抽帧最长边像素 |
| `jpegQuality` | `3` | FFmpeg JPEG 质量（2 最好，31 最差） |
| `ffmpegPath` | 空 | 自定义 FFmpeg 路径；为空时依次找托管下载、共享穿帮检查插件下载、PATH |
| `autoDownloadFfmpeg` | `true` | 找不到 FFmpeg 时是否自动下载 |
| `ytDlpPath` | 空 | 自定义 yt-dlp 路径 |
| `autoDownloadYtDlp` | `true` | 处理页面链接且找不到 yt-dlp 时是否自动下载 |
| `maxVideoBytes` | `536870912` | 视频大小上限（字节），默认 512 MB |
| `downloadTimeoutMs` | `300000` | 下载视频/FFmpeg/yt-dlp 的超时（毫秒） |
| `analysisTimeoutMs` | `240000` | 视觉模型分析超时（毫秒） |
| `allowPrivateHosts` | `false` | 是否允许本机/内网地址（默认拦截字面量 localhost 和私有 IP） |
| `analysisProvider` / `analysisModel` | 空 | 可选：不用当前会话模型，改指定另一个视觉模型；两者需同时填写 |
| `analysisMaxTokens` | `5000` | 分析请求的输出 token 上限 |
| `viewAspectRatio` | `3:4` | 正面/侧面/背面单图比例；不支持的渠道可能忽略；填 `auto` 或留空表示不指定 |
| `assetAspectRatio` | `16:9` | 资产图比例，同上 |
| `maxPromptChars` | `12000` | 编辑后提示词的最大字符数 |

## 数据与隐私

- 视频会下载到本机临时目录用于抽帧，分析完成后临时视频会被清理；关键帧保存在工作区的 `.video-assets/<任务id>/frames/` 下。
- 少量抽帧 JPEG 会作为图片附件交给**当前会话的模型**分析；反推出的英文提示词会交给 **dsh-image-gen 配置的生图渠道**。二者都可能离开本机，请遵守对应服务的条款。
- 生成图片由 dsh-image-gen 返回并保存到工作区；如果它的“保存到工作区”开启，编辑调用还可能在它自己的目录里留下副本，可在 dsh-image-gen 设置里关闭，或手动清理。
- 任务目录里包含 `job.json`、`frames/` 和 `versions/v1` 等历史版本；删除任务目录即可清理。
- 插件不发送视频到除生图渠道和当前会话模型之外的任何地方，也不会上传分析结果到其他服务。

## 实现范围与限制

- 只分析画面（抽帧 JPEG），**不分析音频、口播、字幕发声、口型对位**。
- 抽帧是时间点采样，不是逐帧检查；主体只出现极短时间、快速甩镜、转场拼接或画面严重遮挡时，识别结果可能不准确。
- 三视图基于同一张正面基准图通过图生图得到，仍受生图渠道能力影响：侧面/背面可能出现新细节或轻微比例偏差，需靠提示词和重试校正。
- “保证风格一致”指流程上用同一基准图、身份锁定提示词和确定性拼合来约束，并不等于每次生成都 100% 相同。
- 页面链接解析依赖 yt-dlp 和目标平台当前的可访问性；直链支持常见视频编码，能否解码取决于 FFmpeg。
- 默认拦截 localhost 和私有 IP 字面量；没有对整个 DNS 解析链做 SSRF 防护，因此不建议在不受信任的非本机环境开放此面板。
- 任务 API 仅服务于当前 Harness Web 页面，依赖 Harness 的连接鉴权和同源检查；没有 Harness 的宿主或没有 `connection` 服务时会退化成本地无额外鉴权（与 dsh-image-gen 的默认行为一致）。
- 仅支持 Web 面板；没有单独的 CLI 或 Agent 工具入口。

## 文件

| 文件 | 作用 |
|---|---|
| `index.js` | Host 入口：插件状态、任务流水线、HTTP API、结果记录 |
| `client.js` | Web 面板：输入、进度、提示词编辑、解析摘要、图片预览与下载 |
| `lib/media.js` | 视频获取（直链/yt-dlp）、FFmpeg 管理、抽帧、三视图拼合 |
| `lib/analysis.js` | 视觉模型调用、JSON 解析与容错、图像提示词构造 |
| `lib/generate.js` | 调用 dsh-image-gen 的 `generate_image` / `edit_image`，保存图片 |
| `lib/zip.js` | 零依赖 ZIP 打包 |
| `lib/errors.js` | 错误码与中英文说明 |
| `cordis.patch.yml` | Bundle patch，插入 Host 插件条目与默认配置 |
| `locale/zh.json`, `locale/en.json` | 插件管理器展示的标题与说明 |
| `icon.svg` | 原创图标（三视图人形 + 旋转箭头） |

## 验证

- 已用真实 FFmpeg、模拟的视觉模型/生图工具和真实 HTTP 路由跑通集成测试：正常生成、提示词编辑重生成、取消与“同一会话只能有一个进行中任务”的并发保护、生图失败重试、不清晰视频重试、404 链接失败、持久化恢复、非法链接、ZIP 完整性、路径穿越防护。
- 另外做过一次静态 UX 评审，并据此补上了：失效任务指针的恢复/重试、双入口（会话标签页与右侧边栏）任务同步、提示词草稿本地保存、快捷键不再误关已打开标签、浅色/深色下的图标对比度、弹窗焦点陷阱与焦点归还、提示词编辑后的确认，以及“整理结果”阶段的实际落盘。
- 真实模型分析、真实生图渠道和浏览器里的最终样式/交互未在本机验证（本机没有配置可用的图片渠道）。安装后请在真实视频上验证，并留意“结果说明”中的抽样范围与限制。
