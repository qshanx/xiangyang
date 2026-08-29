import type { PrismaClient } from '@prisma/client'
import type { GuardianGuidanceCache, GuardianGuidanceCacheEntry } from '../../implementation/guardian-guidance-cache'

export class PrismaGuardianGuidanceCache implements GuardianGuidanceCache {
  constructor(private readonly prisma: PrismaClient) {}

  async find(query: Pick<GuardianGuidanceCacheEntry, 'guardianId' | 'learnerId' | 'inputVersion'>): Promise<GuardianGuidanceCacheEntry | null> {
    return this.prisma.guardianGuidanceCache.findUnique({
      where: { guardianId_learnerId_inputVersion: query },
      select: {
        guardianId: true,
        learnerId: true,
        inputVersion: true,
        focus: true,
        supportAction: true,
        communicationScript: true,
      },
    })
  }

  async save(entry: GuardianGuidanceCacheEntry): Promise<GuardianGuidanceCacheEntry> {
    return this.prisma.guardianGuidanceCache.create({ data: entry })
  }
}
