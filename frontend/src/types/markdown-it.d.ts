declare module 'markdown-it' {
  interface MarkdownItOptions {
    html?: boolean
    linkify?: boolean
    breaks?: boolean
  }
  class MarkdownIt {
    constructor(options?: MarkdownItOptions)
    render(src: string, env?: Record<string, unknown>): string
    renderer: { rules: Record<string, ((tokens: Array<{ info: string; content: string; markup: string; map: [number, number] | null }>, index: number, options: MarkdownItOptions, env: { sourceLines?: string[]; streaming?: boolean }, self: unknown) => string) | undefined> }
  }
  export default MarkdownIt
}
