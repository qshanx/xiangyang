import { ClassReviewAutomationEligibilityPager, type ClassReviewAutomationEligibility } from '../../implementation/class-review-automation-eligibility-source'

/** Test-only mirror of the private eligibility projection; it deliberately accepts no roster data. */
export class InMemoryClassReviewAutomationEligibilitySource extends ClassReviewAutomationEligibilityPager {
  constructor(private readonly entries: Array<Omit<ClassReviewAutomationEligibility, 'sourceVersion'>>) { super() }
  protected async eligibleClasses() { return structuredClone(this.entries) }
}
