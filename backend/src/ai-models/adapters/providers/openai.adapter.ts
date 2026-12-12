/**
 * OpenAiAdapter
 *
 * OpenAI 特殊处理：
 * - 模型列表需要分类 + 打标 + 排序（通过 UnifiedModelClassifier + UnifiedModelSorter）
 */
import { BaseOpenAiCompatibleAdapter } from '../base/openai-compatible.adapter'
import { UnifiedModelClassifier } from '../classifiers/model-classifier'
import { UnifiedModelSorter } from '../sorters/model-sorter'
import type { ModelListItem } from '../provider-adapter.interface'

const CLASSIFIER = new UnifiedModelClassifier([
  // ── 排除规则 ──
  { pattern: /^text-embedding-/, tags: [], group: '', exclude: [/.*/] },
  { pattern: /^(whisper-|tts-)/, tags: [], group: '', exclude: [/.*/] },
  { pattern: /^gpt-image-/, tags: [], group: '', exclude: [/.*/] },
  { pattern: /^sora-/, tags: [], group: '', exclude: [/.*/] },
  { pattern: /^omni-moderation-/, tags: [], group: '', exclude: [/.*/] },
  { pattern: /^(babbage|davinci)-/, tags: [], group: '', exclude: [/.*/] },
  { pattern: /-instruct/, tags: [], group: '', exclude: [/.*/] },
  { pattern: /^ft:/, tags: [], group: '', exclude: [/.*/] },
  { pattern: /0301|0314|0613|legacy/, tags: [], group: '', exclude: [/.*/] },
  { pattern: /preview$/, tags: [], group: '', exclude: [/.*/] },

  // ── GPT 最新聊天模型 ──
  { pattern: /^gpt-6\.2-(sol|astra)$/, tags: ['聊天', '视觉', '推理'], group: 'gpt-latest' },
  { pattern: /^gpt-5\.5(-pro)?(-20\d{2}-\d{2}-\d{2})?$/, tags: ['聊天', '视觉', '推理'], group: 'gpt-latest' },
  { pattern: /^gpt-5\.5-pro(-20\d{2}-\d{2}-\d{2})?$/, tags: ['聊天', '视觉', '推理'], group: 'gpt-latest' },
  { pattern: /^gpt-5\.4(-mini|-nano|-pro)?(-20\d{2}-\d{2}-\d{2})?$/, tags: ['聊天', '推理'], group: 'gpt-latest' },
  { pattern: /^gpt-5\.4-nano(-20\d{2}-\d{2}-\d{2})?$/, tags: ['聊天', '视觉', '推理'], group: 'gpt-latest' },
  { pattern: /^gpt-5\.4-pro(-20\d{2}-\d{2}-\d{2})?$/, tags: ['聊天', '视觉', '推理'], group: 'gpt-latest' },
  { pattern: /^gpt-5\.3-chat-latest$/, tags: ['聊天', '视觉', '推理'], group: 'gpt-latest' },
  { pattern: /^gpt-5\.2(-pro)?(-chat-latest)?(-20\d{2}-\d{2}-\d{2})?$/, tags: ['聊天', '视觉', '推理'], group: 'gpt-latest' },
  { pattern: /^gpt-5\.2-pro(-20\d{2}-\d{2}-\d{2})?$/, tags: ['聊天', '视觉', '推理'], group: 'gpt-latest' },
  { pattern: /^gpt-5\.1-chat-latest$/, tags: ['聊天', '视觉', '推理'], group: 'gpt-latest' },
  { pattern: /^gpt-5\.1(-20\d{2}-\d{2}-\d{2})?$/, tags: ['聊天', '视觉'], group: 'gpt-latest' },
  { pattern: /^gpt-5-chat-latest$/, tags: ['聊天', '视觉', '推理'], group: 'gpt-latest' },
  { pattern: /^gpt-5(-mini|-nano)?(-20\d{2}-\d{2}-\d{2})?$/, tags: ['聊天'], group: 'gpt-latest' },
  { pattern: /^gpt-5-nano(-20\d{2}-\d{2}-\d{2})?$/, tags: ['聊天', '视觉'], group: 'gpt-latest' },
  { pattern: /^gpt-5-pro(-20\d{2}-\d{2}-\d{2})?$/, tags: ['聊天', '视觉', '推理'], group: 'gpt-latest' },
  { pattern: /^gpt-4\.1(-mini|-nano)?(-20\d{2}-\d{2}-\d{2})?$/, tags: ['聊天', '视觉'], group: 'gpt-latest' },
  { pattern: /^gpt-4\.1-mini(-20\d{2}-\d{2}-\d{2})?$/, tags: ['聊天'], group: 'gpt-latest' },
  { pattern: /^gpt-4\.1-nano(-20\d{2}-\d{2}-\d{2})?$/, tags: ['聊天', '视觉'], group: 'gpt-latest' },
  { pattern: /^gpt-4o$/, tags: ['聊天', '视觉'], group: 'gpt-latest' },
  { pattern: /^gpt-4o-mini(-20\d{2}-\d{2}-\d{2})?$/, tags: ['聊天'], group: 'gpt-latest' },
  { pattern: /^chat-latest$/, tags: ['聊天'], group: 'gpt-latest' },

  // ── GPT 经典模型 ──
  { pattern: /^gpt-4(-turbo)?(-20\d{2}-\d{2}-\d{2})?$/, tags: ['聊天'], group: 'gpt-classic' },
  { pattern: /^gpt-4o-20\d{2}-\d{2}-\d{2}$/, tags: ['聊天', '视觉'], group: 'gpt-classic' },
  { pattern: /^gpt-4o-mini-20\d{2}-\d{2}-\d{2}$/, tags: ['聊天'], group: 'gpt-classic' },
  { pattern: /^gpt-3\.5-turbo/, tags: ['聊天'], group: 'gpt-classic' },

  // ── 推理模型 ──
  { pattern: /^o4-mini(-20\d{2}-\d{2}-\d{2})?$/, tags: ['推理', '聊天', '视觉'], group: 'reasoning' },
  { pattern: /^o3(-mini)?(-20\d{2}-\d{2}-\d{2})?$/, tags: ['推理', '聊天', '视觉'], group: 'reasoning' },
  { pattern: /^o1(-pro)?(-20\d{2}-\d{2}-\d{2})?$/, tags: ['推理', '聊天'], group: 'reasoning' },
  { pattern: /^o1-pro(-20\d{2}-\d{2}-\d{2})?$/, tags: ['推理', '聊天', '视觉'], group: 'reasoning' },

  // ── Realtime ──
  { pattern: /^gpt-realtime/, tags: ['实时对话'], group: 'realtime' },

  // ── 音频 ──
  { pattern: /^gpt-audio/, tags: ['音频', '语音'], group: 'audio' },

  // ── 转写/TTS ──
  { pattern: /transcribe|tts/, tags: ['语音'], group: 'audio' },

  // ── 搜索 ──
  { pattern: /search/, tags: ['搜索'], group: 'search' },

  // ── Codex ──
  { pattern: /codex/, tags: ['代码'], group: 'codex' },
])

const SORTER = new UnifiedModelSorter()

export class OpenAiAdapter extends BaseOpenAiCompatibleAdapter {
  readonly providerName = 'openai'
  readonly displayName = 'OpenAI / ChatGPT'
  readonly defaultEndpoint = 'https://api.openai.com/v1/chat/completions'
  readonly modelListEndpoint = 'https://api.openai.com/v1/models'

  constructor() {
    super()
    // 修正 mini/nano 的视觉标签（它们没有视觉能力）
    this.fixMiniVisionTags()
  }

  private fixMiniVisionTags() {
    // Static override built into the classifier rules above
  }

  parseModelListResponse(data: any): ModelListItem[] {
    const models = data?.data || []
    if (!Array.isArray(models)) return []

    // 1. 分类
    const classified = CLASSIFIER.classifyList(models as Array<{ id: string }>)
    // 2. 排序
    return SORTER.sort(classified)
  }
}
