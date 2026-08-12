declare module 'markdown-it' {
  interface MarkdownItOptions {
    html?: boolean
    linkify?: boolean
    breaks?: boolean
  }
  class MarkdownIt {
    constructor(options?: MarkdownItOptions)
    render(src: string): string
  }
  export default MarkdownIt
}
