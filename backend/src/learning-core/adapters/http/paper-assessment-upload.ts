import { createHash, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync } from 'node:fs'
import { readFile, unlink } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { diskStorage } from 'multer'

const directory = join(process.cwd(), '.private/paper-assessments')
if (!existsSync(directory)) mkdirSync(directory, { recursive: true })
const mimeTypes = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])

export const paperAssessmentUploadOptions = {
  storage: diskStorage({ destination: directory, filename: (_req, file, callback) => callback(null, `${randomUUID()}${extname(file.originalname)}`) }),
  fileFilter: (_req: any, file: Express.Multer.File, callback: (error: Error | null, accept: boolean) => void) => callback(null, mimeTypes.has(file.mimetype)),
  limits: { files: 1, fileSize: 10 * 1024 * 1024 },
}

/** Student multipart files may exist only briefly beneath the owner-controlled ingress root. */
export const paperAssessmentStudentUploadOptions = {
  storage: diskStorage({
    destination: (_req, _file, callback) => {
      const ingressRoot = process.env.LEARNING_ASSET_INGRESS_ROOT
      callback(ingressRoot ? null : new Error('LEARNING_ASSET_INGRESS_ROOT is required'), ingressRoot || '')
    },
    filename: (_req, file, callback) => callback(null, `${randomUUID()}${extname(file.originalname)}`),
  }),
  fileFilter: (_req: any, file: Express.Multer.File, callback: (error: Error | null, accept: boolean) => void) => callback(null, mimeTypes.has(file.mimetype)),
  limits: { files: 1, fileSize: 10 * 1024 * 1024 },
}

export async function paperAssessmentContentHash(file: Express.Multer.File): Promise<string> {
  try {
    const bytes = file.buffer || await readFile(file.path)
    return createHash('sha256').update(bytes).digest('hex')
  } catch (error) {
    if (file.path) await unlink(file.path).catch(() => undefined)
    throw error
  }
}
