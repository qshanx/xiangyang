export interface WrongQuestionNotebookOwner {
  assign(userId: number, wrongQuestionIds: number[], notebookId: number): Promise<{ id: number; name: string; count: number }>
}
