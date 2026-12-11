# BOLI — Breakdown Of Lyrics & Insights

视频 + 歌词智能拆解平台。独立部署，本地优先，不依赖任何第三方 SaaS 后端。

---

## 能力边界

| 模块 | 能力 | 依赖 |
|---|---|---|
| 视频解析 | 抖音短链 → 无水印 play_url | 本地 Fastify 代理 |
| 视频下载 | 流式落盘，支持断点校验 | Node stream |
| 音频分离 | mp4 → wav 16k mono | ffmpeg |
| 语音转写 | 人声对话转文本，带时间轴 | SenseVoice / Whisper |
| 歌词提取 | 演唱段落识别 + 逐句对齐 | Demucs 分离 + ASR |
| 情感曲线 | 逐段情绪分类与强度 | 文本情感模型 |
| 节奏点检测 | 转场 / 高潮 / 停顿 / 加速 | 音频能量 + 静音检测 |
| 文案结构 | 钩子 / 痛点 / 方案 / CTA | 规则 + LLM |
| 报告导出 | Markdown / Word / PDF | workbuddy-office-routing |

## 技术栈

- **Electron 33** — 桌面壳，主进程负责 ffmpeg 与文件 IO
- **React 18 + TypeScript** — 渲染层
- **Vite 6** — 构建
- **pnpm** — 包管理
- **Fastify** — 本地 sidecar API（端口 3000）

## 快速开始

```bash
pnpm install
pnpm dev
```

开发态会同时起 Vite（5173）与 Electron。生产构建：

```bash
pnpm build          # 产出 dist-electron/BOLI Setup 1.0.0.exe
```

## 目录结构

```
BOLI/
├── electron/
│   ├── main.js            # 主进程，窗口 + IPC
│   └── preload.js         # contextBridge 白名单
├── src/
│   ├── components/        # 视图组件
│   ├── services/          # API 封装（video / audio / analysis）
│   ├── hooks/             # 业务 Hook
│   ├── types/             # 全局类型
│   ├── utils/             # 纯函数工具
│   ├── App.tsx
│   └── index.tsx
├── public/                # 静态资源
├── vite.config.ts
├── tsconfig.json
└── package.json
```

## 本地服务契约

BOLI 自身不带模型，全部走本机 HTTP 服务，契约固定如下：

| 端点 | 方法 | 入参 | 出参 |
|---|---|---|---|
| `/api/douyin/parse` | POST | `{ url }` | `VideoInfo` |
| `/api/audio/transcribe` | POST | `{ audioPath }` | `{ transcript: string[] }` |
| `/api/audio/lyrics` | POST | `{ audioPath }` | `{ lyrics: LyricLine[] }` |
| `/api/audio/emotions` | POST | `{ audioPath }` | `{ emotions: EmotionPoint[] }` |
| `/api/audio/bgm` | POST | `{ audioPath }` | `{ title, artist, confidence }` |

模型侧走 Ollama OpenAI 兼容口：`http://127.0.0.1:11434/v1`，默认模型 `qwen3.5:9b-64k`。

## 开发路线

- [x] 项目骨架 / Electron 双进程 / Vite 构建
- [x] 服务层三分（video / audio / analysis）
- [x] 分析编排与洞察生成
- [ ] ffmpeg 音轨分离落地
- [ ] 抖音解析 sidecar（Fastify + reply.hijack 流式）
- [ ] 歌词逐句对齐
- [ ] 情感曲线图表
- [ ] 报告导出 Word / PDF
- [ ] NSIS 打包与图标

## License

MIT
