// RPC type definitions for main process <-> webview communication
// This file defines the contract for typed RPC between Electrobun main and webview

import type { RPCSchema } from "electrobun";
import type {
	QuestionSetType,
	QuestionSetSummaryType,
	TopicInputType,
	TopicType,
	UpdateWordType,
	WordFilterType,
	WordType,
} from "./schema";
import type {
	Settings,
	SettingsPatch,
} from "./settings";

export type MainRPC = {
	bun: RPCSchema<{
		requests: {
			ping: {
				params: Record<string, never>;
				response: string;
			};
			getGreeting: {
				params: Record<string, never>;
				response: string;
			};
			createTopic: {
				params: TopicInputType;
				response: TopicType;
			};
			getTopics: {
				params: Record<string, never>;
				response: TopicType[];
			};
			getWords: {
				params: Record<string, never>;
				response: WordType[];
			};
			listQuestionSetWords: {
				params: WordFilterType;
				response: WordType[];
			};
			listQuestionSets: {
				params: Record<string, never>;
				response: QuestionSetSummaryType[];
			};
			loadQuestionSet: {
				params: { id: number };
				response: QuestionSetType | null;
			};
			saveQuestionSet: {
				params: QuestionSetType;
				response: number;
			};
			deleteQuestionSet: {
				params: { id: number };
				response: void;
			};
			createWord: {
				params: {
					word: string;
					meaning: string;
					topicId: number;
					level: 1 | 2 | 3 | 4 | 5;
					audioStatus: "ready" | "generating" | "missing" | "error";
					audioSource: "tts" | "recorded" | "uploaded";
					audioPath: string;
					imagePath: string;
				};
				response: WordType;
			};
			updateWord: {
				params: UpdateWordType;
				response: WordType;
			};
			deleteWords: {
				params: { ids: string[] };
				response: void;
			};
			updateWordAudioStatus: {
				params: {
					id: string;
					audioStatus: "ready" | "generating" | "missing" | "error";
				};
				response: void;
			};
			updateWordsAudioStatus: {
				params: {
					ids: string[];
					audioStatus: "ready" | "generating" | "missing" | "error";
				};
				response: void;
			};
			updateTopics: {
				params:  {id: number; input: TopicInputType };
				response: void;
			};
			deleteTopic: {
				params: { id: number; moveToId: number | null };
				response: void;
			};
			saveExcelTemplate: {
				params: { topics: string[] };
				response: { filePath: string };
			};
			getSettings: {
				params: Record<string, never>;
				response: Settings;
			};
			saveSettings: {
				params: SettingsPatch;
				response: Settings;
			};
			resetSettings: {
				params: Record<string, never>;
				response: Settings;
			};
		};
		messages: {
			log: { msg: string };
		};

		// Add new type schema here
	}>;
	webview: RPCSchema<{
		requests: Record<string, never>;
		messages: Record<string, never>;
	}>;
};
