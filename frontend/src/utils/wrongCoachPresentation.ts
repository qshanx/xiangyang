import MarkdownIt from 'markdown-it'

type BlockToken = {type:string;level:number;map:[number,number]|null}
const parser = new MarkdownIt({ html: false }) as unknown as {parse(source:string,env:object):BlockToken[]}

/** Presentation only: flow prose within a section, without changing stored teaching text. */
export function flowingCoachText(source: string): string {
  const inlineMath = source.split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/g).map((part,index) => {
    if (index % 2) return part
    return part.replace(/\$\$\s*([^$\n]{1,100})\s*\$\$|\\\[\s*([^\n]{1,100}?)\s*\\\]/g,
      (match,dollars,brackets) => {
        const formula=(dollars||brackets).trim()
        return /\\(?:begin|end)|\\\\/.test(formula) ? match : `$${formula}$`
      })
  }).join('')
  const lines=inlineMath.split('\n')
  const paragraphs=parser.parse(inlineMath,{}).filter((t:{type:string;level:number;map:[number,number]|null})=>t.type==='paragraph_open'&&t.level===0&&t.map).map(t=>t.map!)
  const changes:Array<{start:number;end:number;text:string}>=[]
  for(const [start,end] of paragraphs){
    const text=lines.slice(start,end).join(' ').trim()
    // Keep plain A/B option rows and genuine multiline math separate.
    if (/^(?:[A-H][.、．)]\s|\$\$|\\\[)/.test(text)||/\\(?:begin|end)|\\\\/.test(text))continue
    const previous=changes.at(-1)
    if(previous&&lines.slice(previous.end,start).every(line=>!line.trim())){
      previous.end=end;previous.text+=' '+text
    }else changes.push({start,end,text})
  }
  for(const change of changes.reverse())lines.splice(change.start,change.end-change.start,change.text)
  return lines.join('\n')
}
