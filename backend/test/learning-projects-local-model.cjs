// Local-only model boundary stub. This does not assess answer quality or RAG.
const http = require('node:http')
http.createServer(async (req, res) => {
  let raw = ''; for await (const chunk of req) raw += chunk
  const input = JSON.parse(raw || '{}')
  const content = '这是独立本地验收回复。对话已保存，你可以切换项目后再回来继续。'
  if (input.stream) {
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    res.end(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\ndata: [DONE]\n\n`)
  } else {
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content } }], usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 } }))
  }
}).listen(55441, '127.0.0.1', () => console.log('Synthetic model boundary on 127.0.0.1:55441'))
