import { useEffect, useMemo, useState } from "react";
import {
  DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext, arrayMove, sortableKeyboardCoordinates, verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { QuestionCard } from "./QuestionCard";

import {
  DEFAULT_OPTIONS, 
  type DefaultModeType, type LetterKindType, type QuestionItemType, type QuestionSetType,
  type SetOptionsType, type TopicType, type WordType, QuestionSetApi
} from "shared/schema";

import { pickMissingIndex, shuffle } from "./question-set-function";

const LEVELS = [1, 2, 3];

const toItem = (w: WordType): QuestionItemType => ({
  key: crypto.randomUUID(),
  wordId: w.id,
  word: w.word,
  meaning: w.meaning,
  topic_name: w.topic_name,
  missingIndex: null,
  distractors: null,
});

interface Props {
  api: QuestionSetApi;
  setId?: number; // bỏ trống = tạo bộ mới
  onSaved?: (id: number) => void;
  onCancel?: () => void;
}

export default function QuestionSetEditor({ api, setId, onSaved, onCancel }: Props) {
  const [set, setSet] = useState<QuestionSetType>({
    id: null, name: "", options: DEFAULT_OPTIONS, items: [],
  });
  const [topics, setTopics] = useState<TopicType[]>([]);
  const [words, setWords] = useState<WordType[]>([]);
  const [wordsLoading, setWordsLoading] = useState(true);
  const [wordsError, setWordsError] = useState<string | null>(null);
  const [topicId, setTopicId] = useState("all");
  const [level, setLevel] = useState("all");
  const [q, setQ] = useState("");
  // Giữ cả đối tượng Word để lựa chọn không mất khi đổi chủ đề/level.
  const [selected, setSelected] = useState<Map<string, WordType>>(new Map());
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [previewVersion, setPreviewVersion] = useState(0);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  /* ---- Tải dữ liệu ---- */
  useEffect(() => { api.listTopics().then(setTopics); }, [api]);

  useEffect(() => {
    if (setId == null) return;
    api.loadSet(setId).then((s) => s && setSet(s));
  }, [api, setId]);

  useEffect(() => {
    let cancelled = false;
    setWords([]);
    setWordsLoading(true);
    setWordsError(null);
    void api.listWords({
        topicId: topicId === "all" ? null : Number(topicId),
        level: level === "all" ? null : Number(level),
        q,
      })
      .then((result) => {
        if (!cancelled) setWords(result);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        console.error("Could not load question-set words:", error);
        setWordsError(error instanceof Error ? error.message : String(error));
      })
      .finally(() => {
        if (!cancelled) setWordsLoading(false);
      });
    return () => { cancelled = true; };
  }, [api, topicId, level, q]);

  const inSet = useMemo(() => new Set(set.items.map((i) => i.wordId)), [set.items]);
  const currentTopic = topics.find((t) => String(t.id) === topicId);

  /* ---- Thao tác trên bộ câu hỏi ---- */
  const patchOptions = (p: Partial<SetOptionsType>) =>
    setSet((s) => ({ ...s, options: { ...s.options, ...p } }));

  const patchItem = (key: string, p: Partial<QuestionItemType>) =>
    setSet((s) => ({ ...s, items: s.items.map((i) => (i.key === key ? { ...i, ...p } : i)) }));

  const removeItem = (key: string) => {
    setSet((s) => ({ ...s, items: s.items.filter((i) => i.key !== key) }));
    setActiveKey((k) => (k === key ? null : k));
  };

  const addWords = (list: WordType[]) => {
    const fresh = list.filter((w) => !inSet.has(w.id));
    if (fresh.length) {
      setSet((s) => ({ ...s, items: [...s.items, ...fresh.map(toItem)] }));
    }
    const skipped = list.length - fresh.length;
    toast.success(`Đã thêm ${fresh.length} từ${skipped ? `, bỏ qua ${skipped} từ trùng` : ""}`);
    setSelected(new Map());
  };

  const addRandom = (n = 5) =>
    addWords(shuffle(words.filter((w) => !inSet.has(w.id))).slice(0, n));

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    setSet((s) => {
      const from = s.items.findIndex((i) => i.key === active.id);
      const to = s.items.findIndex((i) => i.key === over.id);
      return { ...s, items: arrayMove(s.items, from, to) };
    });
  };

  /** Nút "Áp dụng": ngẫu nhiên → mở khóa tất cả; chọn tay → bốc vị trí cho câu chưa khóa. */
  const applyToAll = () => {
    if (set.options.defaultMode === "random") {
      setPreviewVersion((version) => version + 1);
    }
    setSet((s) => ({
      ...s,
      items: s.items.map((i) =>
        s.options.defaultMode === "random"
          ? { ...i, missingIndex: null }
          : i.missingIndex === null
            ? { ...i, missingIndex: pickMissingIndex(i.word, s.options) }
            : i,
      ),
    }));
  };

  const save = async () => {
    if (!set.name.trim()) {
      toast.error("Vui lòng nhập tên bộ câu hỏi.");
      return;
    }
    if (set.items.length === 0) {
      toast.error("Vui lòng thêm ít nhất một từ vào bộ câu hỏi.");
      return;
    }

    setSaving(true);
    try {
      const id = await api.saveSet(set);
      setSet((s) => ({ ...s, id }));
      toast.success(`Đã lưu bộ câu hỏi (mã ${id})`);
      onSaved?.(id);
    } catch (error) {
      console.error("Could not save question set:", error);
      toast.error(error instanceof Error
        ? `Không lưu được bộ câu hỏi: ${error.message}`
        : "Không lưu được bộ câu hỏi. Hãy thử lại.");
    } finally {
      setSaving(false);
    }
  };

  const toggleSelect = (w: WordType, on: boolean) =>
    setSelected((m) => {
      const next = new Map(m);
      on ? next.set(w.id, w) : next.delete(w.id);
      return next;
    });

  const selectAllVisible = () =>
    setSelected((current) => {
      const next = new Map(current);
      for (const word of words) {
        if (!inSet.has(word.id)) next.set(word.id, word);
      }
      return next;
    });

  const allVisibleSelected = words.every((word) => inSet.has(word.id) || selected.has(word.id));
  const topicCount = new Set(set.items.map((i) => i.topic_name).filter(Boolean)).size;

  return (
    <div className="grid h-full min-h-0 min-w-0 grid-rows-[auto_1fr] overflow-hidden bg-stone-50 text-stone-900">
      {/* Thanh trên */}
      <header className="flex items-center gap-4 border-b bg-white px-6 py-3">
        {onCancel && (
          <Button type="button" variant="outline" className="h-11" onClick={onCancel}>
            Quay lại danh sách
          </Button>
        )}
        <span className="text-lg font-extrabold text-emerald-700">Whack-a-Word</span>
        <span className="text-stone-300">/</span>
        <Label className="flex flex-1 items-center gap-2.5">
          <span className="text-sm text-stone-600">Tên bộ câu hỏi</span>
          <Input className="h-11 w-80 font-bold" value={set.name}
            onChange={(e) => setSet((s) => ({ ...s, name: e.target.value }))}
            placeholder="Ví dụ: Động vật - Lớp 1" />
        </Label>
        <Button type="button" className="h-11 bg-emerald-700 hover:bg-emerald-800" onClick={save}
          disabled={saving}>
          {saving ? "Đang lưu…" : "Lưu bộ câu hỏi"}
        </Button>
      </header>

      <div className="grid min-h-0 min-w-0 grid-cols-[620px_1fr] gap-6 overflow-hidden p-6">
        {/* ===== Cột trái: kho từ ===== */}
        <section className="flex min-h-0 flex-col overflow-hidden rounded-2xl border bg-white">
          <div className="border-b p-4">
            <h2 className="mb-3 font-extrabold">
              Kho từ{" "}
              <span className="text-sm font-semibold text-stone-600">
                · {words.length} từ{currentTopic ? ` trong "${currentTopic.name}"` : ""}
              </span>
            </h2>
            <div className="flex gap-2.5">
              <Input className="h-11 flex-1" placeholder="Tìm theo từ hoặc nghĩa tiếng Việt…"
                aria-label="Tìm từ" value={q} onChange={(e) => setQ(e.target.value)} />
              <Select value={topicId} onValueChange={setTopicId}>
                <SelectTrigger className="h-11 w-44" aria-label="Chủ đề"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả chủ đề</SelectItem>
                  {topics.map((t) => (
                    <SelectItem key={t.id} value={String(t.id)}>{t.name} ({t.wordCount})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={level} onValueChange={setLevel}>
                <SelectTrigger className="h-11 w-32" aria-label="Level"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả level</SelectItem>
                  {LEVELS.map((l) => <SelectItem key={l} value={String(l)}>Level {l}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          <ul className="scrollbar-hidden min-h-0 flex-1 overscroll-contain overflow-y-auto">
            {wordsLoading && (
              <li className="p-8 text-center text-stone-500">Đang tải dữ liệu...</li>
            )}
            {wordsError && (
              <li role="alert" className="p-8 text-center text-red-700">{wordsError}</li>
            )}
            {!wordsLoading && !wordsError && words.map((w) => {
              const already = inSet.has(w.id);
              const checked = already || selected.has(w.id);
              return (
                <li key={w.id}>
                  <label className={`flex h-12 items-center gap-3 border-b px-4 ${
                    already ? "opacity-55" : selected.has(w.id) ? "bg-emerald-50" : ""}`}>
                    <Checkbox checked={checked} disabled={already}
                      onCheckedChange={(v) => toggleSelect(w, v === true)} />
                    <span className="w-24 text-[14px] font-bold">{w.word}</span>
                    <span className="flex-1 text-[14px] truncate text-stone-600">{w.meaning}</span>
                    {already && <span className="text-xs font-bold text-emerald-700">Đã trong bộ</span>}
                    {topicId === "all" && w.topic_name && <Badge variant="secondary">{w.topic_name}</Badge>}
                    <Badge variant="outline">L{w.level}</Badge>
                  </label>
                </li>
              );
            })}
            {!wordsLoading && !wordsError && words.length === 0 && (
              <li className="p-8 text-center text-stone-500">
                Không có từ nào khớp. Thử đổi chủ đề, level hoặc từ khóa.
              </li>
            )}
          </ul>

          <footer className="flex items-center gap-3 border-t bg-stone-50 px-4 py-3">
            <span className="flex-1 text-sm font-bold">
              Đã chọn {selected.size} từ{" "}
              <span className="font-normal text-stone-600">· giữ nguyên khi đổi chủ đề</span>
            </span>
            <Button variant="outline" className="h-11" onClick={() => addRandom(5)}>
              Thêm ngẫu nhiên 5 từ
            </Button>
            <Button
              variant="outline"
              className="h-11"
              onClick={selectAllVisible}
              disabled={wordsLoading || words.length === 0 || allVisibleSelected}
            >
              Chọn tất cả từ
            </Button>
            <Button className="h-11 bg-emerald-700 hover:bg-emerald-800"
              disabled={selected.size === 0}
              onClick={() => addWords([...selected.values()])}>
              Thêm vào bộ
            </Button>
          </footer>
        </section>

        {/* ===== Cột phải: bộ câu hỏi ===== */}
        <section className="scrollbar-hidden min-h-0 overscroll-contain overflow-y-auto pr-1">
          <h2 className="mb-2.5 font-extrabold">
            Bộ câu hỏi{" "}
            <span className="text-sm font-semibold text-stone-600">
              · {set.items.length} câu{topicCount ? ` · ${topicCount} chủ đề` : ""}
            </span>
          </h2>

          <div className="mb-2.5 rounded-xl border bg-white p-3.5">
            <h3 className="mb-2 text-sm font-extrabold">Mặc định cho cả bộ</h3>
            <div className="flex flex-wrap items-center gap-2.5">
              <Select value={set.options.defaultMode}
                onValueChange={(v) => patchOptions({ defaultMode: v as DefaultModeType })}>
                <SelectTrigger className="h-11 w-52" aria-label="Chế độ vị trí khuyết"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="random">Ngẫu nhiên mỗi lần chơi</SelectItem>
                  <SelectItem value="manual">Chọn thủ công từng câu</SelectItem>
                </SelectContent>
              </Select>
              <Select value={set.options.letterKind}
                onValueChange={(v) => patchOptions({ letterKind: v as LetterKindType})}>
                <SelectTrigger className="h-11 w-44" aria-label="Loại chữ ưu tiên khuyết"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">Chữ cái khuyết: bất kỳ</SelectItem>
                  <SelectItem value="vowel">Chỉ nguyên âm</SelectItem>
                  <SelectItem value="consonant">Chỉ phụ âm</SelectItem>
                </SelectContent>
              </Select>
              <Label className="flex items-center gap-2 text-sm font-semibold">
                <Checkbox checked={set.options.skipFirst}
                  onCheckedChange={(v) => patchOptions({ skipFirst: v === true })} />
                Không khuyết chữ đầu
              </Label>
            </div>
            <div className="mt-2 flex justify-end">
              <Button className="h-11 bg-emerald-700 hover:bg-emerald-800"
                disabled={set.items.length === 0} onClick={applyToAll}>
                {set.options.defaultMode === "random"
                  ? "Đặt tất cả về ngẫu nhiên"
                  : "Bốc vị trí cho các câu chưa khóa"}
              </Button>
            </div>
          </div>

          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
            <SortableContext items={set.items.map((i) => i.key)} strategy={verticalListSortingStrategy}>
              <div className="flex flex-col gap-2.5">
                {set.items.map((item, idx) => (
                  <QuestionCard
                    key={item.key}
                    item={item}
                    index={idx}
                    options={set.options}
                    previewVersion={previewVersion}
                    expanded={activeKey === item.key}
                    onToggle={() => setActiveKey((k) => (k === item.key ? null : item.key))}
                    onChange={(p) => patchItem(item.key, p)}
                    onRemove={() => removeItem(item.key)}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>

          {set.items.length === 0 && (
            <p className="rounded-xl border-2 border-dashed p-8 text-center text-stone-500">
              Chưa có câu nào. Chọn từ ở kho từ bên trái rồi bấm "Thêm vào bộ".
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
