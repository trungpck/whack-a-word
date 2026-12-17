// Shared by the Bun process and UI, including gameplay settings.

export type Difficulty = "easy" | "normal" | "hard" | "custom";
export type LetterSize = "md" | "lg" | "xl";
export type Theme = "light" | "dark" | "colorful";
export type PinResult = "ok" | "wrong" | "locked";

/** 1. Luật chơi mặc định */
export interface GameRules {
  difficulty: Difficulty; // tự suy ra từ mice + secondsPerQuestion
  holes: number; // số hố
  mice: number; // số chuột mỗi lượt
  secondsPerQuestion: number;
  questionsPerRound: number; // số câu mỗi lượt chơi
  shuffleQuestions: boolean;
  lives: number; // 0 = không giới hạn
  wrongPenalty: boolean; // đập sai bị trừ điểm
}

/** 2. Âm thanh */
export interface AudioSettings {
  speakWord: boolean;
  speechRate: number; // 0.6 – 1.2
  volume: number; // 0 – 1
  sfx: boolean;
  music: boolean;
  voice: string; // tên giọng Piper; "" = mặc định
}

/** 3. Giao diện cho trẻ */
export interface DisplaySettings {
  letterSize: LetterSize;
  showMeaning: boolean;
  showImage: boolean;
  showReplayButton: boolean;
  theme: Theme;
  reduceMotion: boolean;
}

/** 4. Quản trị (mã PIN được lưu riêng, dạng hash, không nằm ở đây) */
export interface SecuritySettings {
  pinEnabled: boolean; // chỉ đọc: suy ra từ việc đã có PIN hay chưa
  schoolName: string; // in lên báo cáo PDF
  askStudentOnStart: boolean; // hỏi chọn học sinh khi vào chơi
}

export interface Settings {
  game: GameRules;
  audio: AudioSettings;
  display: DisplaySettings;
  security: SecuritySettings;
}

export type SettingsPatch = { [K in keyof Settings]?: Partial<Settings[K]> };

export interface AudioStatus {
  total: number;
  done: number;
  pending: number;
  error: number;
  running: boolean;
}

export const DIFFICULTY_PRESETS = {
  easy: { mice: 2, secondsPerQuestion: 8 },
  normal: { mice: 2, secondsPerQuestion: 5 },
  hard: { mice: 3, secondsPerQuestion: 3 },
} as const;

export const DEFAULT_SETTINGS: Settings = {
  game: {
    difficulty: "normal", holes: 6, mice: 2, secondsPerQuestion: 5,
    questionsPerRound: 10, shuffleQuestions: true, lives: 0, wrongPenalty: false,
  },
  audio: { speakWord: true, speechRate: 1, volume: 0.8, sfx: true, music: false, voice: "" },
  display: {
    letterSize: "lg", showMeaning: true, showImage: true, showReplayButton: true,
    theme: "light", reduceMotion: false,
  },
  security: { pinEnabled: false, schoolName: "", askStudentOnStart: true },
};

/* ---------- Chuẩn hóa (chặn giá trị sai, điền giá trị thiếu) ---------- */

const num = (v: unknown, lo: number, hi: number, fallback: number) => {
  const x = Number(v);
  return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : fallback;
};
const bool = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);
const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(v as T) ? (v as T) : fallback;

export function normalizeSettings(raw: any = {}): Settings {
  const d = DEFAULT_SETTINGS;
  const g = raw?.game ?? {}, a = raw?.audio ?? {}, p = raw?.display ?? {}, s = raw?.security ?? {};

  const holes = Math.round(num(g.holes, 4, 9, d.game.holes));
  const mice = Math.round(num(g.mice, 1, Math.min(4, holes), d.game.mice));
  const secondsPerQuestion = Math.round(num(g.secondsPerQuestion, 2, 20, d.game.secondsPerQuestion));
  const preset = (Object.keys(DIFFICULTY_PRESETS) as (keyof typeof DIFFICULTY_PRESETS)[]).find(
    (k) => DIFFICULTY_PRESETS[k].mice === mice && DIFFICULTY_PRESETS[k].secondsPerQuestion === secondsPerQuestion,
  );

  return {
    game: {
      difficulty: preset ?? "custom",
      holes, mice, secondsPerQuestion,
      questionsPerRound: Math.round(num(g.questionsPerRound, 3, 50, d.game.questionsPerRound)),
      shuffleQuestions: bool(g.shuffleQuestions, d.game.shuffleQuestions),
      lives: Math.round(num(g.lives, 0, 5, d.game.lives)),
      wrongPenalty: bool(g.wrongPenalty, d.game.wrongPenalty),
    },
    audio: {
      speakWord: bool(a.speakWord, d.audio.speakWord),
      speechRate: Math.round(num(a.speechRate, 0.6, 1.2, d.audio.speechRate) * 10) / 10,
      volume: Math.round(num(a.volume, 0, 1, d.audio.volume) * 100) / 100,
      sfx: bool(a.sfx, d.audio.sfx),
      music: bool(a.music, d.audio.music),
      voice: typeof a.voice === "string" ? a.voice : d.audio.voice,
    },
    display: {
      letterSize: pick(p.letterSize, ["md", "lg", "xl"], d.display.letterSize),
      showMeaning: bool(p.showMeaning, d.display.showMeaning),
      showImage: bool(p.showImage, d.display.showImage),
      showReplayButton: bool(p.showReplayButton, d.display.showReplayButton),
      theme: pick(p.theme, ["light", "dark", "colorful"], d.display.theme),
      reduceMotion: bool(p.reduceMotion, d.display.reduceMotion),
    },
    security: {
      pinEnabled: bool(s.pinEnabled, false),
      schoolName: typeof s.schoolName === "string" ? s.schoolName.slice(0, 120) : "",
      askStudentOnStart: bool(s.askStudentOnStart, d.security.askStudentOnStart),
    },
  };
}

export function applyPatch(current: Settings, patch: SettingsPatch): Settings {
  return normalizeSettings({
    game: { ...current.game, ...patch.game },
    audio: { ...current.audio, ...patch.audio },
    display: { ...current.display, ...patch.display },
    security: { ...current.security, ...patch.security },
  });
}

/** Gộp hai bản vá (dùng để gom nhiều thay đổi liên tiếp thành một lần lưu). */
export function mergePatch(a: SettingsPatch, b: SettingsPatch): SettingsPatch {
  return {
    game: { ...a.game, ...b.game },
    audio: { ...a.audio, ...b.audio },
    display: { ...a.display, ...b.display },
    security: { ...a.security, ...b.security },
  };
}

/** Luật hiệu lực của một bộ câu hỏi: từng bộ có thể ghi đè thời gian / số chuột. */
export function effectiveRules(
  rules: GameRules,
  override?: Partial<Pick<GameRules, "secondsPerQuestion" | "mice">>,
): GameRules {
  return normalizeSettings({ game: { ...rules, ...override } }).game;
}
