/** Keeps the one-repair rule in one place while callers retain teaching rules. */
export async function repairWrongQuestionTeachingResponse<T>(
  initial: () => Promise<T> | T,
  shouldRepair: (value: T) => boolean,
  repair: (value: T) => Promise<T> | T,
): Promise<T> {
  const value = await initial()
  return shouldRepair(value) ? repair(value) : value
}

export async function repairWrongQuestionTeachingJson<T>(
  initial: () => Promise<T> | T,
  shouldRepair: (error: unknown) => boolean,
  repair: (error: unknown) => Promise<T> | T,
): Promise<T> {
  try {
    return await initial()
  } catch (error) {
    if (!shouldRepair(error)) throw error
    return repair(error)
  }
}
