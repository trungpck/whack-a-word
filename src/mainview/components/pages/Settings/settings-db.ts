import { Database } from "bun:sqlite";
import { copyFileSync, rmSync } from "node:fs";
import * as XLSX from "xlsx";
import {
  DEFAULT_SETTINGS, applyPatch, normalizeSettings,
  type AudioStatus, type PinResult, type SecuritySettings, type Settings, type SettingsPatch,
} from "./Settings";

export function migrateSettings(db: Database) {
  db.run(`CREATE TABLE IF NOT EXISTS settings (
    key        TEXT PRIMARY KEY,
    value      TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
}

const read = (db: Database, key: string): string | null =>
  (db.query("SELECT value FROM settings WHERE key = $k").get({ $k: key }) as any)?.value ?? null;

const write = (db: Database, key: string, value: string) =>
  db.query(
    `INSERT INTO settings (key, value) VALUES ($k, $v)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
  ).run({ $k: key, $v: value });

/* ---------- Cài đặt ---------- */

export function getSettings(db: Database): Settings {
  let raw: unknown = {};
  try { raw = JSON.parse(read(db, "app") ?? "{}"); } catch { /* file hỏng → dùng mặc định */ }
  const s = normalizeSettings(raw);
  s.security.pinEnabled = read(db, "pin_hash") !== null; // luôn suy ra từ việc đã có PIN
  return s;
}

/** Lưu một bản vá (có kiểm tra giá trị) và trả về cài đặt đầy đủ sau khi lưu. */
export function saveSettings(db: Database, patch: SettingsPatch): Settings {
  const { pinEnabled: _ignored, ...security } = (patch.security ?? {}) as Partial<SecuritySettings>;
  const next = applyPatch(getSettings(db), { ...patch, security });
  write(db, "app", JSON.stringify(next));
  return getSettings(db);
}

export function resetSettings(db: Database): Settings {
  write(db, "app", JSON.stringify(DEFAULT_SETTINGS));
  return getSettings(db);
}

/* ---------- Mã PIN ----------
 * PIN 4 số chỉ để trẻ không vô tình vào khu quản trị, không phải bảo mật mạnh.
 * Lưu dạng hash (argon2id của Bun.password); khóa 30 giây sau 5 lần nhập sai. */

const MAX_FAILS = 5;
const LOCK_MS = 30_000;
let fails = 0;
let lockedUntil = 0;

export async function verifyPin(db: Database, pin: string): Promise<PinResult> {
  const hash = read(db, "pin_hash");
  if (!hash) return "ok";
  if (Date.now() < lockedUntil) return "locked";
  if (await Bun.password.verify(pin, hash)) { fails = 0; return "ok"; }
  if (++fails >= MAX_FAILS) { fails = 0; lockedUntil = Date.now() + LOCK_MS; return "locked"; }
  return "wrong";
}

/** Đặt PIN mới; nếu đã có PIN thì phải đưa PIN hiện tại. */
export async function setPin(db: Database, newPin: string, currentPin?: string): Promise<PinResult> {
  if (!/^\d{4}$/.test(newPin)) throw new Error("PIN phải gồm đúng 4 chữ số");
  if (read(db, "pin_hash")) {
    const r = await verifyPin(db, currentPin ?? "");
    if (r !== "ok") return r;
  }
  write(db, "pin_hash", await Bun.password.hash(newPin));
  return "ok";
}

export async function clearPin(db: Database, currentPin: string): Promise<PinResult> {
  const r = await verifyPin(db, currentPin);
  if (r === "ok") db.query("DELETE FROM settings WHERE key = 'pin_hash'").run();
  return r;
}

/* ---------- Âm thanh ----------
 * Giả định bảng words có cột audio_status ('pending' | 'done' | 'error')
 * và worker Piper lấy các từ 'pending' để tạo file. */

export function audioCounts(db: Database): Omit<AudioStatus, "running"> {
  const rows = db.query("SELECT audio_status AS s, COUNT(*) AS n FROM words GROUP BY audio_status")
    .all() as { s: string; n: number }[];
  const n = (k: string) => rows.find((r) => r.s === k)?.n ?? 0;
  return { total: rows.reduce((t, r) => t + r.n, 0), done: n("done"), pending: n("pending"), error: n("error") };
}

/** Đưa các từ về 'pending' để worker tạo lại. "missing" không cần làm gì thêm vì đã là pending. */
export function queueAudio(db: Database, mode: "missing" | "errors" | "all") {
  if (mode === "errors") db.run("UPDATE words SET audio_status = 'pending' WHERE audio_status = 'error'");
  if (mode === "all") db.run("UPDATE words SET audio_status = 'pending'");
}

/* ---------- Dữ liệu ---------- */

export function dataSummary(db: Database) {
  const c = (sql: string) => Object.values(db.query(sql).get() as object)[0] as number;
  const pages = c("PRAGMA page_count"), size = c("PRAGMA page_size");
  return {
    words: c("SELECT COUNT(*) FROM words"),
    questionSets: c("SELECT COUNT(*) FROM question_sets"),
    students: c("SELECT COUNT(*) FROM students WHERE archived_at IS NULL"),
    dbBytes: pages * size,
  };
}

/** Sao lưu an toàn khi app đang chạy (VACUUM INTO ghi ra một bản sao nhất quán). */
export function backupTo(db: Database, path: string) {
  rmSync(path, { force: true }); // VACUUM INTO báo lỗi nếu file đã tồn tại
  db.query("VACUUM INTO $p").run({ $p: path });
}

/** Kiểm tra file sao lưu trước khi khôi phục. */
export function validateBackup(path: string): { ok: true } | { ok: false; error: string } {
  let b: Database | null = null;
  try {
    b = new Database(path, { readonly: true });
    const check = (b.query("PRAGMA integrity_check").get() as any)?.integrity_check;
    if (check !== "ok") return { ok: false, error: "File sao lưu bị hỏng." };
    const names = (b.query("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[])
      .map((r) => r.name);
    for (const t of ["words", "question_sets"]) {
      if (!names.includes(t)) return { ok: false, error: `Không phải file sao lưu của app (thiếu bảng ${t}).` };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Không đọc được file." };
  } finally {
    b?.close();
  }
}

/**
 * Bước cuối của khôi phục. Tiến trình chính phải ĐÓNG kết nối db trước khi gọi,
 * rồi khởi động lại app sau khi gọi xong. Nên giữ lại một bản sao của file cũ.
 */
export function replaceDatabaseFile(dbPath: string, backupPath: string) {
  copyFileSync(dbPath, `${dbPath}.before-restore`);
  rmSync(`${dbPath}-wal`, { force: true });
  rmSync(`${dbPath}-shm`, { force: true });
  copyFileSync(backupPath, dbPath);
}

/** Xuất danh sách từ cùng định dạng với file nhập (A: word, B: meaning_vi, C: level, D: topic). */
export async function exportWordsXlsx(db: Database, path: string) {
  const rows = db.query(
    `SELECT w.word AS word, w.meaning_vi AS meaning_vi, w.level AS level, t.name AS topic
     FROM words w LEFT JOIN topics t ON t.id = w.topic_id ORDER BY w.word`,
  ).all();
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), "Từ vựng");
  await Bun.write(path, XLSX.write(wb, { type: "buffer", bookType: "xlsx" }));
}

/**
 * Xóa toàn bộ lịch sử chơi. Vì "từ đã thuộc", độ chính xác, chuỗi ngày và từ hay sai
 * đều tính từ lịch sử này, nên đây cũng chính là "đặt lại tiến độ". Không xóa học sinh,
 * bộ câu hỏi hay từ vựng.
 */
export function clearPlayHistory(db: Database) {
  return db.transaction(() => {
    const attempts = db.query("DELETE FROM attempts").run().changes;
    const sessions = db.query("DELETE FROM play_sessions").run().changes;
    return { attempts, sessions };
  })();
}
