import { QuestionItemType, SetOptionsType } from "shared/schema";
import {ALPHABET, VOWELS} from "shared/schema";

export const isValidWord = (w: string) => /^[a-z]{2,}$/.test(w);

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Bốc một vị trí chữ khuyết theo tuỳ chọn.
 * `avoid`: vị trí cần tránh (ví dụ vị trí lần trước). Nếu bộ lọc không còn ứng viên
 * thì lùi dần: bỏ điều kiện loại chữ → bỏ `avoid` → chọn bất kỳ.
 */
export function pickMissingIndex(
  word: string,
  opts: Pick<SetOptionsType, "letterKind" | "skipFirst">,
  avoid?: number | null,
): number {
  const all = [...word].map((c, i) => ({ c, i }));
  const strict = all.filter(
    ({ c, i }) =>
      (!opts.skipFirst || i > 0) &&
      i !== avoid &&
      (opts.letterKind === "any" || (opts.letterKind === "vowel") === VOWELS.has(c)),
  );
  const loose = all.filter(({ i }) => i !== avoid);
  const pool = strict.length ? strict : loose.length ? loose : all;
  return pool[Math.floor(Math.random() * pool.length)].i;
}

/** Dùng lúc chơi: vị trí cố định nếu có, ngược lại bốc ngẫu nhiên. */
export function resolveMissingIndex(
  item: Pick<QuestionItemType, "word" | "missingIndex">,
  opts: SetOptionsType,
): number {
  return item.missingIndex ?? pickMissingIndex(item.word, opts);
}

/** Chữ nhiễu: khác chữ đúng, ưu tiên cùng loại (nguyên âm/phụ âm). */
export function pickDistractors(word: string, missingIndex: number, count = 2): string[] {
  const correct = word[missingIndex];
  const sameKind = [...ALPHABET].filter(
    (c) => c !== correct && VOWELS.has(c) === VOWELS.has(correct),
  );
  const others = [...ALPHABET].filter((c) => c !== correct && !sameKind.includes(c));
  return [...shuffle(sameKind), ...shuffle(others)].slice(0, count);
}

export { shuffle };
