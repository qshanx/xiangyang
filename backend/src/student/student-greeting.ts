const STUDENT_GREETING_PATTERN =
  /^(?:你好|您好|嗨|哈喽|哈啰|老师好|seven老师好|hi|hello|hey)$/i

export function isStudentGreeting(input: string): boolean {
  const normalized = (input || '')
    .trim()
    .replace(/[！!。.?？~～]+$/g, '')
    .trim()

  return STUDENT_GREETING_PATTERN.test(normalized)
}

export function buildStudentGreetingReply(): string {
  return '你好！我是Seven老师。你可以问我当前教材里的知识点、课文内容或练习题，我会结合已选择的课程资料帮助你。'
}
