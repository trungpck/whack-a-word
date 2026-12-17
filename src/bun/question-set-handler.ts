import type { QuestionSetType, WordFilterType } from "shared/schema";
import type WordDatabase from "../database/index";

export const questionSetHandler = (database: WordDatabase) => ({
  listQuestionSets: () => database.listQuestionSets(),
  listQuestionSetWords: (filter: WordFilterType) => database.listWords(filter),
  loadQuestionSet: ({ id }: { id: number }) => database.loadQuestionSet(id),
  saveQuestionSet: (set: QuestionSetType) => database.saveQuestionSet(set),
  deleteQuestionSet: ({ id }: { id: number }) => database.deleteQuestionSet(id),
});
