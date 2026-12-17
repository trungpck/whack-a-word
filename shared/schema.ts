import * as z from "zod";

const AudioStatus = z.enum(["ready", "generating", "missing", "error"] as const);
const AudioMode = z.enum(["auto", "record", "upload"] as const);
const Level = z.literal([1, 2, 3, 4, 5] as const);
const Topic = z.object({
  id: z.number().int(),
  name: z.string(),
  wordCount: z.number().int(),
  color: z.string().optional(),
  audioCount: z.number().int().optional()
 
})
export const TopicInput = z.object({
  name: z.string().trim().min(1, "Vui lòng nhập tên chủ đề").max(60, "Tên tối đa 60 ký tự"),
	color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Màu không hợp lệ"),
})
const Word = z.object({
  id: z.string(),
  word: z.string().trim().min(1, "Vui lòng nhập từ").max(100, "Từ tối đa 100 ký tự"),
  meaning: z.string().trim().min(1, "Vui lòng nhập nghĩa").max(200, "Nghĩa tối đa 200 ký tự"),
  topic_id: z.number().int().nullable(),
  topic_name: z.string().nullable(),
  level: z.literal([1, 2, 3, 4, 5] as const),
  audio_status: z.enum(["ready", "generating", "missing", "error"] as const),
  audio_source: z.enum(["tts", "recorded", "uploaded"] as const),
  audio_path: z.string().nullable(),
  image_path: z.string().nullable(),
  created_at: z.number()
})

export const TOPIC_COLORS = [
  { name: "Xanh lá", value: "#2e9b3e" },
  { name: "Cam", value: "#e8892b" },
  { name: "Xanh dương", value: "#3b82d6" },
  { name: "Tím", value: "#8b5cf6" },
  { name: "Hồng", value: "#e0558a" },
  { name: "Vàng", value: "#d4a20a" },
] as const;


const NewWordPayload = z.object({
  word: z.string().trim().min(1, "Vui lòng nhập từ").max(100, "Từ tối đa 100 ký tự"),
  meaning: z.string().trim().min(1, "Vui lòng nhập nghĩa").max(200, "Nghĩa tối đa 200 ký tự"),
  topic: z.string(),
  topicId: z.number().int().positive(),
  level: Level,
  audioStatus: AudioStatus,
  audioSource: z.enum(["tts", "recorded", "uploaded"] as const),
  audioUrl: z.string(),
  imageUrl: z.string()
})
const UpdateWord = z.object({
  id: z.string(),
  word: NewWordPayload.shape.word,
  meaning: NewWordPayload.shape.meaning,
  topicId: NewWordPayload.shape.topicId,
  level: Level,
  audioStatus: AudioStatus,
  audioSource: NewWordPayload.shape.audioSource,
  audioPath: z.string(),
  imagePath: z.string(),
});

const LetterKind = z.enum(["any", "vowel", "consonant"] as const);
const DefaultMode = z.enum(["random", "manual"] as const);
const SetOptions = z.object({
  defaultMode: DefaultMode,
  letterKind: LetterKind,
  skipFirst: z.boolean(),
});
const QuestionItem = z.object({
  key: z.string(),
  wordId: z.string(),
  word: z.string(),
  meaning: z.string().nullable(), 
  topic_name: z.string().nullable(),
  image_path: z.string().nullable().optional(),
  /** null = ngẫu nhiên mỗi lần chơi; số = vị trí cố định (0-based). */
  missingIndex: z.number().int().nullable(),
  /** null = tự sinh lúc chơi. */
  distractors: z.array(z.string()).nullable(),
});

const QuestionSet = z.object({
  id: z.number().int().nullable(),
  name: z.string().trim().min(1, "Vui lòng nhập tên bộ câu hỏi").max(100, "Tên tối đa 100 ký tự"),
  options: SetOptions,
  items: z.array(QuestionItem),
});

export const DEFAULT_OPTIONS: SetOptionsType = {
  defaultMode: "random",
  letterKind: "any",
  skipFirst: false,
};

export const WordFilter = z.object({
  topicId: z.number().int().nullable(),
  level: z.number().int().nullable(),
  q: z.string(),
});

export const VOWELS = new Set("aeiou");
export const ALPHABET = "abcdefghijklmnopqrstuvwxyz";
export interface QuestionSetApi {
  listSets(): Promise<QuestionSetSummaryType[]>;
  listTopics(): Promise<TopicType[]>;
  listWords(filter: {
    topicId: number | null;
    level: number | null;
    q: string;
  }): Promise<WordType[]>;
  loadSet(id: number): Promise<QuestionSetType | null>;
  saveSet(set: QuestionSetType): Promise<number>; // trả về id
  deleteSet(id: number): Promise<void>;
}


export type SortKey = "word" | "meaning" | "topic" | "level"
export type SortState = { key: SortKey; dir: "asc" | "desc" }

export type TopicType = z.infer<typeof Topic>;
export type TopicInputType = z.infer<typeof TopicInput>;
export type WordType = z.infer<typeof Word>;
export type AudioStatusType = z.infer<typeof AudioStatus>;
export type AudioModeType = z.infer<typeof AudioMode>;
export type LevelType = z.infer<typeof Level>;
export type NewWordPayloadType = z.infer<typeof NewWordPayload>;
export type UpdateWordType = z.infer<typeof UpdateWord>;
export type LetterKindType = z.infer<typeof LetterKind>;
export type DefaultModeType = z.infer<typeof DefaultMode>;
export type SetOptionsType = z.infer<typeof SetOptions>;
export type QuestionItemType = z.infer<typeof QuestionItem>;
export type QuestionSetType = z.infer<typeof QuestionSet>;
export type QuestionSetSummaryType = {
  id: number;
  name: string;
  itemCount: number;
};
export type WordFilterType = z.infer<typeof WordFilter>;
