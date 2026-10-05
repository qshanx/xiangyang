import MarkdownIt from 'markdown-it'

type BlockToken = {type:string;level:number;map:[number,number]|null}
const parser = new MarkdownIt({ html: false }) as unknown as {parse(source:string,env:object):BlockToken[]}

/** Presentation only: preserve authored line breaks and formulas while separating teaching steps, without changing stored teaching text. */
export function flowingCoachText(source: string): string {
  const lines=source.split('\n')
  const paragraphs=parser.parse(source,{}).filter((t:{type:string;level:number;map:[number,number]|null})=>t.type==='paragraph_open'&&t.level===0&&t.map).map(t=>t.map!)
  const changes:Array<{start:number;end:number;text:string}>=[]
  for(const [start,end] of paragraphs){
    const text=lines.slice(start,end).join('\n').trim()
    // Keep plain A/B option rows and genuine multiline math separate.
    if (/^(?:[A-H][.、．)]\s|\$\$|\\\[)/.test(text)||/\\(?:begin|end)|\\\\/.test(text))continue
    // A paragraph boundary carries teaching structure; never merge across it.
    // Models sometimes emit consecutive Chinese step labels within one paragraph.
    const steps=text.replace(/(^|\s+)(\*\*)?(第[一二三四五六七八九十百\d]+步[：:])/g,
      (_match,prefix,bold,label)=>`${prefix?'\n\n':''}${bold?'**'+label:'**'+label.slice(0,-1)+'**'+label.slice(-1)}`)
    changes.push({start,end,text:steps})
  }
  for(const change of changes.reverse())lines.splice(change.start,change.end-change.start,change.text)
  return lines.join('\n')
}
