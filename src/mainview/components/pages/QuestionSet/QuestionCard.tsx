import { useEffect, useState } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Dices, GripVertical, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  type QuestionItemType,
  type SetOptionsType,
} from "shared/schema";
import { pickMissingIndex } from "./question-set-function";
/* ---------- Ô chữ cái ---------- */

interface LetterBoxesProps {
  word: string;
  missingIndex: number | null;
  big?: boolean;
  /** Có onPick thì mỗi ô là một nút bấm được. */
  onPick?: (index: number) => void;
}

function LetterBoxes({ word, missingIndex, big, onPick }: LetterBoxesProps) {
  const size = big ? "h-[60px] w-[52px] text-3xl" : "h-[42px] w-[34px] text-2xl";
  return (
    <div className={cn("flex", big ? "gap-2" : "gap-1.5")}>
      {[...word].map((c, i) => {
        const missing = i === missingIndex;
        const cls = cn(
          "flex items-center justify-center rounded-lg border-2 font-extrabold",
          size,
          missing
            ? "border-dashed border-amber-600 bg-amber-50 text-amber-900"
            : "border-stone-300 bg-white",
        );
        const label = missing ? "?" : c;
        if (!onPick) return <span key={i} className={cls}>{label}</span>;
        return (
          <button
            key={i}
            type="button"
            className={cn(cls, "transition-colors hover:border-emerald-600 focus-visible:outline-2 focus-visible:outline-emerald-600")}
            aria-pressed={missing}
            aria-label={`Ẩn chữ ${c} ở vị trí ${i + 1}`}
            onClick={() => onPick(i)}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

export function QuestionItemPreview({
  item,
  index,
  options,
}: {
  item: QuestionItemType;
  index: number;
  options: SetOptionsType;
}) {
  const [preview] = useState(() => pickMissingIndex(item.word, options));
  const shownIndex = item.missingIndex ?? preview;

  return (
    <li className="rounded-xl border bg-white p-3.5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="w-6 shrink-0 font-extrabold text-stone-500">{index + 1}</span>
        <LetterBoxes word={item.word} missingIndex={shownIndex} />
        <div className="min-w-0 flex-1">
          <p className="font-bold">{item.meaning ?? item.word}</p>
          {item.topic_name && (
            <Badge variant="secondary" className="mt-1">{item.topic_name}</Badge>
          )}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t pt-3 text-sm text-stone-600">
        <Badge
          variant={item.missingIndex === null ? "outline" : "secondary"}
          className={item.missingIndex === null ? "" : "bg-amber-100 text-amber-900"}
        >
          {item.missingIndex === null
            ? `Ngẫu nhiên mỗi lần · minh họa vị trí ${shownIndex + 1}`
            : `Cố định · vị trí ${item.missingIndex + 1}`}
        </Badge>
        <span>
          Chữ cái nhiễu: <strong>{item.distractors?.join(", ") ?? "Tự động tạo"}</strong>
        </span>
      </div>
    </li>
  );
}

/* ---------- Thẻ câu hỏi ---------- */

interface QuestionCardProps {
  item: QuestionItemType;
  index: number;
  options: SetOptionsType;
  previewVersion: number;
  expanded: boolean;
  onToggle: () => void;
  onChange: (patch: Partial<QuestionItemType>) => void;
  onRemove: () => void;
}

export function QuestionCard({
  item, index, options, previewVersion, expanded, onToggle, onChange, onRemove,
}: QuestionCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.key });

  // Chế độ ngẫu nhiên: hiển thị một vị trí minh hoạ ổn định (không đổi mỗi lần render).
  const [preview, setPreview] = useState(() => pickMissingIndex(item.word, options));
  useEffect(() => {
    setPreview((previous) => pickMissingIndex(item.word, options, previous));
  }, [item.word, options.letterKind, options.skipFirst, previewVersion]);
  const random = item.missingIndex === null;
  const shown = item.missingIndex ?? preview;

  const setManual = () =>
    random && onChange({ missingIndex: pickMissingIndex(item.word, options) });
  const setRandom = () => onChange({ missingIndex: null });
  const reroll = () =>
    onChange({ missingIndex: pickMissingIndex(item.word, options, item.missingIndex ?? preview) });

  const style = { transform: CSS.Transform.toString(transform), transition };

  const handle = (
    <button
      type="button"
      className="cursor-grab touch-none text-stone-400 hover:text-stone-700"
      aria-label={`Kéo để đổi thứ tự câu ${index + 1}`}
      {...attributes}
      {...listeners}
    >
      <GripVertical className="size-5" />
    </button>
  );

  const removeBtn = (
    <Button type="button" variant="ghost" size="icon" className="size-11 text-stone-500"
      aria-label={`Xóa câu ${index + 1}`} onClick={onRemove}>
      <X className="size-5" />
    </Button>
  );

  const meta = (
    <>
      <span className="text-[15px] font-bold">{item.meaning ?? item.word}</span>
      {item.topic_name && <Badge variant="secondary">{item.topic_name}</Badge>}
    </>
  );

  /* ----- Dạng mở rộng: chỉnh vị trí khuyết ----- */
  if (expanded) {
    return (
      <div ref={setNodeRef} style={style}
        className={cn("rounded-xl border-2 border-emerald-600 bg-white p-3.5 ring-4 ring-emerald-50",
          isDragging && "opacity-60")}>
        <div className="flex h-11 items-center gap-3">
          {handle}
          <span className="w-6 font-extrabold text-stone-500">{index + 1}</span>
          <span className="text-lg font-extrabold">{item.word}</span>
          {meta}
          <span className="flex-1" />
          <Button type="button" variant="ghost" size="sm" onClick={onToggle}>Thu gọn</Button>
          {removeBtn}
        </div>

        <div className="mt-2 flex flex-wrap gap-2">
          <Button type="button" variant={random ? "default" : "outline"} onClick={setRandom}>
            Ngẫu nhiên mỗi lần
          </Button>
          <Button type="button" variant={random ? "outline" : "default"} onClick={setManual}>
            Chọn thủ công
          </Button>
          <Button type="button" variant="outline" onClick={reroll}>
            <Dices className="size-4" /> Bốc ngẫu nhiên &amp; khóa
          </Button>
        </div>

        <div className="mt-3 flex items-end gap-6">
          <div>
            <LetterBoxes
              word={item.word}
              missingIndex={random ? null : item.missingIndex}
              big
              onPick={(i) => onChange({ missingIndex: i })}
            />
            <p className="mt-1.5 text-xs font-bold text-amber-800" style={{ minHeight: 16 }}>
              {random ? "" : `Vị trí ${item.missingIndex! + 1}`}
            </p>
          </div>
          <p className="pb-5 text-sm text-stone-600">
            Bấm vào chữ cái để chọn chữ cáikhuyết (bấm chữ khác để chuyển vị trí).
            <br />
            Nhiễu: {item.distractors?.join(", ") ?? "tự động"}
          </p>
        </div>
      </div>
    );
  }

  /* ----- Dạng thu gọn ----- */
  return (
    <div ref={setNodeRef} style={style}
      className={cn("flex h-[72px] items-center gap-3 rounded-xl border bg-white px-3.5",
        isDragging && "opacity-60")}>
      {handle}
      <span className="w-6 font-extrabold text-stone-500">{index + 1}</span>
      <LetterBoxes word={item.word} missingIndex={shown} />
      <button type="button" className="flex-1 pl-2 text-left" onClick={onToggle}
        aria-label={`Chỉnh chữ khuyết của câu ${index + 1}`}>
        <div className="flex items-center gap-2">{meta}</div>
        <div className="mt-1.5 flex items-center gap-2.5 text-sm text-stone-600">
          {random ? (
            <Badge variant="outline" className="gap-1"><Dices className="size-3.5" />Ngẫu nhiên mỗi lần</Badge>
          ) : (
            <Badge className="bg-amber-100 text-amber-900 hover:bg-amber-100">
              Cố định · vị trí {item.missingIndex! + 1}
            </Badge>
          )}
          <span>Chữ cái nhiễu: {item.distractors?.join(", ") ?? "tự động"}</span>
        </div>
      </button>
      {removeBtn}
    </div>
  );
}
