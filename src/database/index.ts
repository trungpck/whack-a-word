import {Database} from "bun:sqlite";

import { dirname, join } from "node:path";
import { mkdirSync } from "node:fs";
import { Utils } from "electrobun/bun";
import {
    applyPatch,
    DEFAULT_SETTINGS,
    normalizeSettings,
    type SettingsPatch,
} from "../../shared/settings";
const DATABASE_PATH = join(Utils.paths.userData, "database", "data.db");
mkdirSync(dirname(DATABASE_PATH), { recursive: true });
import type { TopicType, TopicInputType, WordFilterType, WordType, QuestionSetType, LetterKindType, DefaultModeType } from "shared/schema";
import type { UpdateWordType } from "shared/schema";
class WordDatabase {
    private db: Database;
    constructor() {
        this.db = new Database(DATABASE_PATH, { create: true });
        this.db.run("PRAGMA foreign_keys = ON");
        this.db.run("PRAGMA journal_mode = WAL");
        console.log(`Database initialized at ${DATABASE_PATH}`);
        this.createTopicsTable();
        this.migrateTopicsTable();
        this.createWordsTable();
        this.migrateTransientImagePaths();
        this.migrateQuestionSets();
        this.migrateSettings();
    }
    closeConnection() {
        this.db.close();
    }
    createTopicsTable() {
        this.db.run(`
            CREATE TABLE IF NOT EXISTS topics (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE,
                word_count INTEGER DEFAULT 0,
                color TEXT,
                audio_count INTEGER DEFAULT 0)
        `);
    };

    migrateTopicsTable() {
        const columns = this.db.query("PRAGMA table_info(topics)").all() as { name: string }[];
        if (!columns.some((column) => column.name === "color")) {
            this.db.run("ALTER TABLE topics ADD COLUMN color TEXT");
        }

        this.db.run("DROP INDEX IF EXISTS topics_color_unique_idx");

        const schema = this.db.query(
            "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'topics'",
        ).get() as { sql: string } | null;
        if (schema?.sql && /\bcolor\s+TEXT\s+UNIQUE\b/i.test(schema.sql)) {
            this.db.run("PRAGMA foreign_keys = OFF");
            const rebuild = this.db.transaction(() => {
                this.db.run(`
                    CREATE TABLE topics_new (
                        id INTEGER PRIMARY KEY AUTOINCREMENT,
                        name TEXT NOT NULL UNIQUE,
                        word_count INTEGER DEFAULT 0,
                        color TEXT,
                        audio_count INTEGER DEFAULT 0
                    )
                `);
                this.db.run(`
                    INSERT INTO topics_new (id, name, word_count, color, audio_count)
                    SELECT id, name, word_count, color, audio_count FROM topics
                `);
                this.db.run("DROP TABLE topics");
                this.db.run("ALTER TABLE topics_new RENAME TO topics");
            });
            rebuild();
            this.db.run("PRAGMA foreign_keys = ON");
        }
    }

    createTopic({name, color}: TopicInputType) {
        // SQLite chỉ so sánh không phân biệt hoa/thường với chữ ASCII,
		// nên kiểm tra trùng tên tiếng Việt ở đây
        const trimmedName = name.trim();
        const key = trimmedName.toLocaleLowerCase("vi");
		const names = this.db.query("SELECT name FROM topics").all() as { name: string }[];
				if (names.some((r) => r.name.toLocaleLowerCase("vi") === key)) {
					throw new Error("Đã có chủ đề trùng tên");
				}
		const row = this.db
			.query("INSERT INTO topics (name, color) VALUES (?, ?) RETURNING id, name, color")
			.get(trimmedName, color) as Pick<TopicType, "id" | "name" | "color">;
        console.log("Created topic:", row);
		return { ...row, wordCount: 0, audioCount: 0 };
    }

    getTopics(): TopicType[] {
        return this.db
            .query(`
                SELECT topics.id, topics.name,
                    COALESCE(topics.color, '#2e9b3e') AS color,
                    COUNT(words.id) AS wordCount,
                    COALESCE(SUM(CASE WHEN words.audio_status = 'ready' THEN 1 ELSE 0 END), 0) AS audioCount
                FROM topics
                LEFT JOIN words ON words.topic_id = topics.id
                GROUP BY topics.id, topics.name, topics.color
                ORDER BY topics.id
            `)
            .all() as TopicType[];
    }

    updateTopics(id: number, { name, color }: TopicInputType): void {
        const trimmedName = name.trim();
        const key = trimmedName.toLocaleLowerCase("vi");
        const duplicate = this.db
            .query("SELECT id, name FROM topics WHERE id != ?")
            .all(id) as { id: number; name: string }[];
        if (duplicate.some((topic) => topic.name.toLocaleLowerCase("vi") === key)) {
            throw new Error("Đã có chủ đề trùng tên");
        }

        this.db.query(`
            UPDATE topics
            SET name = ?, color = ? WHERE id = ?`).run(trimmedName, color, id);
    }

    deleteTopic(id: number, moveToId: number | null): void {
        const deleteTopicTransaction = this.db.transaction((topicId: number, targetId: number | null) => {
            if (targetId !== null) {
                if (targetId === topicId) throw new Error("A topic cannot be moved into itself");
                this.db.query("UPDATE words SET topic_id = ? WHERE topic_id = ?").run(targetId, topicId);
            }
            this.db.query("DELETE FROM topics WHERE id = ?").run(topicId);
        });
        deleteTopicTransaction(id, moveToId);
    }

    createWordsTable() {
        this.db.run(`CREATE TABLE IF NOT EXISTS words (
                id           TEXT PRIMARY KEY,
                word         TEXT NOT NULL,
                meaning      TEXT NOT NULL,
                topic_id     INTEGER NOT NULL REFERENCES topics(id) ON DELETE RESTRICT,
                level        INTEGER NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 5),
                audio_status TEXT NOT NULL DEFAULT 'missing' CHECK (audio_status IN ('ready', 'generating', 'missing', 'error')),
                audio_source TEXT CHECK (audio_source IN ('tts', 'recorded', 'uploaded')),
                audio_path   TEXT,
                image_path   TEXT,
                created_at   INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
                updated_at   INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
                UNIQUE (word, meaning)
        )`);
        this.db.run(`CREATE INDEX IF NOT EXISTS words_topic_idx ON words (topic_id)`);
        this.db.run(`CREATE INDEX IF NOT EXISTS words_level_idx ON words (level)`);
        this.db.run(`CREATE INDEX IF NOT EXISTS words_audio_status_idx ON words (audio_status)`);
    }

    migrateTransientImagePaths() {
        this.db.run("UPDATE words SET image_path = NULL WHERE image_path LIKE 'blob:%'");
    }

    getWords() {
        return this.db
            .query(`
                SELECT
                    words.id,
                    words.word,
                    words.meaning,
                    words.topic_id,
                    topics.name AS topic_name,
                    words.level,
                    words.audio_status,
                    words.audio_source,
                    words.audio_path,
                    words.image_path,
                    words.created_at
                FROM words
                LEFT JOIN topics ON topics.id = words.topic_id
                ORDER BY words.created_at DESC, words.word ASC
            `)
            .all();
    }

    createWord(input: {
        word: string;
        meaning: string;
        topicId: number;
        level: 1 | 2 | 3 | 4 | 5;
        audioStatus: "ready" | "generating" | "missing" | "error";
        audioSource: "tts" | "recorded" | "uploaded";
        audioPath: string;
        imagePath: string;
    }) {
        const id = crypto.randomUUID();
        this.db.query(`
            INSERT INTO words (
                id, word, meaning, topic_id, level,
                audio_status, audio_source, audio_path, image_path
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
            id,
            input.word,
            input.meaning,
            input.topicId,
            input.level,
            input.audioStatus,
            input.audioSource,
            input.audioPath,
            input.imagePath,
        );

        return this.db
            .query(`
                SELECT
                    words.id,
                    words.word,
                    words.meaning,
                    words.topic_id,
                    topics.name AS topic_name,
                    words.level,
                    words.audio_status,
                    words.audio_source,
                    words.audio_path,
                    words.image_path,
                    words.created_at
                FROM words
                LEFT JOIN topics ON topics.id = words.topic_id
                WHERE words.id = ?
            `)
            .get(id);
    }

    updateWord(input: UpdateWordType): WordType {
        const result = this.db
            .query(`
                UPDATE words
                SET word = ?, meaning = ?, topic_id = ?, level = ?,
                    audio_status = ?, audio_source = ?, audio_path = ?, image_path = ?,
                    updated_at = strftime('%s', 'now')
                WHERE id = ?
            `)
            .run(
                input.word,
                input.meaning,
                input.topicId,
                input.level,
                input.audioStatus,
                input.audioSource,
                input.audioPath,
                input.imagePath,
                input.id,
            );
        if (result.changes === 0) {
            throw new Error(`Word not found while updating: ${input.id}`);
        }

        return this.db
            .query(`
                SELECT
                    words.id,
                    words.word,
                    words.meaning,
                    words.topic_id,
                    topics.name AS topic_name,
                    words.level,
                    words.audio_status,
                    words.audio_source,
                    words.audio_path,
                    words.image_path,
                    words.created_at
                FROM words
                LEFT JOIN topics ON topics.id = words.topic_id
                WHERE words.id = ?
            `)
            .get(input.id) as WordType;
    }

    deleteWords(ids: string[]) {
        if (ids.length === 0) return;

        const placeholders = ids.map(() => "?").join(", ");
        this.db.query(`DELETE FROM words WHERE id IN (${placeholders})`).run(...ids);
    }

    updateWordAudioStatus(
        id: string,
        audioStatus: "ready" | "generating" | "missing" | "error",
    ): void {
        const result = this.db
            .query("UPDATE words SET audio_status = ?, updated_at = strftime('%s', 'now') WHERE id = ?")
            .run(audioStatus, id);
        if (result.changes === 0) {
            throw new Error(`Word not found while updating audio status: ${id}`);
        }
    }

    updateWordsAudioStatus(
        ids: string[],
        audioStatus: "ready" | "generating" | "missing" | "error",
    ): void {
        const uniqueIds = [...new Set(ids)];
        if (uniqueIds.length === 0) return;

        const update = this.db.query(
            "UPDATE words SET audio_status = ?, updated_at = strftime('%s', 'now') WHERE id = ?",
        );
        const updateAll = this.db.transaction((wordIds: string[]) => {
            for (const id of wordIds) {
                const result = update.run(audioStatus, id);
                if (result.changes === 0) {
                    throw new Error(`Word not found while updating audio status: ${id}`);
                }
            }
        });
        updateAll(uniqueIds);
    }

    // ----------------------------Question Sets ------------------------------------
    migrateQuestionSets() {
      this.db.run("PRAGMA foreign_keys = ON");
      this.db.run(`
        CREATE TABLE IF NOT EXISTS question_sets (
          id           INTEGER PRIMARY KEY AUTOINCREMENT,
          name         TEXT NOT NULL,
          default_mode TEXT NOT NULL DEFAULT 'random',   
          letter_kind  TEXT NOT NULL DEFAULT 'any',      
          skip_first   INTEGER NOT NULL DEFAULT 0,
          created_at   TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
        )`);
      this.db.run(`
        CREATE TABLE IF NOT EXISTS question_set_items (
          id            INTEGER PRIMARY KEY AUTOINCREMENT,
          set_id        INTEGER NOT NULL REFERENCES question_sets(id) ON DELETE CASCADE,
          word_id       TEXT NOT NULL REFERENCES words(id) ON DELETE CASCADE,
          position      INTEGER NOT NULL,
          missing_index INTEGER,          
          distractors   TEXT,             
          UNIQUE (set_id, word_id)
        )`);
      this.db.run("CREATE INDEX IF NOT EXISTS idx_qsi_set ON question_set_items(set_id, position)");
    }
    listTopics(): TopicType[] {
      return this.db
        .query(
          `SELECT t.id, t.name, COUNT(w.id) AS wordCount
           FROM topics t LEFT JOIN words w ON w.topic_id = t.id
           GROUP BY t.id ORDER BY t.name`,
        )
        .all() as TopicType[];
    }
    listQuestionSets(): { id: number; name: string; itemCount: number }[] {
      return this.db
        .query(`
          SELECT s.id, s.name, COUNT(i.id) AS itemCount
          FROM question_sets s
          LEFT JOIN question_set_items i ON i.set_id = s.id
          GROUP BY s.id, s.name
          ORDER BY s.updated_at DESC, s.id DESC
        `)
        .all() as { id: number; name: string; itemCount: number }[];
    }
    listWords( f: WordFilterType): WordType[] {
        const q = f.q.trim().toLowerCase();
        return this.db
            .query(
                `SELECT
                        w.id,
                        w.word,
                        w.meaning,
                        w.topic_id,
                        t.name AS topic_name,
                        w.level,
                        w.audio_status,
                        w.audio_source,
                        w.audio_path,
                        w.image_path,
                        w.created_at
                FROM words w LEFT JOIN topics t ON t.id = w.topic_id
                WHERE ($topicId IS NULL OR w.topic_id = $topicId)
                    AND ($level   IS NULL OR w.level    = $level)
                    AND ($q = ''  OR LOWER(w.word) LIKE $like OR LOWER(w.meaning) LIKE $like)
                ORDER BY w.word`,
    )
            .all({
                $topicId: f.topicId,
                $level: f.level,
                $q: q,
                $like: `%${q}%`,
                }) as WordType[];
    }
    loadQuestionSet( id: number): QuestionSetType | null {
        const s = this.db.query("SELECT * FROM question_sets WHERE id = $id").get({ $id: id }) as any;
        if (!s) return null;
        const rows = this.db
            .query(
            `SELECT i.word_id, i.missing_index, i.distractors,
                    w.word, w.meaning, w.image_path, t.name AS topic_name
            FROM question_set_items i
            JOIN words w ON w.id = i.word_id
            LEFT JOIN topics t ON t.id = w.topic_id
            WHERE i.set_id = $id ORDER BY i.position`,
            )
            .all({ $id: id }) as any[];

        return {
            id: s.id,
            name: s.name,
            options: {
            defaultMode: s.default_mode as DefaultModeType,
            letterKind: s.letter_kind as LetterKindType,
            skipFirst: !!s.skip_first,
            },
            items: rows.map((r) => ({
            key: crypto.randomUUID(),
            wordId: r.word_id,
            word: r.word,
            meaning: r.meaning,
            image_path: r.image_path,
            topic_name: r.topic_name,
            missingIndex: r.missing_index,
            distractors: r.distractors ? JSON.parse(r.distractors) : null,
            })),
        };
    }
    /** Lưu cả bộ trong một transaction; trả về id của bộ. */
    saveQuestionSet(set: QuestionSetType): number {
        if (!set.name.trim()) throw new Error("Vui lòng nhập tên bộ câu hỏi.");
        if (set.items.length === 0) throw new Error("Vui lòng thêm ít nhất một từ vào bộ câu hỏi.");

        const run = this.db.transaction((s: QuestionSetType) => {
        let id = s.id;
        const params = {
        $name: s.name.trim(),
        $mode: s.options.defaultMode,
        $kind: s.options.letterKind,
        $skip: s.options.skipFirst ? 1 : 0,
        };
        if (id == null) {
        id = Number(
            this.db
            .query(
                `INSERT INTO question_sets (name, default_mode, letter_kind, skip_first)
                VALUES ($name, $mode, $kind, $skip)`,
            )
            .run(params).lastInsertRowid,
        );
        } else {
        const updated = this.db.query(
            `UPDATE question_sets
            SET name=$name, default_mode=$mode, letter_kind=$kind, skip_first=$skip,
                updated_at=datetime('now')
            WHERE id=$id`,
        ).run({ ...params, $id: id });
        if (updated.changes === 0) throw new Error(`Không tìm thấy bộ câu hỏi mã ${id}`);
        this.db.query("DELETE FROM question_set_items WHERE set_id = $id").run({ $id: id });
        }

        const ins = this.db.query(
        `INSERT INTO question_set_items
            (set_id, word_id, position, missing_index, distractors)
        VALUES ($set, $word, $pos, $missing, $dis)`,
        );
        s.items.forEach((it, pos) =>
        ins.run({
            $set: id!,
            $word: it.wordId,
            $pos: pos,
            $missing: it.missingIndex,
            $dis: it.distractors ? JSON.stringify(it.distractors) : null,
        }),
        );
        return id!;
    });
    return run(set);
    }

    deleteQuestionSet(id: number): void {
    const deleted = this.db
        .query("DELETE FROM question_sets WHERE id = $id")
        .run({ $id: id });
    if (deleted.changes === 0) {
        throw new Error(`Không tìm thấy bộ câu hỏi mã ${id}`);
    }
    }
    // ----------------------------Settings ------------------------------------
    private migrateSettings() {
        this.db.run(`CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL,
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`);
    }

    getSettings() {
        const row = this.db
            .query("SELECT value FROM settings WHERE key = 'app'")
            .get() as { value: string } | null;
        return row ? normalizeSettings(JSON.parse(row.value)) : normalizeSettings(DEFAULT_SETTINGS);
    }

    saveSettings(patch: SettingsPatch) {
        const settings = applyPatch(this.getSettings(), patch);
        this.db.query(`
            INSERT INTO settings (key, value) VALUES ('app', $value)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
        `).run({ $value: JSON.stringify(settings) });
        return settings;
    }

    resetSettings() {
        const settings = normalizeSettings(DEFAULT_SETTINGS);
        this.db.query(`
            INSERT INTO settings (key, value) VALUES ('app', $value)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
        `).run({ $value: JSON.stringify(settings) });
        return settings;
    }

}

export default WordDatabase;
