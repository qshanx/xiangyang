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
  class MarkdownIt {
    constructor(options?: MarkdownItOptions)
    inline: { ruler: { before(anchor: string, name: string, rule: (state: InlineState, silent: boolean) => boolean): void } }
    render(src: string, env?: Record<string, unknown>): string
    renderer: { rules: Record<string, ((tokens: Array<{ info: string; content: string; markup: string; map: [number, number] | null }>, index: number, options: MarkdownItOptions, env: { sourceLines?: string[]; streaming?: boolean }, self: unknown) => string) | undefined> }
  }
  export default MarkdownIt
}
