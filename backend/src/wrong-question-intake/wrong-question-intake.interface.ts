export type WrongQuestionImage = { path: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp'; fileName: string }

export type WrongQuestionRecognition = {
  recognized: unknown
  warnings: string[]
  mode: 'vision_ai' | 'local_ocr'
}

/** The only seam used by student upload. It owns recognition strategy and temporary-file cleanup. */
export interface WrongQuestionIntake {
  recognize(input: { learnerRef: string; image: WrongQuestionImage }): Promise<WrongQuestionRecognition>
}

export const WRONG_QUESTION_INTAKE = Symbol('WRONG_QUESTION_INTAKE')
