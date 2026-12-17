import type { TopicInputType } from "shared/schema";
import { wordDatabase } from "./index";

export const topicHandler = () => {
  return {
    createTopic: ({ name, color }: TopicInputType) => wordDatabase.createTopic({ name, color }),
    getTopics: () => wordDatabase.getTopics(),
    getWords: () => wordDatabase.getWords(),
    createWord: (input: {
      word: string;
      meaning: string;
      topicId: number;
      level: 1 | 2 | 3 | 4 | 5;
      audioStatus: "ready" | "generating" | "missing" | "error";
      audioSource: "tts" | "recorded" | "uploaded";
      audioPath: string;
      imagePath: string;
    }) => wordDatabase.createWord(input),
    deleteWords: ({ ids }: { ids: string[] }) => wordDatabase.deleteWords(ids),
    updateWordAudioStatus: ({
      id,
      audioStatus,
    }: {
      id: string;
      audioStatus: "ready" | "generating" | "missing" | "error";
    }) => wordDatabase.updateWordAudioStatus(id, audioStatus),
    updateWordsAudioStatus: ({
      ids,
      audioStatus,
    }: {
      ids: string[];
      audioStatus: "ready" | "generating" | "missing" | "error";
    }) => wordDatabase.updateWordsAudioStatus(ids, audioStatus),
    updateTopics: ({ id, input }: { id: number; input: TopicInputType }) =>
      wordDatabase.updateTopics(id, input),
    deleteTopic: ({ id, moveToId }: { id: number; moveToId: number | null }) =>
      wordDatabase.deleteTopic(id, moveToId),
  }
};

