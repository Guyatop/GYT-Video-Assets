window.__ModuleLoader__.load({
  id: 'gyt-video-assets',
  factory(require) {
    const React = require('react')
    const ReactDOM = require('react-dom')
    const h = React.createElement
    const { useState, useEffect, useRef, useMemo } = React

    const BASE = '/plugins/gyt-video-assets/api'
    const TAB_ID = 'gyt-video-assets/studio'
    const TAB_KIND = 'gyt-video-assets'
    const FINAL = new Set(['done', 'error', 'cancelled'])
    const STAGE_KEYS = ['download', 'extract', 'analyze', 'generate', 'package']
    const IMAGE_ORDER = ['front', 'side', 'back', 'sheet', 'asset']
    const VIEW_KEY = 'video-assets'

    const CSS = `
.dsh-va-root{height:100%;min-height:0;flex:1 1 auto;overflow-y:auto;color:var(--dsw-alias-label-primary);font-family:inherit;box-sizing:border-box;-webkit-font-smoothing:antialiased}
.dsh-va-root *{box-sizing:border-box}
.dsh-va-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.dsh-va-root button,.dsh-va-root input,.dsh-va-root textarea{font-family:inherit}
.dsh-va-root a{color:inherit}
.dsh-va-inner{display:flex;flex-direction:column;gap:12px;width:100%;max-width:1040px;margin:0 auto;padding:14px 14px 28px}
.dsh-va-page .dsh-va-inner{gap:16px;padding:22px 24px 48px}
.dsh-va-header{display:flex;align-items:flex-start;gap:10px;min-width:0}
.dsh-va-mark{flex:none;width:32px;height:32px;border-radius:10px;display:grid;place-items:center;background:color-mix(in srgb,var(--dsw-alias-link) 11%,transparent);color:var(--dsw-alias-link)}
.dsh-va-page .dsh-va-mark{width:38px;height:38px;border-radius:12px}
.dsh-va-title-wrap{flex:1;min-width:0}
.dsh-va-title{margin:0;font-size:17px;line-height:1.35;font-weight:600;letter-spacing:-.01em;color:var(--dsw-alias-label-primary)}
.dsh-va-page .dsh-va-title{font-size:23px}
.dsh-va-subtitle{margin:4px 0 0;font-size:12.5px;line-height:1.55;color:var(--dsw-alias-label-secondary)}
.dsh-va-page .dsh-va-subtitle{font-size:13.5px;max-width:760px}
.dsh-va-card{background:var(--dsw-alias-card-fill);border:1px solid var(--dsw-alias-border-l2);border-radius:14px;padding:13px;min-width:0}
.dsh-va-page .dsh-va-card{padding:16px;border-radius:16px}
.dsh-va-hero{padding:14px}
.dsh-va-page .dsh-va-hero{padding:18px}
.dsh-va-label{display:block;font-size:12px;font-weight:500;color:var(--dsw-alias-label-secondary);margin-bottom:6px}
.dsh-va-field{display:block;min-width:0}
.dsh-va-input{width:100%;height:38px;border-radius:10px;border:1px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);padding:0 11px;font-size:13px;line-height:1.4;outline:none;transition:border-color .15s ease,box-shadow .15s ease}
.dsh-va-input::placeholder,.dsh-va-textarea::placeholder{color:var(--dsw-alias-label-caption)}
.dsh-va-input:focus,.dsh-va-textarea:focus{border-color:var(--dsw-alias-link);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-link) 18%,transparent)}
.dsh-va-input:disabled,.dsh-va-textarea:disabled{opacity:.65;cursor:not-allowed}
.dsh-va-input-row{display:flex;gap:8px;align-items:stretch;flex-wrap:wrap}
.dsh-va-input-row .dsh-va-field{flex:1 1 230px}
.dsh-va-submit{flex:none;min-width:108px}
.dsh-va-hint{margin:8px 0 0;font-size:11.5px;line-height:1.55;color:var(--dsw-alias-label-tertiary)}
.dsh-va-features{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}
.dsh-va-feature{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;line-height:1.4;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l1);border-radius:999px;padding:4px 9px 4px 5px}
.dsh-va-feature-n{width:17px;height:17px;border-radius:50%;display:grid;place-items:center;flex:none;font-size:10px;font-weight:600;color:var(--dsw-alias-link);background:color-mix(in srgb,var(--dsw-alias-link) 12%,transparent)}
.dsh-va-finenote{margin:11px 0 0;padding-top:10px;border-top:1px solid var(--dsw-alias-border-l1);font-size:11.5px;line-height:1.6;color:var(--dsw-alias-label-tertiary)}
.dsh-va-finenote strong{font-weight:500;color:var(--dsw-alias-label-secondary)}
.dsh-va-btn{appearance:none;border:1px solid var(--dsw-alias-border-l3);background:transparent;color:var(--dsw-alias-label-primary);border-radius:10px;min-height:34px;padding:0 12px;font-size:12.5px;font-weight:500;line-height:1.2;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;text-decoration:none;white-space:nowrap;transition:background .15s ease,border-color .15s ease,opacity .15s ease}
.dsh-va-btn:hover{background:var(--dsw-alias-interactive-bg-hover)}
.dsh-va-btn:active{background:var(--dsw-alias-interactive-bg-active)}
.dsh-va-btn:disabled{opacity:.48;cursor:not-allowed}
.dsh-va-btn:focus-visible,.dsh-va-iconbtn:focus-visible,.dsh-va-image-button:focus-visible,.dsh-va-thumb:focus-visible{outline:2px solid var(--dsw-alias-link);outline-offset:2px}
.dsh-va-btn-sm{min-height:28px;padding:0 9px;font-size:12px;border-radius:8px}
.dsh-va-primary{background:var(--dsw-alias-button-primary-fill);color:var(--dsw-alias-label-primary-foreground);border-color:transparent}
.dsh-va-primary:hover{background:var(--dsw-alias-button-primary-hover)}
.dsh-va-primary:active{background:var(--dsw-alias-button-primary-hover)}
.dsh-va-danger{color:var(--dsw-alias-state-error-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 34%,var(--dsw-alias-border-l3))}
.dsh-va-iconbtn{appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-tertiary);width:28px;height:28px;border-radius:8px;display:inline-grid;place-items:center;cursor:pointer;font-size:16px;line-height:1;padding:0}
.dsh-va-iconbtn:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.dsh-va-source{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.dsh-va-source-url{flex:1 1 180px;min-width:0;font-size:12px;line-height:1.5;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsh-va-pill{display:inline-flex;align-items:center;gap:5px;flex:none;font-size:11px;line-height:1.3;border-radius:999px;padding:3px 8px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l2);white-space:nowrap}
.dsh-va-pill-done{color:var(--dsw-alias-state-success-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 35%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 9%,transparent)}
.dsh-va-pill-error{color:var(--dsw-alias-state-error-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 32%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 8%,transparent)}
.dsh-va-pill-warn{color:var(--dsw-alias-state-warn-label);border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 38%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 9%,transparent)}
.dsh-va-stages{display:flex;flex-direction:column;gap:0;padding:7px 12px}
.dsh-va-stage{display:flex;align-items:center;gap:9px;min-height:28px;font-size:12.5px;line-height:1.4;color:var(--dsw-alias-label-tertiary)}
.dsh-va-stage.is-active{color:var(--dsw-alias-label-primary);font-weight:500}
.dsh-va-stage.is-done{color:var(--dsw-alias-label-secondary)}
.dsh-va-stage.is-error{color:var(--dsw-alias-state-error-primary)}
.dsh-va-dot{width:16px;height:16px;flex:none;border-radius:50%;border:1.5px solid var(--dsw-alias-border-l4);display:inline-grid;place-items:center;font-size:9px;line-height:1;color:var(--dsw-alias-label-tertiary)}
.dsh-va-stage.is-done .dsh-va-dot{border-color:var(--dsw-alias-state-success-primary);color:var(--dsw-alias-state-success-primary);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 12%,transparent);font-size:10px}
.dsh-va-stage.is-active .dsh-va-dot{border-color:var(--dsw-alias-link);color:var(--dsw-alias-link)}
.dsh-va-stage.is-active .dsh-va-dot::after{content:'';display:block;width:8px;height:8px;border-radius:50%;border:1.6px solid currentColor;border-right-color:transparent;animation:dsh-va-spin .85s linear infinite}
.dsh-va-stage.is-error .dsh-va-dot{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 12%,transparent);font-size:10px}
.dsh-va-stage-line{flex:1;height:1px;background:var(--dsw-alias-border-l1);margin-left:2px}
.dsh-va-working{display:flex;align-items:center;gap:9px;font-size:12.5px;line-height:1.5;color:var(--dsw-alias-label-secondary);padding:11px 13px}
.dsh-va-spinner{display:inline-block;width:14px;height:14px;flex:none;border-radius:50%;border:2px solid currentColor;border-right-color:transparent;animation:dsh-va-spin .85s linear infinite}
@keyframes dsh-va-spin{to{transform:rotate(360deg)}}
.dsh-va-error{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 6%,var(--dsw-alias-card-fill));border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 28%,var(--dsw-alias-border-l2));border-radius:14px;padding:13px}
.dsh-va-error-head{display:flex;align-items:center;gap:8px;min-width:0}
.dsh-va-error-mark{flex:none;width:20px;height:20px;border-radius:50%;display:grid;place-items:center;background:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-label-primary-foreground);font-size:12px;font-weight:700;line-height:1}
.dsh-va-error-head strong{font-size:13px;font-weight:600;line-height:1.4;color:var(--dsw-alias-label-primary)}
.dsh-va-error p{margin:5px 0 0;font-size:12.5px;line-height:1.55;color:var(--dsw-alias-label-secondary)}
.dsh-va-error .dsh-va-error-detail{margin-top:6px}
.dsh-va-error-detail summary{cursor:pointer;font-size:11.5px;color:var(--dsw-alias-label-tertiary);width:fit-content}
.dsh-va-error-detail code{display:block;margin-top:5px;padding:7px 8px;border-radius:8px;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l1);font-size:11px;line-height:1.5;color:var(--dsw-alias-label-secondary);white-space:pre-wrap;overflow-wrap:anywhere;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
.dsh-va-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:11px}
.dsh-va-section-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:9px;min-width:0}
.dsh-va-section-title{margin:0;font-size:13.5px;line-height:1.4;font-weight:600;color:var(--dsw-alias-label-primary)}
.dsh-va-section-sub{margin:3px 0 0;font-size:11.5px;line-height:1.5;color:var(--dsw-alias-label-tertiary)}
.dsh-va-textarea{width:100%;min-height:148px;resize:vertical;border-radius:10px;border:1px solid var(--dsw-alias-border-l3);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);padding:10px 11px;font-size:12.5px;line-height:1.62;outline:none;display:block}
.dsh-va-page .dsh-va-textarea{min-height:160px;font-size:13px}
.dsh-va-prompt-foot{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-top:9px}
.dsh-va-prompt-hint{font-size:11.5px;line-height:1.55;color:var(--dsw-alias-label-tertiary);flex:1 1 180px}
.dsh-va-dirty{display:inline-flex;align-items:center;gap:4px;font-size:11px;color:var(--dsw-alias-state-warn-label);white-space:nowrap}
.dsh-va-summary{margin:0;font-size:12.5px;line-height:1.6;color:var(--dsw-alias-label-secondary)}
.dsh-va-dl{display:grid;grid-template-columns:72px minmax(0,1fr);gap:6px 9px;margin:10px 0 0;font-size:12.5px;line-height:1.55}
.dsh-va-page .dsh-va-dl{grid-template-columns:88px minmax(0,1fr);gap:7px 12px;font-size:13px}
.dsh-va-dl dt{color:var(--dsw-alias-label-tertiary);margin:0}
.dsh-va-dl dd{color:var(--dsw-alias-label-primary);margin:0;min-width:0;overflow-wrap:anywhere}
.dsh-va-muted{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.55;margin-top:3px}
.dsh-va-tag{display:inline-block;font-size:11px;line-height:1.3;color:var(--dsw-alias-label-tertiary);border:1px solid var(--dsw-alias-border-l2);border-radius:999px;padding:1px 7px;margin-left:6px;vertical-align:1px}
.dsh-va-colors{display:flex;flex-wrap:wrap;gap:5px}
.dsh-va-color{display:inline-flex;align-items:center;gap:5px;min-width:0;border:1px solid var(--dsw-alias-border-l2);border-radius:999px;padding:2px 8px 2px 4px;font-size:11.5px;line-height:1.4;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-base)}
.dsh-va-swatch{width:13px;height:13px;flex:none;border-radius:50%;border:1px solid var(--dsw-alias-border-l3)}
.dsh-va-asset-heading{margin:13px 0 0;font-size:12px;line-height:1.4;font-weight:500;color:var(--dsw-alias-label-secondary)}
.dsh-va-asset-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(128px,1fr));gap:7px;margin-top:6px}
.dsh-va-asset{border:1px solid var(--dsw-alias-border-l2);border-radius:10px;padding:7px 9px;background:var(--dsw-alias-bg-base);min-width:0}
.dsh-va-asset-name{margin:0 0 3px;font-size:10.5px;line-height:1.4;color:var(--dsw-alias-label-tertiary);font-weight:500}
.dsh-va-asset-value{margin:0;font-size:11.5px;line-height:1.5;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.dsh-va-notes{margin:0;padding:0;list-style:none;display:flex;flex-direction:column;gap:6px;font-size:12px;line-height:1.55;color:var(--dsw-alias-label-secondary)}
.dsh-va-notes li{position:relative;padding-left:11px}
.dsh-va-notes li::before{content:'';position:absolute;left:0;top:.66em;width:3px;height:3px;border-radius:50%;background:var(--dsw-alias-label-caption)}
.dsh-va-model-line{margin:9px 0 0;padding-top:8px;border-top:1px solid var(--dsw-alias-border-l1);font-size:11px;line-height:1.55;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}
.dsh-va-images{display:flex;flex-direction:column;gap:10px}
.dsh-va-image-card{border:1px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-card-tile-fill);overflow:hidden;min-width:0}
.dsh-va-image-button{display:block;width:100%;padding:0;margin:0;border:0;background:var(--dsw-alias-bg-base);line-height:0;cursor:zoom-in}
.dsh-va-image-button img{display:block;width:100%;height:auto;max-height:560px;object-fit:contain;background:var(--dsw-alias-bg-base)}
.dsh-va-page .dsh-va-image-button img{max-height:680px}
.dsh-va-image-meta{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:8px 10px}
.dsh-va-image-name{min-width:0;font-size:12px;line-height:1.45;font-weight:500;color:var(--dsw-alias-label-primary)}
.dsh-va-image-name span{display:block;font-size:11px;font-weight:400;line-height:1.4;color:var(--dsw-alias-label-tertiary);margin-top:1px}
.dsh-va-thumbs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.dsh-va-thumb{appearance:none;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-card-tile-fill);padding:0;overflow:hidden;cursor:zoom-in;text-align:left;min-width:0;color:inherit;display:block}
.dsh-va-thumb:hover{border-color:var(--dsw-alias-border-l4)}
.dsh-va-thumb img{display:block;width:100%;height:auto;max-height:190px;object-fit:contain;background:var(--dsw-alias-bg-base);line-height:0}
.dsh-va-thumb-label{display:block;padding:6px 7px;font-size:11.5px;line-height:1.4;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dsh-va-empty{padding:16px 12px;text-align:center;font-size:12.5px;line-height:1.55;color:var(--dsw-alias-label-tertiary)}
.dsh-va-lightbox{position:fixed;inset:0;z-index:10000;background:var(--dsw-alias-bg-mask-photo);display:flex;align-items:center;justify-content:center;padding:18px;backdrop-filter:blur(4px)}
.dsh-va-lightbox-inner{max-width:min(96vw,1400px);max-height:96vh;display:flex;flex-direction:column;gap:10px;min-width:0}
.dsh-va-lightbox-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;color:var(--dsw-static-neutral-00);font-size:13px;line-height:1.4;min-height:32px}
.dsh-va-lightbox-title{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500}
.dsh-va-lightbox-actions{display:flex;align-items:center;gap:7px;flex:none}
.dsh-va-lightbox-btn{appearance:none;border:1px solid rgba(255,255,255,.3);background:rgba(255,255,255,.12);color:var(--dsw-static-neutral-00);border-radius:9px;min-height:30px;padding:0 10px;font-size:12px;line-height:1.2;cursor:pointer;display:inline-flex;align-items:center;text-decoration:none;white-space:nowrap}
.dsh-va-lightbox-btn:hover{background:rgba(255,255,255,.2)}
.dsh-va-lightbox-btn:focus-visible{outline:2px solid var(--dsw-static-neutral-00);outline-offset:2px}
.dsh-va-lightbox-img{display:block;max-width:100%;max-height:calc(100vh - 110px);margin:0 auto;object-fit:contain;border-radius:8px;background:var(--dsw-alias-bg-base)}
@media (max-width:480px){.dsh-va-inner{padding:11px 10px 22px}.dsh-va-lightbox{padding:10px}.dsh-va-thumbs{gap:6px}}
@media (prefers-reduced-motion:reduce){.dsh-va-spinner,.dsh-va-stage.is-active .dsh-va-dot::after{animation:none}.dsh-va-btn,.dsh-va-input,.dsh-va-textarea{transition:none}}
`

    const I18N = {
      zh: {
        viewLabel: '视频三视图', tabTitle: '视频三视图', tabTitleSub: '视频链接 → 提示词、三视图与资产图',
        shortcutTitle: '打开视频三视图',
        title: '视频反推三视图', subtitle: '粘贴视频链接，自动理解画面、反推可编辑提示词，并生成正面、侧面、背面三视图与资产拆分图。',
        urlLabel: '视频链接', urlPlaceholder: 'https://…mp4 / 页面链接', urlHint: '支持 http(s) 视频直链；B 站、抖音、YouTube 等页面链接会在需要时尝试用 yt-dlp 解析。',
        submit: '分析并生成', submitting: '正在提交…', newTask: '新建任务',
        featuresTitle: '', feature1: '自动理解画面', feature2: '反推可编辑提示词', feature3: '三视图 + 资产拆分',
        setupTitle: '开始前确认', setupBody: '当前会话需要支持图片输入的视觉模型；图片由图像生成插件（dsh-image-gen）生成，请先配置可用的生图渠道。',
        privacyTitle: '数据说明', privacyBody: '视频会下载到本机并抽帧，少量画面会发送给当前会话模型；反推出的提示词会发送给生图渠道。',
        ffmpegNote: '首次使用可能需要下载 FFmpeg（约 30 MB）；页面链接还可能下载 yt-dlp（约 30 MB）。',
        restoreLoading: '正在读取上次任务…',
        sourceLabel: '视频来源', taskRunning: '进行中', taskDone: '已完成', taskFailed: '未完成', taskCancelled: '已取消',
        stageTitle: '处理进度', stageDownload: '获取视频', stageExtract: '抽取关键帧', stageAnalyze: '理解画面、反推提示词', stageGenerate: '生成基准图、三视图与资产图', stagePackage: '整理结果',
        stageDoneMark: '✓', stageErrorMark: '!', stageActiveMark: '',
        workingAnalyze: '正在下载并分析视频画面，请稍候…', workingGenerate: '正在生成图片，请稍候…',
        promptTitle: '图像生成提示词', promptHint: '可直接编辑。修改后点击右侧按钮，将用新提示词重新生成全部图片；旧图片会保留到新结果成功。', promptDirty: '有未应用的修改',
        copy: '复制', copied: '已复制', regenerate: '保存并重新生成', regenerating: '正在提交…',
        analysisTitle: '画面解析', analysisSubject: '主体', analysisScene: '场景', analysisStyle: '风格', analysisMaterials: '材质', analysisColors: '配色', analysisActions: '关键动作', analysisDetails: '细节', analysisAccessories: '配件', analysisLighting: '光影', analysisSummary: '概述',
        assetsTitle: '资产拆分（文本）', assetsParts: '主体部件', assetsAccessories: '配件', assetsMaterials: '材质', assetsColors: '颜色',
        imagesTitle: '生成结果', turnaround: '三视图', turnaroundSub: '正面 · 侧面 · 背面', asset: '资产图', assetSub: '主体 · 配件 · 材质 · 颜色', front: '正面', side: '侧面', back: '背面', view: '查看', download: '下载', downloadAll: '下载全部（ZIP）', imagesEmpty: '图片生成后会显示在这里。', clickToZoom: '点击放大预览',
        notesTitle: '结果说明', analysisNotes: '模型提示',
        warnSampled: '从 {duration} 秒视频中抽取了 {count} 帧画面用于理解；抽帧是时间点采样，不是逐帧检查。',
        warnAudio: '只分析画面，没有分析音频、口播或字幕发声。',
        warnQuality: '识别质量提示：{issues}',
        warnProvider: '图片由 {provider}{model} 生成；三视图的侧面、背面和资产图以正面基准图为参考。',
        warnSheet: '三视图拼合图生成失败，但正面、侧面、背面单图仍可下载。',
        modelLine: '分析模型：{analysis} · 生图渠道：{generation}',
        errorTitle: '这一步没有完成', errorCancelled: '任务已取消', errorKeptOld: '本次重新生成没有成功，上一版图片仍然保留。',
        retry: '重试', retryGenerate: '重新生成图片', retryAnalyzing: '重试分析', retryRestore: '重试读取', cancel: '取消任务', cancelling: '正在取消…',
        newTaskConfirm: '当前提示词有未应用的修改，新建任务会丢弃这些修改。继续吗？',
        taskDoneLive: '视频三视图已生成完成。', taskFailedLive: '视频三视图任务未完成。', taskCancelledLive: '视频三视图任务已取消。',
        errorDetail: '技术细节', dismiss: '关闭提示',
        errEmptyUrl: '请先输入视频链接。', errEmptyUrlHint: '粘贴一个 http(s) 视频直链或视频页面链接。',
        errInvalidUrl: '链接格式无效。', errInvalidUrlHint: '请粘贴以 http:// 或 https:// 开头的完整链接。',
        errNetwork: '连接不到宿主服务。', errNetworkHint: '请检查 Harness 页面是否仍在运行，然后重试。',
        errSessionMissing: '当前没有可用的会话。', errSessionMissingHint: '请先打开或新建一个会话，再使用视频三视图。',
        errNotFound: '找不到这个任务。', errNotFoundHint: '它可能已被清理或属于另一个工作区，请新建任务。',
        errPoll: '暂时获取不到任务状态，正在重试…', errorCopy: '复制失败。', errorCopyHint: '请手动选中文本复制。',
        promptEmpty: '提示词不能为空。', promptEmptyHint: '请先填写要用于生成图片的提示词。',
        errorDismiss: '关闭',
      },
      en: {
        viewLabel: 'Video turnaround', tabTitle: 'Video turnaround', tabTitleSub: 'Video link → prompt, turnaround and asset sheet',
        shortcutTitle: 'Open video turnaround',
        title: 'Video turnaround studio', subtitle: 'Paste a video link. It reads the frames, writes an editable prompt, then draws front, side and back views plus an asset breakdown sheet.',
        urlLabel: 'Video link', urlPlaceholder: 'https://…mp4 or a page link', urlHint: 'Direct http(s) video links are supported; page links such as YouTube, Bilibili or Douyin are tried with yt-dlp when needed.',
        submit: 'Analyze & generate', submitting: 'Submitting…', newTask: 'New task',
        featuresTitle: '', feature1: 'Reads the frames', feature2: 'Editable prompt', feature3: 'Turnaround + assets',
        setupTitle: 'Before you start', setupBody: 'The current session needs a vision-capable model. Images come from the image-generation plugin (dsh-image-gen), so configure a working provider first.',
        privacyTitle: 'Data notes', privacyBody: 'The video is downloaded and sampled on this machine; a few frames are sent to the session model, and the crafted prompt is sent to the image provider.',
        ffmpegNote: 'FFmpeg (about 30 MB) may be downloaded on first use; page links may also download yt-dlp (about 30 MB).',
        restoreLoading: 'Restoring your last task…',
        sourceLabel: 'Source', taskRunning: 'Working', taskDone: 'Done', taskFailed: 'Failed', taskCancelled: 'Cancelled',
        stageTitle: 'Progress', stageDownload: 'Fetch video', stageExtract: 'Sample frames', stageAnalyze: 'Understand frames & write prompt', stageGenerate: 'Draw base, turnaround & assets', stagePackage: 'Assemble results',
        stageDoneMark: '✓', stageErrorMark: '!', stageActiveMark: '',
        workingAnalyze: 'Downloading and reading the video. This can take a moment…', workingGenerate: 'Drawing the images. This can take a moment…',
        promptTitle: 'Image prompt', promptHint: 'Editable. Change it and use the button to redraw every image from the new prompt; old images stay until the new run succeeds.', promptDirty: 'Unsaved changes',
        copy: 'Copy', copied: 'Copied', regenerate: 'Save & regenerate', regenerating: 'Submitting…',
        analysisTitle: 'What the frames show', analysisSubject: 'Subject', analysisScene: 'Scene', analysisStyle: 'Style', analysisMaterials: 'Materials', analysisColors: 'Palette', analysisActions: 'Key actions', analysisDetails: 'Details', analysisAccessories: 'Accessories', analysisLighting: 'Lighting', analysisSummary: 'Summary',
        assetsTitle: 'Asset breakdown (text)', assetsParts: 'Subject parts', assetsAccessories: 'Accessories', assetsMaterials: 'Materials', assetsColors: 'Colors',
        imagesTitle: 'Results', turnaround: 'Turnaround', turnaroundSub: 'Front · side · back', asset: 'Asset sheet', assetSub: 'Subject · accessories · materials · colors', front: 'Front', side: 'Side', back: 'Back', view: 'Preview', download: 'Download', downloadAll: 'Download all (ZIP)', imagesEmpty: 'Generated images will appear here.', clickToZoom: 'Click to enlarge',
        notesTitle: 'Result notes', analysisNotes: 'Model notes',
        warnSampled: 'Sampled {count} frames across a {duration}s video; this is point-in-time sampling, not a frame-by-frame check.',
        warnAudio: 'Visuals only. Audio, speech and lip sync were not analyzed.',
        warnQuality: 'Confidence notes: {issues}',
        warnProvider: 'Images were generated by {provider}{model}; side, back and the asset sheet use the front image as the identity reference.',
        warnSheet: 'The combined turnaround sheet failed, but the individual front, side and back images are still available.',
        modelLine: 'Analysis model: {analysis} · Image provider: {generation}',
        errorTitle: 'This step did not finish', errorCancelled: 'The task was cancelled', errorKeptOld: 'The last regeneration did not succeed. Your previous images are still here.',
        retry: 'Retry', retryGenerate: 'Regenerate images', retryAnalyzing: 'Retry analysis', retryRestore: 'Retry loading', cancel: 'Cancel task', cancelling: 'Cancelling…',
        newTaskConfirm: 'The prompt has unsaved changes. Starting a new task discards them. Continue?',
        taskDoneLive: 'The video turnaround is ready.', taskFailedLive: 'The video turnaround task did not finish.', taskCancelledLive: 'The video turnaround task was cancelled.',
        errorDetail: 'Technical details', dismiss: 'Dismiss',
        errEmptyUrl: 'Enter a video link first.', errEmptyUrlHint: 'Paste an http(s) video URL or a page link.',
        errInvalidUrl: 'That link is not valid.', errInvalidUrlHint: 'Paste a complete link starting with http:// or https://.',
        errNetwork: 'Could not reach the Harness host.', errNetworkHint: 'Check that the Harness page is still running, then retry.',
        errSessionMissing: 'No session is available.', errSessionMissingHint: 'Open or start a session before using the video turnaround.',
        errNotFound: 'This task could not be found.', errNotFoundHint: 'It may have been cleaned up or belongs to another workspace. Start a new task.',
        errPoll: 'Cannot read task status right now. Retrying…', errorCopy: 'Could not copy.', errorCopyHint: 'Select the text and copy it manually.',
        promptEmpty: 'The prompt cannot be empty.', promptEmptyHint: 'Fill in the prompt used for image generation first.',
        errorDismiss: 'Dismiss',
      },
    }

    function tr(lang, key, params) {
      const dict = I18N[lang] || I18N.zh
      let text = dict[key]
      if (text === undefined) text = I18N.zh[key] || key
      if (params) for (const [k, v] of Object.entries(params)) text = text.split(`{${k}}`).join(String(v))
      return text
    }

    function langOfLocale(locale) {
      try {
        const active = locale?.getSnapshot?.()?.active
        if (typeof active !== 'string' || !active) return 'zh'
        // Chinese keeps the Chinese UI; every other locale (English or an
        // unsupported language) gets the English UI instead of Chinese.
        return active.toLowerCase().startsWith('zh') ? 'zh' : 'en'
      } catch { return 'zh' }
    }

    function useLang(locale) {
      const [lang, setLang] = useState(() => langOfLocale(locale))
      useEffect(() => {
        if (!locale?.subscribe) return undefined
        const update = () => setLang(langOfLocale(locale))
        update()
        return locale.subscribe(update)
      }, [locale])
      return lang
    }

    function jobKey(sessionId) { return `gyt-video-assets:job:${sessionId || ''}` }
    function readStoredJob(sessionId) { try { return localStorage.getItem(jobKey(sessionId)) || '' } catch { return '' } }
    function storeJob(sessionId, jobId) { try { if (jobId) localStorage.setItem(jobKey(sessionId), jobId); else localStorage.removeItem(jobKey(sessionId)) } catch { /* ignore */ } }
    function draftKey(sessionId, jobId) { return `gyt-video-assets:draft:${sessionId || ''}:${jobId || ''}` }
    function readStoredDraft(sessionId, jobId) { try { return localStorage.getItem(draftKey(sessionId, jobId)) } catch { return null } }
    function storeDraft(sessionId, jobId, text) { if (!jobId) return; try { localStorage.setItem(draftKey(sessionId, jobId), text) } catch { /* ignore */ } }
    function clearStoredDraft(sessionId, jobId) { if (!jobId) return; try { localStorage.removeItem(draftKey(sessionId, jobId)) } catch { /* ignore */ } }

    // Both surfaces (conversation view and right-sidebar tab) live in one page
    // realm and share this small per-session job pointer, so starting or
    // clearing a task in one surface never strands the other on a stale id.
    const hubListeners = new Set()
    const hubJobs = new Map()
    function currentHubJob(sessionId) { return hubJobs.get(sessionId) || '' }
    function publishHubJob(sessionId, jobId) {
      if (!sessionId) return
      const next = jobId || ''
      if ((hubJobs.get(sessionId) || '') === next) return
      if (next) hubJobs.set(sessionId, next)
      else hubJobs.delete(sessionId)
      for (const listener of [...hubListeners]) {
        try { listener(sessionId, next) } catch { /* ignore */ }
      }
    }
    function subscribeHubJob(listener) {
      hubListeners.add(listener)
      return () => { hubListeners.delete(listener) }
    }

    async function requestJson(pathname, options = {}) {
      let response
      try {
        response = await fetch(BASE + pathname, {
          credentials: 'same-origin',
          ...options,
          signal: AbortSignal.timeout(options.timeoutMs || 30000),
          headers: {
            ...(options.body !== undefined ? { 'content-type': 'application/json' } : {}),
            ...(options.headers || {}),
          },
        })
      } catch {
        const error = new Error('network')
        error.code = 'NETWORK'
        error.status = 0
        throw error
      }
      const text = await response.text().catch(() => '')
      let data = null
      if (text) { try { data = JSON.parse(text) } catch { data = null } }
      if (!response.ok) {
        const error = new Error(data?.error?.message || `HTTP ${response.status}`)
        error.status = response.status
        error.code = data?.error?.code || 'HTTP_ERROR'
        error.hint = data?.error?.hint || ''
        error.detail = data?.error?.detail || ''
        error.jobId = typeof data?.jobId === 'string' ? data.jobId : ''
        throw error
      }
      return data || {}
    }

    function localErrorFrom(error) {
      if (!error) return null
      if (error.code === 'NETWORK') return { messageKey: 'errNetwork', hintKey: 'errNetworkHint' }
      return { message: error.message || String(error), hint: error.hint || '', detail: error.detail || '' }
    }

    function errorView(localError, lang) {
      if (!localError) return null
      if (localError.messageKey) {
        return { message: tr(lang, localError.messageKey), hint: localError.hintKey ? tr(lang, localError.hintKey) : '', detail: '' }
      }
      return localError
    }

    function formatList(value, lang, sep) {
      if (!Array.isArray(value) || value.length === 0) return '—'
      return value.map((item) => (typeof item === 'string' ? item : item?.name || '')).filter(Boolean).join(sep || (lang === 'en' ? ', ' : '、')) || '—'
    }

    function assetList(value, lang) {
      return Array.isArray(value) && value.length > 0 ? value.join(lang === 'en' ? ', ' : '、') : '—'
    }

    function warningText(warning, lang) {
      if (!warning || typeof warning !== 'object') return ''
      const p = warning.params || {}
      switch (warning.code) {
        case 'SAMPLED_FRAMES': return tr(lang, 'warnSampled', { count: p.count ?? '?', duration: Number(p.durationSec || 0).toFixed(1) })
        case 'AUDIO_IGNORED': return tr(lang, 'warnAudio')
        case 'QUALITY_ISSUES': return tr(lang, 'warnQuality', { issues: Array.isArray(p.issues) ? p.issues.join(lang === 'en' ? '; ' : '；') : '' })
        case 'PROVIDER_USED': return tr(lang, 'warnProvider', { provider: p.provider || 'image provider', model: p.model ? `/${p.model}` : '' })
        case 'SHEET_COMPOSITE_FAILED': return tr(lang, 'warnSheet') + (warning.detail ? ` (${warning.detail})` : '')
        default: return ''
      }
    }

    function MarkIcon() {
      return h('svg', { viewBox: '0 0 36 36', width: 21, height: 21, 'aria-hidden': true, focusable: false },
        h('path', { d: 'M6.4 7.4C10.4 4.8 25.6 4.8 29.6 7.4', fill: 'none', stroke: '#F59E0B', strokeWidth: 1.7, strokeLinecap: 'round' }),
        h('path', { d: 'M26.7 4.9 29.9 7.5 26.2 9.1', fill: 'none', stroke: '#F59E0B', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' }),
        h('circle', { cx: 8.1, cy: 12.4, r: 2.15, fill: 'currentColor', opacity: 0.62 }),
        h('path', { d: 'M5.9 30v-9.7c0-1.45 1.05-2.4 2.5-2.4h1.2c1.2 0 2.1.7 2.1 1.9V30h-1.8v-6.2H7.7V30Z', fill: 'currentColor', opacity: 0.62 }),
        h('circle', { cx: 18, cy: 11.6, r: 2.5, fill: 'currentColor' }),
        h('path', { d: 'M14.7 30v-9.5c0-1.7 1.2-2.7 2.9-2.7h.8c1.7 0 2.9 1 2.9 2.7V30h-2.1v-6.5h-1.6V30Z', fill: 'currentColor' }),
        h('circle', { cx: 27.9, cy: 12.1, r: 2.3, fill: 'currentColor', opacity: 0.8 }),
        h('path', { d: 'M24.9 30v-9.3c0-1.6 1.15-2.5 2.7-2.5h1c1.35 0 2.4.9 2.4 2.3V30h-1.95v-6.1h-1.25V30Z', fill: 'currentColor', opacity: 0.8 }),
      )
    }

    function Spinner() { return h('span', { className: 'dsh-va-spinner', 'aria-hidden': true }) }

    function SectionHead(props) {
      return h('div', { className: 'dsh-va-section-head' },
        h('div', { style: { minWidth: 0 } },
          h('h3', { className: 'dsh-va-section-title' }, props.title),
          props.sub ? h('p', { className: 'dsh-va-section-sub' }, props.sub) : null,
        ),
        props.action || null,
      )
    }

    function ErrorCard(props) {
      const { d, title, error, onDismiss, actions } = props
      if (!error) return null
      return h('div', { className: 'dsh-va-error', role: 'alert' },
        h('div', { className: 'dsh-va-error-head' },
          h('span', { className: 'dsh-va-error-mark', 'aria-hidden': true }, '!'),
          h('strong', null, title || d.errorTitle),
          onDismiss ? h('button', { type: 'button', className: 'dsh-va-iconbtn', style: { marginLeft: 'auto' }, 'aria-label': d.dismiss, title: d.dismiss, onClick: onDismiss }, '×') : null,
        ),
        error.message ? h('p', null, error.message) : null,
        error.hint ? h('p', null, error.hint) : null,
        error.detail ? h('details', { className: 'dsh-va-error-detail' }, h('summary', null, d.errorDetail), h('code', null, error.detail)) : null,
        actions && actions.length > 0 ? h('div', { className: 'dsh-va-actions' }, ...actions) : null,
      )
    }

    function StageList(props) {
      const { d, stages } = props
      return h('div', { className: 'dsh-va-card dsh-va-stages', 'aria-live': 'polite' },
        ...STAGE_KEYS.map((id, index) => {
          const stage = stages.find((s) => s.id === id)
          const status = stage?.status || 'pending'
          const mark = status === 'done' ? d.stageDoneMark : status === 'error' ? d.stageErrorMark : ''
          return h('div', { key: id, className: `dsh-va-stage is-${status}` },
            h('span', { className: 'dsh-va-dot', 'aria-hidden': true }, mark),
            h('span', null, d[`stage${id.charAt(0).toUpperCase()}${id.slice(1)}`]),
            status === 'active' ? h('span', { className: 'dsh-va-stage-line', 'aria-hidden': true }) : null,
          )
        }),
      )
    }

    function ColorChips(props) {
      const { colors, d } = props
      if (!Array.isArray(colors) || colors.length === 0) return h('span', null, '—')
      return h('div', { className: 'dsh-va-colors' },
        ...colors.map((color, index) => h('span', { key: `${color.hex}-${index}`, className: 'dsh-va-color', title: `${color.name || ''} ${color.hex}` },
          h('span', { className: 'dsh-va-swatch', style: { background: color.hex || '#cccccc' }, 'aria-hidden': true }),
          h('span', null, color.name || color.hex || d.analysisColors),
        )),
      )
    }

    function imageUrlFor(job, image) {
      return image?.url
    }

    function ImageCard(props) {
      const { d, lang, image, title, subtitle, onPreview, large } = props
      if (!image) return null
      return h('div', { className: 'dsh-va-image-card' },
        h('button', { type: 'button', className: 'dsh-va-image-button', onClick: () => onPreview(image, title, subtitle), 'aria-label': `${d.view} ${title}` },
          h('img', { src: imageUrlFor(null, image), alt: title, loading: large ? 'eager' : 'lazy' }),
        ),
        h('div', { className: 'dsh-va-image-meta' },
          h('span', { className: 'dsh-va-image-name' }, title, subtitle ? h('span', null, subtitle) : null),
          h('a', { className: 'dsh-va-btn dsh-va-btn-sm', href: image.downloadUrl, download: true }, d.download),
        ),
      )
    }

    function Lightbox(props) {
      const { d, preview, onClose } = props
      const closeRef = useRef(onClose)
      closeRef.current = onClose
      const dialogRef = useRef(null)
      useEffect(() => {
        if (!preview) return undefined
        const dialog = dialogRef.current
        const focusables = () => {
          if (!dialog) return []
          return [...dialog.querySelectorAll('a[href],button:not([disabled]),[tabindex]:not([tabindex="-1"])')]
            .filter((element) => element.getAttribute('aria-hidden') !== 'true')
        }
        const onKey = (event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            closeRef.current()
            return
          }
          if (event.key !== 'Tab') return
          const items = focusables()
          if (items.length === 0) { event.preventDefault(); return }
          const first = items[0]
          const last = items[items.length - 1]
          const activeElement = document.activeElement
          if (!dialog?.contains(activeElement)) { event.preventDefault(); first.focus(); return }
          if (event.shiftKey && activeElement === first) { event.preventDefault(); last.focus() }
          else if (!event.shiftKey && activeElement === last) { event.preventDefault(); first.focus() }
        }
        window.addEventListener('keydown', onKey)
        const focusTimer = setTimeout(() => {
          try { dialog?.querySelector('[data-dsh-va-autofocus]')?.focus?.() } catch { /* ignore */ }
        }, 0)
        return () => {
          window.removeEventListener('keydown', onKey)
          clearTimeout(focusTimer)
        }
      }, [preview])
      if (!preview) return null
      const node = h('div', {
        className: 'dsh-va-lightbox', role: 'dialog', 'aria-modal': true, 'aria-label': preview.title || preview.subtitle || 'preview',
        onClick: onClose,
      },
        h('div', { className: 'dsh-va-lightbox-inner', ref: dialogRef, onClick: (event) => event.stopPropagation() },
          h('div', { className: 'dsh-va-lightbox-bar' },
            h('span', { className: 'dsh-va-lightbox-title' }, preview.title, preview.subtitle ? ` · ${preview.subtitle}` : ''),
            h('div', { className: 'dsh-va-lightbox-actions' },
              h('a', { className: 'dsh-va-lightbox-btn', href: preview.downloadUrl, download: true }, d.download),
              h('button', { type: 'button', className: 'dsh-va-lightbox-btn', 'data-dsh-va-autofocus': 'true', onClick: onClose }, d.errorDismiss),
            ),
          ),
          h('img', { className: 'dsh-va-lightbox-img', src: preview.url, alt: preview.title }),
        ),
      )
      return ReactDOM.createPortal(node, document.body)
    }

    function ShortcutButton(props) {
      const { sidebarRight, locale } = props
      const lang = useLang(locale)
      const d = I18N[lang] || I18N.zh
      const [hover, setHover] = useState(false)
      // The shortcut is an "open" action, never a destructive toggle: if the
      // sidebar is collapsed or another tab is focused, clicking it must reveal
      // this tab instead of closing the existing one.
      const onClick = () => {
        if (!sidebarRight) return
        try { sidebarRight.openTab?.(TAB_KIND, { revealIfOpened: true }) } catch { /* ignore */ }
      }
      return h('button', {
        type: 'button', title: d.shortcutTitle, 'aria-label': d.shortcutTitle,
        onClick, onMouseEnter: () => setHover(true), onMouseLeave: () => setHover(false),
        style: {
          appearance: 'none', WebkitAppearance: 'none', flex: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          width: 26, height: 26, padding: 0, border: '1px solid transparent', borderRadius: 8, cursor: 'pointer',
          background: hover ? 'var(--dsw-alias-interactive-bg-hover)' : 'transparent',
          color: 'var(--dsw-alias-label-secondary)',
        },
      }, h(MarkIcon))
    }

    function VideoAssetsView(props) {
      const { locale, viewMode, sessionId } = props
      const lang = useLang(locale)
      const d = I18N[lang] || I18N.zh
      const inputId = React.useId()
      const [url, setUrl] = useState('')
      const [job, setJob] = useState(null)
      const [restoring, setRestoring] = useState(false)
      const [submitting, setSubmitting] = useState(false)
      const [busyAction, setBusyAction] = useState(null)
      const [localError, setLocalError] = useState(null)
      const [promptDraft, setPromptDraft] = useState('')
      const [copied, setCopied] = useState(false)
      const [preview, setPreview] = useState(null)
      const [pollError, setPollError] = useState(false)
      const [showRestoreRetry, setShowRestoreRetry] = useState(false)
      const [restoreNonce, setRestoreNonce] = useState(0)
      const draftDirtyRef = useRef(false)
      const promptDraftRef = useRef('')
      const pendingPromptRef = useRef(null)
      const langRef = useRef(lang)
      const copyTimerRef = useRef(null)
      const mountedRef = useRef(true)
      const jobIdRef = useRef(null)
      const rootRef = useRef(null)
      const previewOpenerRef = useRef(null)
      langRef.current = lang
      promptDraftRef.current = promptDraft

      const applyLoadedJob = (next, options = {}) => {
        const fromHub = options.fromHub === true
        const storedDraft = readStoredDraft(sessionId, next.id)
        const hasDraft = typeof storedDraft === 'string' && storedDraft.trim() !== (next.prompt || '').trim()
        jobIdRef.current = next.id
        setJob(next)
        setLocalError(null)
        setShowRestoreRetry(false)
        setPollError(false)
        setPreview(null)
        draftDirtyRef.current = hasDraft
        pendingPromptRef.current = null
        setPromptDraft(hasDraft ? storedDraft : (next.prompt || ''))
        if (!hasDraft) clearStoredDraft(sessionId, next.id)
        storeJob(sessionId, next.id)
        if (!fromHub && currentHubJob(sessionId) !== next.id) publishHubJob(sessionId, next.id)
      }

      const joinJob = async (id, options = {}) => {
        const data = await requestJson(`/jobs/${encodeURIComponent(id)}?sessionId=${encodeURIComponent(sessionId)}&lang=${langRef.current}`, { method: 'GET' })
        if (!mountedRef.current) return
        applyLoadedJob(data.job, { fromHub: options.fromHub === true })
      }

      useEffect(() => {
        mountedRef.current = true
        return () => {
          mountedRef.current = false
          if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
        }
      }, [])

      useEffect(() => {
        const root = rootRef.current
        if (!root) return undefined
        if (preview) {
          root.setAttribute('inert', '')
        } else {
          root.removeAttribute('inert')
          // Restore focus only after the background is interactive again.
          const opener = previewOpenerRef.current
          if (opener) {
            previewOpenerRef.current = null
            setTimeout(() => { try { opener.focus() } catch { /* ignore */ } }, 0)
          }
        }
        return () => root.removeAttribute('inert')
      }, [preview])

      useEffect(() => {
        let cancelled = false
        jobIdRef.current = null
        setJob(null)
        setUrl('')
        setPromptDraft('')
        draftDirtyRef.current = false
        pendingPromptRef.current = null
        setLocalError(null)
        setPreview(null)
        setPollError(false)
        setBusyAction(null)
        setShowRestoreRetry(false)
        setRestoring(false)
        if (!sessionId) return undefined
        const stored = readStoredJob(sessionId)
        if (!stored) return undefined
        const restore = async () => {
          setRestoring(true)
          try {
            const data = await requestJson(`/jobs/${encodeURIComponent(stored)}?sessionId=${encodeURIComponent(sessionId)}&lang=${langRef.current}`, { method: 'GET' })
            if (cancelled) return
            // Another surface may have started a newer task while this request
            // was in flight; follow that newer id rather than reverting to the
            // previously stored one.
            const hubId = currentHubJob(sessionId)
            if (hubId && hubId !== data.job.id) {
              applyLoadedJob(data.job, { fromHub: true })
              await joinJob(hubId, { fromHub: true })
            } else {
              applyLoadedJob(data.job)
            }
          } catch (error) {
            if (cancelled) return
            if (error?.status === 404 && error?.code === 'JOB_NOT_FOUND') {
              storeJob(sessionId, '')
              clearStoredDraft(sessionId, stored)
              if (currentHubJob(sessionId) === stored) publishHubJob(sessionId, '')
              setLocalError({ messageKey: 'errNotFound', hintKey: 'errNotFoundHint' })
            } else {
              // Offline, auth, session and server errors do not mean the job is
              // gone. Keep the pointer and offer an explicit retry.
              setLocalError(localErrorFrom(error))
              setShowRestoreRetry(true)
            }
          } finally {
            if (!cancelled) setRestoring(false)
          }
        }
        restore()
        return () => { cancelled = true }
      }, [sessionId, restoreNonce])

      useEffect(() => {
        if (!sessionId) return undefined
        return subscribeHubJob((changedSession, nextId) => {
          if (changedSession !== sessionId) return
          if ((jobIdRef.current || '') === (nextId || '')) return
          if (!nextId) {
            storeJob(sessionId, '')
            jobIdRef.current = null
            setJob(null)
            setUrl('')
            setPromptDraft('')
            draftDirtyRef.current = false
            pendingPromptRef.current = null
            setLocalError(null)
            setPreview(null)
            setPollError(false)
            setBusyAction(null)
            setRestoring(false)
            setShowRestoreRetry(false)
            return
          }
          setRestoring(true)
          joinJob(nextId, { fromHub: true })
            .catch((error) => {
              if (!mountedRef.current) return
              if (error?.status === 404 && error?.code === 'JOB_NOT_FOUND') {
                storeJob(sessionId, '')
                if (currentHubJob(sessionId) === nextId) publishHubJob(sessionId, '')
                jobIdRef.current = null
                setJob(null)
                setLocalError({ messageKey: 'errNotFound', hintKey: 'errNotFoundHint' })
              } else {
                setLocalError(localErrorFrom(error))
                setShowRestoreRetry(true)
              }
            })
            .finally(() => { if (mountedRef.current) setRestoring(false) })
        })
      }, [sessionId])

      const currentStatus = job?.status
      useEffect(() => {
        if (currentStatus && FINAL.has(currentStatus)) {
          setBusyAction((value) => (value === 'cancel' ? null : value))
        }
      }, [currentStatus])

      useEffect(() => {
        if (!job?.id || !sessionId || FINAL.has(job.status)) return undefined
        let cancelled = false
        let timer
        const tick = async () => {
          try {
            const data = await requestJson(`/jobs/${encodeURIComponent(job.id)}?sessionId=${encodeURIComponent(sessionId)}&lang=${langRef.current}`, { method: 'GET' })
            if (cancelled) return
            setJob(data.job)
            setPollError(false)
            if (FINAL.has(data.job.status)) return
          } catch (error) {
            if (cancelled) return
            if (error?.status === 404 && error?.code === 'JOB_NOT_FOUND') {
              // A missing job is permanent; a missing live session agent is not,
              // so SESSION_NOT_FOUND / network errors keep polling instead.
              storeJob(sessionId, '')
              clearStoredDraft(sessionId, job.id)
              if (currentHubJob(sessionId) === job.id) publishHubJob(sessionId, '')
              jobIdRef.current = null
              setJob(null)
              setLocalError({ messageKey: 'errNotFound', hintKey: 'errNotFoundHint' })
              return
            }
            setPollError(true)
          }
          if (!cancelled) timer = setTimeout(tick, 1300)
        }
        timer = setTimeout(tick, 700)
        return () => { cancelled = true; clearTimeout(timer) }
      }, [job?.id, job?.status, sessionId, lang])

      useEffect(() => {
        if (!job) return
        const next = job.prompt || ''
        if (!draftDirtyRef.current) {
          if (next !== promptDraftRef.current) setPromptDraft(next)
          if (job.status === 'done') clearStoredDraft(sessionId, job.id)
          return
        }
        if (job.status === 'done' && pendingPromptRef.current !== null && next === pendingPromptRef.current && promptDraftRef.current.trim() === pendingPromptRef.current.trim()) {
          draftDirtyRef.current = false
          pendingPromptRef.current = null
          clearStoredDraft(sessionId, job.id)
          setPromptDraft(next)
        }
      }, [job?.prompt, job?.status])

      const active = job ? !FINAL.has(job.status) : false
      const hasAnalysis = Boolean(job?.analysis)
      const images = job?.images || {}
      const hasImages = Object.keys(images).length > 0
      const localView = errorView(localError, lang)
      const promptDirty = Boolean(job && hasAnalysis && promptDraft.trim() !== (job.prompt || '').trim())

      const clearLocalError = () => setLocalError(null)

      const onSubmit = async (event) => {
        event?.preventDefault?.()
        if (submitting || restoring || active) return
        if (!sessionId) { setLocalError({ messageKey: 'errSessionMissing', hintKey: 'errSessionMissingHint' }); return }
        const value = url.trim()
        if (!value) { setLocalError({ messageKey: 'errEmptyUrl', hintKey: 'errEmptyUrlHint' }); return }
        try {
          const parsed = new URL(value)
          if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('protocol')
        } catch {
          setLocalError({ messageKey: 'errInvalidUrl', hintKey: 'errInvalidUrlHint' })
          return
        }
        setSubmitting(true)
        clearLocalError()
        setPollError(false)
        try {
          const data = await requestJson('/jobs', { method: 'POST', body: JSON.stringify({ sessionId, url: value, lang: langRef.current }) })
          applyLoadedJob(data.job)
          setPreview(null)
          setRestoring(false)
        } catch (error) {
          if (error?.code === 'JOB_ACTIVE' && error.jobId) {
            // Another surface owns a running job; join it instead of leaving
            // the user at a dead-end 409.
            try {
              await joinJob(error.jobId)
              setSubmitting(false)
              return
            } catch (joinError) {
              setLocalError(localErrorFrom(joinError))
            }
          } else {
            setLocalError(localErrorFrom(error))
          }
        } finally {
          if (mountedRef.current) setSubmitting(false)
        }
      }

      const startNewTask = () => {
        if (active) return
        if (promptDirty && typeof window !== 'undefined' && !window.confirm(d.newTaskConfirm)) return
        if (job?.id) clearStoredDraft(sessionId, job.id)
        storeJob(sessionId, '')
        jobIdRef.current = null
        publishHubJob(sessionId, '')
        setJob(null)
        setUrl('')
        setPromptDraft('')
        draftDirtyRef.current = false
        pendingPromptRef.current = null
        setLocalError(null)
        setPreview(null)
        setPollError(false)
        setBusyAction(null)
        setShowRestoreRetry(false)
      }

      const onPromptChange = (event) => {
        const value = event.target.value
        draftDirtyRef.current = true
        setPromptDraft(value)
        if (job?.id) storeDraft(sessionId, job.id, value)
        if (localError) clearLocalError()
      }

      const copyPrompt = async () => {
        try {
          await navigator.clipboard.writeText(promptDraft)
          setCopied(true)
          if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
          copyTimerRef.current = setTimeout(() => setCopied(false), 1800)
        } catch {
          setLocalError({ messageKey: 'errorCopy', hintKey: 'errorCopyHint' })
        }
      }

      const regenerate = async () => {
        if (!job || !hasAnalysis || active) return
        const prompt = promptDraft.trim()
        if (!prompt) { setLocalError({ messageKey: 'promptEmpty', hintKey: 'promptEmptyHint' }); return }
        setBusyAction('regenerate')
        clearLocalError()
        pendingPromptRef.current = prompt
        try {
          const data = await requestJson(`/jobs/${encodeURIComponent(job.id)}/regenerate`, {
            method: 'POST', body: JSON.stringify({ sessionId, prompt, lang: langRef.current }),
          })
          setJob(data.job)
        } catch (error) {
          pendingPromptRef.current = null
          setLocalError(localErrorFrom(error))
        } finally {
          if (mountedRef.current) setBusyAction(null)
        }
      }

      const retryJob = async () => {
        if (!job || active) return
        setBusyAction('retry')
        clearLocalError()
        try {
          const data = await requestJson(`/jobs/${encodeURIComponent(job.id)}/retry`, {
            method: 'POST', body: JSON.stringify({ sessionId, lang: langRef.current }),
          })
          setJob(data.job)
        } catch (error) {
          setLocalError(localErrorFrom(error))
        } finally {
          if (mountedRef.current) setBusyAction(null)
        }
      }

      const cancelTask = async () => {
        if (!job || !active || busyAction === 'cancel') return
        setBusyAction('cancel')
        clearLocalError()
        try {
          const data = await requestJson(`/jobs/${encodeURIComponent(job.id)}/cancel`, {
            method: 'POST', body: JSON.stringify({ sessionId, lang: langRef.current }),
          })
          setJob(data.job)
        } catch (error) {
          setLocalError(localErrorFrom(error))
          setBusyAction(null)
        }
      }

      const openPreview = (image, title, subtitle) => {
        previewOpenerRef.current = typeof document !== 'undefined' ? document.activeElement : null
        setPreview({ url: image.url, downloadUrl: image.downloadUrl, title, subtitle: subtitle || '' })
      }

      const closePreview = () => setPreview(null)

      const renderHeader = () => h('header', { className: 'dsh-va-header' },
        h('div', { className: 'dsh-va-mark' }, h(MarkIcon)),
        h('div', { className: 'dsh-va-title-wrap' },
          h('h2', { className: 'dsh-va-title' }, d.title),
          h('p', { className: 'dsh-va-subtitle' }, d.subtitle),
        ),
      )

      const renderHero = () => h('form', { className: 'dsh-va-card dsh-va-hero', onSubmit },
        h('div', { className: 'dsh-va-field' },
          h('label', { className: 'dsh-va-label', htmlFor: inputId }, d.urlLabel),
          h('div', { className: 'dsh-va-input-row' },
            h('input', {
              id: inputId, className: 'dsh-va-input', type: 'text', inputMode: 'url', autoCapitalize: 'off', autoCorrect: 'off', spellCheck: false,
              placeholder: d.urlPlaceholder, value: url, disabled: submitting, onChange: (event) => { setUrl(event.target.value); if (localError) clearLocalError() },
            }),
            h('button', { className: 'dsh-va-btn dsh-va-primary dsh-va-submit', type: 'submit', disabled: submitting || restoring },
              submitting ? h(Spinner) : null, submitting ? d.submitting : d.submit),
          ),
        ),
        h('p', { className: 'dsh-va-hint' }, d.urlHint),
        h('div', { className: 'dsh-va-features' },
          ...[d.feature1, d.feature2, d.feature3].map((label, index) => h('span', { key: label, className: 'dsh-va-feature' },
            h('span', { className: 'dsh-va-feature-n', 'aria-hidden': true }, String(index + 1)), label)),
        ),
        h('div', { className: 'dsh-va-finenote' },
          h('strong', null, d.setupTitle), ' ', d.setupBody,
          h('br'),
          h('strong', null, d.privacyTitle), ' ', d.privacyBody, ' ', d.ffmpegNote,
        ),
      )

      const statusPill = (() => {
        if (!job) return null
        if (job.status === 'done') return h('span', { className: 'dsh-va-pill dsh-va-pill-done' }, d.taskDone)
        if (job.status === 'error') return h('span', { className: 'dsh-va-pill dsh-va-pill-error' }, d.taskFailed)
        if (job.status === 'cancelled') return h('span', { className: 'dsh-va-pill dsh-va-pill-warn' }, d.taskCancelled)
        return h('span', { className: 'dsh-va-pill' }, h(Spinner), d.taskRunning)
      })()

      const renderJobError = () => {
        if (!job?.error) return null
        const err = job.error
        const title = err.code === 'JOB_CANCELLED' ? d.errorCancelled : (hasImages ? d.errorKeptOld : d.errorTitle)
        const actions = []
        if (hasAnalysis) {
          actions.push(h('button', { key: 'regenerate', type: 'button', className: 'dsh-va-btn dsh-va-primary', disabled: active || busyAction === 'regenerate' || !promptDraft.trim(), onClick: regenerate }, busyAction === 'regenerate' ? h(Spinner) : null, d.retryGenerate))
        } else {
          actions.push(h('button', { key: 'retry', type: 'button', className: 'dsh-va-btn dsh-va-primary', disabled: active || busyAction === 'retry', onClick: retryJob }, busyAction === 'retry' ? h(Spinner) : null, d.retryAnalyzing))
        }
        return h(ErrorCard, { d, title, error: err, actions })
      }

      const renderStages = () => {
        if (!job) return null
        const show = active || Boolean(job.error)
        if (!show) return null
        return h('section', { 'aria-label': d.stageTitle },
          h(SectionHead, { title: d.stageTitle }),
          h(StageList, { d, stages: job.stages || [] }),
        )
      }

      const renderPrompt = () => {
        if (!job || !hasAnalysis) return null
        return h('section', { className: 'dsh-va-card', 'aria-label': d.promptTitle },
          h(SectionHead, {
            title: h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' } }, d.promptTitle,
              promptDirty ? h('span', { className: 'dsh-va-dirty' }, d.promptDirty) : null),
            action: h('button', { type: 'button', className: 'dsh-va-btn dsh-va-btn-sm', onClick: copyPrompt, disabled: !promptDraft }, copied ? d.copied : d.copy),
          }),
          h('textarea', {
            className: 'dsh-va-textarea', value: promptDraft, onChange: onPromptChange, disabled: active, spellCheck: false,
            'aria-label': d.promptTitle, rows: viewMode === 'page' ? 6 : 7,
          }),
          h('div', { className: 'dsh-va-prompt-foot' },
            h('div', { className: 'dsh-va-prompt-hint' }, d.promptHint),
            h('button', {
              type: 'button', className: 'dsh-va-btn dsh-va-primary dsh-va-btn-sm', onClick: regenerate,
              disabled: active || busyAction === 'regenerate' || !promptDraft.trim(),
            }, busyAction === 'regenerate' ? h(Spinner) : null, busyAction === 'regenerate' ? d.regenerating : d.regenerate),
          ),
        )
      }

      const renderAnalysis = () => {
        const a = job?.analysis
        if (!a) return null
        const subject = a.subject || {}
        const dd = (children) => h('dd', null, children)
        const rows = []
        rows.push(h('dt', { key: 'subject-t' }, d.analysisSubject),
          dd(h('div', null,
            h('span', null, subject.name || '—'),
            subject.type ? h('span', { className: 'dsh-va-tag' }, subject.type) : null,
            subject.description ? h('div', { className: 'dsh-va-muted' }, subject.description) : null,
          )))
        if (a.scene) rows.push(h('dt', { key: 'scene-t' }, d.analysisScene), dd(a.scene))
        if (a.style) rows.push(h('dt', { key: 'style-t' }, d.analysisStyle), dd(a.style + (a.medium ? ` · ${a.medium}` : '')))
        if (Array.isArray(a.materials) && a.materials.length > 0) {
          rows.push(h('dt', { key: 'materials-t' }, d.analysisMaterials),
            dd(a.materials.map((m) => (m.finish ? `${m.name}${lang === 'en' ? ' (' : '（'}${m.finish}${lang === 'en' ? ')' : '）'}` : m.name)).join(lang === 'en' ? '; ' : '；')))
        }
        if (Array.isArray(a.colors) && a.colors.length > 0) rows.push(h('dt', { key: 'colors-t' }, d.analysisColors), dd(h(ColorChips, { colors: a.colors, d })))
        if (Array.isArray(a.actions) && a.actions.length > 0) rows.push(h('dt', { key: 'actions-t' }, d.analysisActions), dd(a.actions.join(lang === 'en' ? '; ' : '；')))
        if (Array.isArray(a.details) && a.details.length > 0) rows.push(h('dt', { key: 'details-t' }, d.analysisDetails), dd(a.details.join(lang === 'en' ? '; ' : '；')))
        if (Array.isArray(a.accessories) && a.accessories.length > 0) rows.push(h('dt', { key: 'accessories-t' }, d.analysisAccessories), dd(a.accessories.map((x) => (x.description ? `${x.name}${lang === 'en' ? ': ' : '：'}${x.description}` : x.name)).join(lang === 'en' ? '; ' : '；')))
        if (a.lighting) rows.push(h('dt', { key: 'lighting-t' }, d.analysisLighting), dd(a.lighting))
        const assets = a.assets || {}
        return h('section', { className: 'dsh-va-card', 'aria-label': d.analysisTitle },
          h(SectionHead, { title: d.analysisTitle }),
          a.summary ? h('p', { className: 'dsh-va-summary' }, a.summary) : null,
          h('dl', { className: 'dsh-va-dl' }, ...rows),
          h('h4', { className: 'dsh-va-asset-heading' }, d.assetsTitle),
          h('div', { className: 'dsh-va-asset-grid' },
            h('div', { className: 'dsh-va-asset' }, h('p', { className: 'dsh-va-asset-name' }, d.assetsParts), h('p', { className: 'dsh-va-asset-value' }, assetList(assets.subjectParts, lang))),
            h('div', { className: 'dsh-va-asset' }, h('p', { className: 'dsh-va-asset-name' }, d.assetsAccessories), h('p', { className: 'dsh-va-asset-value' }, assetList(assets.accessories, lang))),
            h('div', { className: 'dsh-va-asset' }, h('p', { className: 'dsh-va-asset-name' }, d.assetsMaterials), h('p', { className: 'dsh-va-asset-value' }, assetList(assets.materials, lang))),
            h('div', { className: 'dsh-va-asset' }, h('p', { className: 'dsh-va-asset-name' }, d.assetsColors), h('p', { className: 'dsh-va-asset-value' }, assetList(assets.colors, lang))),
          ),
        )
      }

      const renderImages = () => {
        if (!hasAnalysis) return null
        if (!hasImages) {
          if (!active) return null
          return h('section', { className: 'dsh-va-card dsh-va-working', 'aria-live': 'polite' }, h(Spinner), d.workingGenerate)
        }
        const downloadAll = h('a', {
          className: 'dsh-va-btn dsh-va-btn-sm', download: true,
          href: `${BASE}/jobs/${encodeURIComponent(job.id)}/download.zip?sessionId=${encodeURIComponent(sessionId)}&lang=${lang}`,
        }, d.downloadAll)
        return h('section', { className: 'dsh-va-images', 'aria-label': d.imagesTitle },
          h(SectionHead, { title: d.imagesTitle, action: downloadAll }),
          images.sheet
            ? h(ImageCard, { d, lang, image: images.sheet, title: d.turnaround, subtitle: d.turnaroundSub, large: true, onPreview: openPreview })
            : null,
          images.sheet && (images.front || images.side || images.back)
            ? h('div', { className: 'dsh-va-thumbs' },
                ...[['front', d.front], ['side', d.side], ['back', d.back]].map(([key, label]) => images[key]
                  ? h('button', { key, type: 'button', className: 'dsh-va-thumb', onClick: () => openPreview(images[key], label, d.turnaroundSub), 'aria-label': `${d.view} ${label}` },
                      h('img', { src: images[key].url, alt: label, loading: 'lazy' }),
                      h('span', { className: 'dsh-va-thumb-label' }, label))
                  : null),
              )
            : null,
          !images.sheet && (images.front || images.side || images.back)
            ? h('div', { className: 'dsh-va-images' },
                ...['front', 'side', 'back'].map((key) => images[key]
                  ? h(ImageCard, { key, d, lang, image: images[key], title: d[key], subtitle: d.turnaroundSub, onPreview: openPreview })
                  : null),
              )
            : null,
          images.asset
            ? h(ImageCard, { d, lang, image: images.asset, title: d.asset, subtitle: d.assetSub, large: true, onPreview: openPreview })
            : null,
        )
      }

      const renderNotes = () => {
        if (!job || !hasAnalysis) return null
        const notes = []
        for (const warning of job.warnings || []) {
          const text = warningText(warning, lang)
          if (text) notes.push(text)
        }
        for (const note of job.analysis?.notes || []) notes.push(`${d.analysisNotes}${lang === 'en' ? ': ' : '：'}${note}`)
        if (notes.length === 0) return null
        const analysisModel = job.analysisModel ? `${job.analysisModel.provider}/${job.analysisModel.model}` : '—'
        const generation = job.generation?.provider ? `${job.generation.provider}${job.generation.model ? `/${job.generation.model}` : ''}` : '—'
        return h('section', { className: 'dsh-va-card', 'aria-label': d.notesTitle },
          h(SectionHead, { title: d.notesTitle }),
          h('ul', { className: 'dsh-va-notes' }, ...notes.map((note, index) => h('li', { key: index }, note))),
          h('p', { className: 'dsh-va-model-line' }, d.modelLine.split('{analysis}').join(analysisModel).split('{generation}').join(generation)),
        )
      }

      const localActions = showRestoreRetry
        ? [h('button', {
            key: 'retryRestore', type: 'button', className: 'dsh-va-btn dsh-va-primary dsh-va-btn-sm',
            onClick: () => { setLocalError(null); setRestoreNonce((value) => value + 1) },
          }, d.retryRestore)]
        : []
      const statusLive = job
        ? (job.status === 'done' ? d.taskDoneLive : job.status === 'error' ? d.taskFailedLive : job.status === 'cancelled' ? d.taskCancelledLive : d.taskRunning)
        : ''

      const inner = h('div', { className: 'dsh-va-inner' },
        renderHeader(),
        h('span', { className: 'dsh-va-sr', role: 'status', 'aria-live': 'polite' }, statusLive),
        restoring ? h('div', { className: 'dsh-va-card dsh-va-working', 'aria-live': 'polite' }, h(Spinner), d.restoreLoading) : null,
        !restoring && !job ? renderHero() : null,
        localView ? h(ErrorCard, {
          d, error: localView, title: d.errorTitle,
          onDismiss: showRestoreRetry ? undefined : () => clearLocalError(),
          actions: localActions,
        }) : null,
        job ? h('div', { className: 'dsh-va-card dsh-va-source' },
          h('span', { className: 'dsh-va-pill' }, d.sourceLabel),
          h('span', { className: 'dsh-va-source-url', title: job.url }, job.url),
          statusPill,
          active ? h('button', {
            type: 'button', className: 'dsh-va-btn dsh-va-btn-sm dsh-va-danger', onClick: cancelTask,
            disabled: busyAction === 'cancel',
          }, busyAction === 'cancel' ? h(Spinner) : null, busyAction === 'cancel' ? d.cancelling : d.cancel) : null,
          !active ? h('button', { type: 'button', className: 'dsh-va-btn dsh-va-btn-sm', onClick: startNewTask }, d.newTask) : null,
        ) : null,
        pollError ? h('div', { className: 'dsh-va-card dsh-va-working', 'aria-live': 'polite' }, h(Spinner), d.errPoll) : null,
        localView ? null : renderJobError(),
        renderStages(),
        job && active && !hasAnalysis ? h('div', { className: 'dsh-va-card dsh-va-working', 'aria-live': 'polite' }, h(Spinner), d.workingAnalyze) : null,
        renderPrompt(),
        renderAnalysis(),
        renderImages(),
        renderNotes(),
      )

      return h(React.Fragment, null,
        h('style', { 'data-gyt-video-assets': 'true' }, CSS),
        h('div', { ref: rootRef, className: `dsh-va-root${viewMode === 'page' ? ' dsh-va-page' : ' dsh-va-sidebar'}` }, inner),
        h(Lightbox, { d, preview, onClose: closePreview }),
      )
    }

    function apply(ctx) {
      const locale = ctx.get?.('locale') ?? ctx.locale
      const label = () => tr(langOfLocale(locale), 'viewLabel')
      ctx.slots.inject('conversation.view', () => ctx.slots.register({
        name: 'conversation.view', id: VIEW_KEY, order: 30, label,
      }, (props) => h(VideoAssetsView, { ...props, locale, viewMode: 'page' })))
      ctx.inject(['sidebarRightTabs'], (owner) => {
        const tabs = owner.get?.('sidebarRightTabs') ?? owner.sidebarRightTabs
        if (!tabs || typeof tabs.register !== 'function') return
        owner.effect(() => tabs.register({
          id: TAB_ID, kind: TAB_KIND, priority: 'extension',
          title: () => tr(langOfLocale(locale), 'tabTitle'),
          guide: [{
            id: TAB_ID, order: 110,
            title: () => tr(langOfLocale(locale), 'tabTitle'),
            description: () => tr(langOfLocale(locale), 'tabTitleSub'),
          }],
        }), 'gyt-video-assets: sidebar tab type')
        owner.slots.inject('sidebar.right.pane.tab', () => owner.slots.register({
          name: 'sidebar.right.pane.tab', key: TAB_ID,
        }, (props) => h(VideoAssetsView, { ...props, locale, viewMode: 'sidebar' })))
        // A live title seat keeps the tab chip in sync when the host language
        // changes after the tab was opened.
        owner.slots.inject('sidebar.right.pane.tab.title', () => owner.slots.register({
          name: 'sidebar.right.pane.tab.title', key: TAB_ID,
        }, function VideoAssetsTabTitle() {
          const currentLang = useLang(locale)
          return tr(currentLang, 'tabTitle')
        }))
      })
      ctx.inject(['sidebarRight'], (owner) => {
        const sidebarRight = owner.get?.('sidebarRight') ?? owner.sidebarRight
        if (!sidebarRight) return
        owner.slots.inject('conversation.input.right', () => owner.slots.register({
          name: 'conversation.input.right', id: 'video-assets', order: 35,
        }, (props) => h(ShortcutButton, { ...props, locale, sidebarRight })))
      })
    }

    return { inject: ['slots', 'locale'], apply }
  },
})
