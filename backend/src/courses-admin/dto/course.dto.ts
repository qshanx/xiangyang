import { IsString, IsOptional, IsInt, IsNumber, MinLength, MaxLength, IsIn, IsArray, IsNotEmpty } from 'class-validator'

const TEMPLATE_TYPES = ['whole_book', 'unit_course', 'topic_course', 'custom']

export class CreateCourseDto {
  @IsString() @MinLength(1) @MaxLength(200)
  name!: string

  @IsOptional() @IsString() @IsIn(TEMPLATE_TYPES)
  templateType?: string

  @IsOptional() @IsString()
  description?: string

  @IsInt()
  gradeId!: number

  @IsInt()
  subjectId!: number

  @IsOptional() @IsInt()
  textbookId?: number

  @IsOptional() @IsInt()
  status?: number

  @IsOptional() @IsInt()
  sortOrder?: number

  // Phase 4: AI 配置
  @IsOptional() @IsInt()
  defaultKnowledgeBaseId?: number

  @IsOptional() @IsInt()
  defaultPromptId?: number

  @IsOptional() @IsInt()
  defaultAiModelId?: number

  @IsOptional() @IsString()
  defaultPracticeStrategy?: string

  @IsOptional() @IsString()
  defaultExamStrategy?: string
}

export class BootstrapGrade8MathCourseDto {
  @IsInt()
  knowledgeBaseId!: number

  @IsString() @MinLength(1) @MaxLength(200)
  courseName!: string
}

export class BootstrapGrade3MathCourseDto {
  @IsInt()
  knowledgeBaseId!: number

  @IsString() @MinLength(1) @MaxLength(200)
  courseName!: string
}

export class ImportCurriculumQuestionBankDto {
  sourceBundleRef!: string
  schemaVersion!: number
  questions!: unknown[]
  unresolved?: unknown[]
}

export class BootstrapVerifiedTextbookCourseDto {
  @IsInt()
  knowledgeBaseId!: number

  @IsString() @MinLength(1) @MaxLength(200)
  courseName!: string
}

export class UpdateCourseDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(200)
  name?: string

  @IsOptional() @IsString() @IsIn(TEMPLATE_TYPES)
  templateType?: string

  @IsOptional() @IsString()
  description?: string

  @IsOptional() @IsInt()
  gradeId?: number

  @IsOptional() @IsInt()
  subjectId?: number

  @IsOptional() @IsInt()
  textbookId?: number

  @IsOptional() @IsInt()
  status?: number

  // Phase 4: AI 配置
  @IsOptional() @IsInt()
  defaultKnowledgeBaseId?: number

  @IsOptional() @IsInt()
  defaultPromptId?: number

  @IsOptional() @IsInt()
  defaultAiModelId?: number

  @IsOptional() @IsString()
  defaultPracticeStrategy?: string

  @IsOptional() @IsString()
  defaultExamStrategy?: string
}

export class UpdateCourseAiConfigDto {
  @IsOptional() @IsInt()
  defaultKnowledgeBaseId?: number | null

  @IsOptional() @IsInt()
  defaultPromptId?: number | null

  @IsOptional() @IsInt()
  defaultAiModelId?: number | null

  @IsOptional() @IsString()
  defaultPracticeStrategy?: string | null

  @IsOptional() @IsString()
  defaultExamStrategy?: string | null
}

export class CreateChapterDto {
  @IsInt()
  courseId!: number

  @IsOptional() @IsInt()
  parentId?: number

  @IsString() @MinLength(1) @MaxLength(200)
  title!: string

  @IsOptional() @IsString()
  content?: string

  @IsString()
  type!: string // unit / lesson

  @IsOptional() @IsInt()
  sortOrder?: number

  @IsOptional() @IsInt()
  durationMinutes?: number
}

export class UpdateChapterDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(200)
  title?: string

  @IsOptional() @IsString()
  content?: string

  @IsOptional() @IsInt()
  sortOrder?: number

  @IsOptional() @IsInt()
  durationMinutes?: number
}

export class UpdateCourseStatusDto {
  @IsInt()
  status!: number
}

export class CreateKnowledgePointDto {
  @IsInt()
  chapterId!: number

  @IsString() @MinLength(1) @MaxLength(200)
  name!: string

  @IsOptional() @IsString()
  description?: string

  @IsOptional() @IsInt()
  difficulty?: number

  @IsOptional() @IsInt()
  sortOrder?: number
}

export class UpdateKnowledgePointDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(200)
  name?: string

  @IsOptional() @IsString()
  description?: string

  @IsOptional() @IsInt()
  difficulty?: number

  @IsOptional() @IsInt()
  sortOrder?: number
}

export class CreateCourseContentBindingDto {
  @IsInt()
  lessonId!: number

  @IsString() @MinLength(1) @MaxLength(120)
  documentVersionRef!: string

  @IsOptional() @IsString() @MinLength(1) @MaxLength(180)
  outlineVersionRef?: string

  @IsOptional() @IsString() @MinLength(1) @MaxLength(220)
  sectionVersionRef?: string
}

export class ReplaceCourseContentBindingDto extends CreateCourseContentBindingDto {
  @IsString() @MinLength(1) @MaxLength(500)
  reason!: string
}

export class RetireCourseContentBindingDto {
  @IsString() @MinLength(1) @MaxLength(500)
  reason!: string
}

export class ReassignKnowledgePointLessonDto {
  @IsInt()
  lessonId!: number

  @IsString()
  expectedUpdatedAt!: string

  @IsString() @MinLength(1) @MaxLength(500)
  reason!: string
}

// ─── Sprint 2.1: AI 教学方案 ───
export class UpdateAiPlanDto {
  @IsOptional() @IsString()
  teachingGoals?: string | null

  @IsOptional() @IsString()
  teachingFocus?: string | null

  @IsOptional() @IsString()
  teachingDifficulties?: string | null

  @IsOptional() @IsInt()
  suggestedHours?: number | null

  @IsOptional() @IsInt()
  suggestedWeeks?: number | null

  @IsOptional() @IsString()
  suggestedLearningPath?: string | null

  @IsOptional() @IsInt()
  suggestedPracticeCount?: number | null

  @IsOptional() @IsInt()
  suggestedExamCount?: number | null

  @IsOptional() @IsNumber()
  estimatedStudyHours?: number | null

  @IsOptional() @IsString()
  difficultyLevel?: string | null
}

export class ApplyAiStructureDto {
  @IsString()
  @IsIn(['append', 'replace'])
  mode!: string
}

// ─── Sprint 2.2: AI 一键生成 ───
export class AiGenerateTemplateDto {
  @IsString() @MinLength(2) @MaxLength(200)
  name!: string

  @IsInt()
  gradeId!: number

  @IsInt()
  subjectId!: number

  @IsOptional() @IsInt()
  textbookId?: number

  @IsOptional() @IsInt()
  knowledgeBaseId?: number

  @IsOptional() @IsInt()
  promptId?: number

  @IsOptional() @IsInt()
  aiModelId?: number

  @IsOptional() @IsString()
  templateType?: string
}

export class AiSaveTemplateDto {
  @IsString() @MinLength(2) @MaxLength(200)
  name!: string

  @IsOptional() @IsString()
  description?: string

  @IsOptional() @IsString()
  templateType?: string

  @IsInt()
  gradeId!: number

  @IsInt()
  subjectId!: number

  @IsOptional() @IsInt()
  textbookId?: number

  @IsOptional() @IsInt()
  knowledgeBaseId?: number

  @IsOptional() @IsInt()
  promptId?: number

  @IsOptional() @IsInt()
  aiModelId?: number

  @IsOptional() @IsString()
  teachingGoals?: string

  @IsOptional() @IsString()
  teachingFocus?: string

  @IsOptional() @IsString()
  teachingDifficulties?: string

  @IsOptional() @IsInt()
  suggestedHours?: number

  @IsOptional() @IsInt()
  suggestedWeeks?: number

  @IsOptional() @IsString()
  suggestedLearningPath?: string

  @IsOptional() @IsInt()
  suggestedPracticeCount?: number

  @IsOptional() @IsInt()
  suggestedExamCount?: number

  @IsOptional() @IsNumber()
  estimatedStudyHours?: number

  @IsOptional() @IsString()
  difficultyLevel?: string

  @IsOptional() @IsString()
  defaultPracticeStrategy?: string

  @IsOptional() @IsString()
  defaultExamStrategy?: string

  @IsArray()
  chapters!: {
    title: string
    suggestedHours?: number
    lessons: {
      title: string
      suggestedMinutes?: number
      learningGoal?: string
      knowledgePoints: string[]
    }[]
  }[]

  @IsOptional() @IsString()
  aiGeneratedPlanJson?: string

  @IsOptional() @IsString()
  aiConfigSuggestion?: string

  @IsOptional() @IsInt()
  courseTypePromptId?: number

  @IsOptional() @IsInt()
  subjectPromptId?: number

  @IsOptional() @IsInt()
  outputFormatPromptId?: number

  @IsOptional() @IsString()
  promptVersion?: string
}

/// 保存课时完整内容 V2 — 含11板块 + 练习题入库
export class SaveLessonContentV2Dto {
  @IsNotEmpty()
  content!: {
    introduction: string
    learningGoals: string[]
    knowledgePoints: { title: string; content: string }[]
    examples: { title: string; content: string; analysis: string }[]
    aiInteraction: { question: string; guidance: string }
    classExercises: {
      id: number; title: string; type: string; content: string
      options?: { label: string; content: string }[]
      answer: string; analysis: string; difficulty: number
    }[]
    homeworkQuestions: {
      id: number; title: string; type: string; content: string
      options?: { label: string; content: string }[]
      answer: string; analysis: string; difficulty: number
    }[]
    summary: string
    nextLessonGuide: string
  }
}

/// 更新课时单个板块
export class UpdateLessonSectionDto {
  @IsString()
  section!: string  // introduction / learningGoals / knowledgePoints / examples / aiInteraction / classExercises / homeworkQuestions / summary / nextLessonGuide

  @IsNotEmpty()
  data!: any
}
