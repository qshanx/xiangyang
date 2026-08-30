import { LearningCoreError } from '../public/v1/errors'

export type HundredthPointAmount = { minorUnits: string; scale: 2 }
export type CountCoverageRatio = { numeratorCount: number; denominatorCount: number; decimal: string | null }
export type LearnerScoreRatio = { earned: HundredthPointAmount; maximum: HundredthPointAmount; decimal: string }

const MAX_MINOR_UNITS = 999_999_999_999n
const DECIMAL_SCALE = 1_000_000n

/** Private, deterministic decimal policy for #112's safe result DTOs. */
export class WholePaperResultAmountPolicy {
  amount(minorUnits: bigint): HundredthPointAmount {
    if (minorUnits < 0n || minorUnits > MAX_MINOR_UNITS) this.invalid()
    return { minorUnits: minorUnits.toString(), scale: 2 }
  }

  score(earned: HundredthPointAmount, maximum: HundredthPointAmount): LearnerScoreRatio {
    const earnedMinorUnits = this.readAmount(earned)
    const maximumMinorUnits = this.readAmount(maximum)
    if (maximumMinorUnits === 0n || earnedMinorUnits > maximumMinorUnits) this.invalid()
    return { earned, maximum, decimal: this.ratio(earnedMinorUnits, maximumMinorUnits) }
  }

  coverage(numeratorCount: number, denominatorCount: number): CountCoverageRatio {
    if (!this.isCount(numeratorCount) || !this.isCount(denominatorCount) || numeratorCount > denominatorCount) this.invalid()
    return {
      numeratorCount,
      denominatorCount,
      decimal: denominatorCount === 0 ? null : this.ratio(BigInt(numeratorCount), BigInt(denominatorCount)),
    }
  }

  sum(values: readonly HundredthPointAmount[]): HundredthPointAmount {
    if (!Array.isArray(values)) this.invalid()
    let total = 0n
    for (const value of values) {
      total += this.readAmount(value)
      if (total > MAX_MINOR_UNITS) this.invalid()
    }
    return this.amount(total)
  }

  private readAmount(value: HundredthPointAmount): bigint {
    if (!value || value.scale !== 2 || typeof value.minorUnits !== 'string' || !/^(0|[1-9]\d{0,11})$/.test(value.minorUnits)) this.invalid()
    const minorUnits = BigInt(value.minorUnits)
    if (minorUnits > MAX_MINOR_UNITS) this.invalid()
    return minorUnits
  }

  private ratio(numerator: bigint, denominator: bigint): string {
    const rounded = (numerator * DECIMAL_SCALE * 2n + denominator) / (denominator * 2n)
    return `${rounded / DECIMAL_SCALE}.${(rounded % DECIMAL_SCALE).toString().padStart(6, '0')}`
  }

  private isCount(value: unknown): value is number {
    return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
  }

  private invalid(): never {
    throw new LearningCoreError('dependency_unavailable', '整卷结果分值输入不一致')
  }
}
