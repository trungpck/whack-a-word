import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TopicCard } from "./TopicCard";
import { TopicPanel } from "./TopicPanel";
import {  type TopicType, type TopicInputType, type WordType } from "shared/schema";

type PanelState = { mode: "create" } | { mode: "edit"; id: number } | null;

const normalize = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();

type Props = {
  topics: TopicType[];
  words: WordType[];
  onCreate: (input: TopicInputType) => Promise<void>;
  onUpdate: (id: number, input: TopicInputType) => Promise<void>;
  /** moveToId = null khi chủ đề chưa có từ nào */
  onDelete: (id: number, moveToId: number | null) => Promise<void>;
  onViewWords?: (topicId: number) => void;
  onAddWord?: (topicId: number) => void;
};

export default function TopicPage({ topics, words, onCreate, onUpdate, onDelete, onViewWords, onAddWord }: Props) {
  const [query, setQuery] = useState("");
  const [panel, setPanel] = useState<PanelState>(null);

  const totalWords = topics.reduce((sum, t) => sum + t.wordCount, 0);
  // Trả về topic được chọn nếu đang ở chế độ edit, hoặc undefined nếu đang ở chế độ create hoặc không có panel nào mở
  const selected = panel?.mode === "edit" ? topics.find((t) => t.id === panel.id) : undefined; 
  const panelOpen = panel?.mode === "create" || !!selected;

  const visible = useMemo(() => {
    const q = normalize(query);
    return q ? topics.filter((t) => normalize(t.name).includes(q)) : topics;
  }, [topics, query]);

  return (
    <div className={`grid min-h-full min-w-0 grid-cols-1 bg-white font-['Baloo_2'] font-extrabold text-[#1d2a1f] ${
      panelOpen ? "lg:grid-cols-[minmax(0,1fr)_minmax(320px,380px)]" : ""
    }`}>
      <main className="min-w-0 px-4 pb-7 pt-0 sm:px-6 lg:px-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-['Baloo_2'] text-4xl font-bold leading-tight">Chủ đề</h1>
            <p className="mt-1 text-sm text-[#566158]">
              {topics.length} chủ đề · {totalWords} từ
            </p>
          </div>
          <div className="flex w-full flex-wrap gap-3 font-['Baloo_2'] sm:w-auto">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm chủ đề…"
              aria-label="Tìm chủ đề"
              className="h-12 w-full rounded-xl border-2 border-[#dcdcd4] bg-white px-3.5 font-semibold sm:w-60"
            />
            <Button
              type="button"
              onClick={() => setPanel({ mode: "create" })}
              className="h-12 rounded-xl border-2 border-b-4 border-[#176322] bg-[#1f7a2e] px-5 font-extrabold text-white hover:bg-[#176322]"
            >
              + Thêm chủ đề
            </Button>
          </div>
        </header>

        {topics.length === 0 ? (
          <div className="mt-6 flex flex-col items-center gap-3 rounded-[20px] border-2 border-dashed border-[#1f7a2e] px-6 py-16 text-center font-['Baloo_2']">
            <p className="font-['Baloo_2'] text-2xl font-bold">Chưa có chủ đề nào</p>
            <p className="max-w-sm text-sm text-[#566158]">
              Chủ đề giúp nhóm các từ vựng lại với nhau. Hãy tạo chủ đề đầu tiên để bắt đầu.
            </p>
            <Button
              type="button"
              onClick={() => setPanel({ mode: "create" })}
              className="mt-1 h-11 rounded-xl border-2 border-b-4 border-[#176322] bg-[#1f7a2e] px-5 font-extrabold text-white hover:bg-[#176322]"
            >
              + Tạo chủ đề đầu tiên
            </Button>
          </div>
        ) : (
          <div className="mt-6 grid auto-rows-[240px] grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-5">
            {visible.map((t) => (
              <TopicCard
                key={t.id}
                topic={t}
                words={words.filter((word) => word.topic_id === t.id)}
                selected={panel?.mode === "edit" && panel.id === t.id}
                onSelect={() => setPanel({ mode: "edit", id: t.id })}
                onViewWords={onViewWords && (() => onViewWords(t.id))}
                onAddWord={onAddWord && (() => onAddWord(t.id))}
              />
            ))}
            {!query && (
              <button
                type="button"
                onClick={() => setPanel({ mode: "create" })}
                className="flex h-full min-h-[240px] items-center justify-center rounded-[20px] border-2 border-dashed border-[#1f7a2e] text-[15px] font-extrabold text-[#1f6b2c] outline-none hover:bg-[#f0f8ee] focus-visible:ring-2 focus-visible:ring-[#1f7a2e] focus-visible:ring-offset-2"
              >
                + Chủ đề mới
              </button>
            )}
            {query && visible.length === 0 && (
              <p className="col-span-full py-10 text-center text-sm text-[#566158]">
                Không có chủ đề nào khớp với “{query}”.
              </p>
            )}
          </div>
        )}
      </main>

      {panelOpen && (
        <aside className="border-t border-[#e4e4dc] bg-white lg:border-l lg:border-t-0">
          <TopicPanel
            key={selected ? selected.id : "new"}
            topic={selected}
            topics={topics}
            onCancel={() => setPanel(null)}
            onSubmit={async (input) => {
              if (selected) await onUpdate(selected.id, input);
              else await onCreate(input);
              setPanel(null);
            }}
            onDelete={async (id, moveToId) => {
              await onDelete(id, moveToId);
              setPanel(null);
            }}
          />
        </aside>
      )}
    </div>
  );
}
