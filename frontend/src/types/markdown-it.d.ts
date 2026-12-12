declare module 'markdown-it' {
  interface MarkdownItOptions {
    html?: boolean
    linkify?: boolean
    breaks?: boolean
  }
  interface InlineState {
    src: string
    pos: number
    posMax: number
    env?: Record<string, unknown>
    push(type: string, tag: string, nesting: -1 | 0 | 1): { content: string }
  }
  interface CoreToken {
    type: string
    map: [number, number] | null
    info: string
    markup: string
    level: number
    content: string
    children: CoreToken[] | null
  }
  interface CoreState {
    env?: Record<string, unknown>
    tokens: CoreToken[]
    Token: new (type: string, tag: string, nesting: -1 | 0 | 1) => CoreToken
  }
  class MarkdownIt {
    constructor(options?: MarkdownItOptions)
    inline: { ruler: { before(anchor: string, name: string, rule: (state: InlineState, silent: boolean) => boolean): void } }
    core: { ruler: { after(anchor: string, name: string, rule: (state: CoreState) => void): void } }
    render(src: string, env?: Record<string, unknown>): string
    parse(src: string, env: Record<string, unknown>): CoreToken[]
    options: MarkdownItOptions
    utils: { escapeHtml(text: string): string }
    renderer: {
      render(tokens: CoreToken[], options: MarkdownItOptions, env: Record<string, unknown>): string
      rules: Record<string, ((tokens: Array<{ info: string; content: string; markup: string; map: [number, number] | null }>, index: number, options: MarkdownItOptions, env: { sourceLines?: string[]; streaming?: boolean }, self: unknown) => string) | undefined>
    }
  }
  export default MarkdownIt
}
