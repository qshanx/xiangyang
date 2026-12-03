const stageNames: Record<string, string> = {
  uploaded: '已上传', parsed: '已识别', chunked: '已分页分块', embedded: '已建向量', verified: '已核验', published: '已发布',
  queued: '等待处理', recognizing: '识别中', validating: '结构校验中', quality_review: '模型复核中', embedding: '向量化中',
  retrieval_validation: '检索验收中', deduplicated: '已复用', failed: '处理失败',
}
export function textbookStageLabel(job?: { status?: string; stage?: string; result?: { knowledgeBasePublished?: boolean } } | null) {
  if (!job) return '无加工记录'
  if (job.stage === 'published' && job.result?.knowledgeBasePublished === false) return '版本已就绪，教材库尚未发布或启用'
  const label = stageNames[job.stage ?? ''] ?? '未登记阶段'
  return job.status === 'failed' && job.stage !== 'failed' ? label + '（失败）' : label
}
