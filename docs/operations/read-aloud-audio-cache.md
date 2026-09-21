# 英文朗读准备与持久缓存

关联 #763。

当前对话的最新一条完整助手回复会按段落顺序准备英文语音，第一段优先；历史回复只在点击时读取或生成。准备不会自动播放。切换对话或离开页面停止继续调度；已提交到后端的共享合成任务仍受原有 28 秒截止约束。

已校验的音频保存在 `LEARNING_ASSET_STORAGE_ROOT/.read-aloud`，该目录为私有目录，不受公开 uploads 路由访问。点号子目录避开已有学习附件对象键扫描。数据库 `public.read_aloud_audio` 只保存元数据和 ready 结果，生成中由有界请求表示，失败不写成功记录。缺少私有根目录时保留按需朗读；数据库或文件缓存读写故障时降级并记录固定错误类别，不输出文本/凭据。

缓存键包含用户、实际朗读文本、区域、网关 TTS 模型别名和预处理/音色版本。修改同一网关别名背后的音色/模型时，必须同步提升 `StudentReadAloudService` 的版本常量以失效旧音频。每次使用前仍检查消息归属与内容版本。音频按大小与 SHA-256 校验，失效/损坏后重建。

持久结果保留 7 天，内存热缓存仍为 5 分钟/64 项；浏览器预生成缓存限制为 32 项/32 MiB，离开对话清空。每个服务实例每小时在请求时清理一批最多 100 条过期数据库记录，并清理超过 7 天且无引用的遗留文件；没有请求时不会主动清理。此缓存可重建，不需要与业务恢复点一起恢复，数据库记录指向丢失文件时会重新合成。

## 发布验证

迁移 `20260920193000_read_aloud_audio` 仅新增缓存表、索引及用户外键。先正常备份/迁移后更新应用，确认私有根目录可写。验证新回复无需点击出现“准备中/可播放”、准备期间点击不重复调用、第二次播放不再发请求、重开页面/重启服务复用持久结果、离开页面不继续调度。首次生成仍受供应商时延影响，预生成尚未完成时点击仍需等待。

本项涉及数据库与学生服务，当前正式 CI 自动规划要求 full。只跑定向测试不能签发发布证明；在全量 CI 未获阿磊批准或门禁范围未经过独立评审前，保持 PR 待合并，不据此部署。

## 英式女声切换（关联 #767）

AI 教练和错题本继续共用 `student-en-gb` 接口。国内发布清单固定
`DASHSCOPE_TTS_MODEL=qwen-audio-3.1-tts-flash`、`DASHSCOPE_TTS_VOICE=Emily_v3.1`，
这是[官方列明的英式女声](https://help.aliyun.com/zh/model-studio/qwen-audio-tts-voice-list)。
无需在前端增加音色选项，供应商密钥仍仅保存在国内网关。

新模型使用[SpeechSynthesizer HTTP 协议](https://help.aliyun.com/en/model-studio/cosyvoice-tts-http-api)：
`/api/v1/services/audio/tts/SpeechSynthesizer`，`input.format=wav`、`input.sample_rate=24000`。
不能把 Emily 音色与旧 `qwen3-tts-flash` 混用。省略 TTS endpoint 时沿用已配置聊天 endpoint 的主机；
若现有 TTS endpoint 是旧 multimodal-generation 路径，默认英音路由仅迁移该路径，保留工作空间主机。
因此工作空间密钥无需改回公共域名。显式配置的其他 TTS 路由不被重写；发布前须核对
`AI_GATEWAY_TTS_ROUTES` 是否覆盖 `student-en-gb`，若覆盖则将该项改为
`provider=dashscope-audio-tts` 并匹配上述模型、音色和 endpoint。
旧 Qwen-TTS 的自定义路由仍使用 `provider=dashscope-qwen-tts`。

业务后端版本同步升为 `visible-english-v1:emily-gb-v2`，旧文件无需批量删除，按原 TTL 回收。
发布须配套更新国内网关和业务后端；已打开页面需刷新，以清除浏览器内已准备的旧音频。
只发布其中一端不能保证切换完成。回滚也须同时恢复网关音色及后端版本。

验收分开记录：本地协议/缓存测试不代表真实英式发音验收；经成本确认后再执行少量真实合成试听，
检查模型权限、工作空间密钥、英式发音、实际延迟和手机播放。当前未进行付费试听或线上切换。
