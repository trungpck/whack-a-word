import { MoreHorizontal } from "lucide-react";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { AudioStatusType, TopicType, WordType } from "shared/schema";

type Props = {
  topic: TopicType;
  words: WordType[];
  selected: boolean;
  onSelect: () => void;
  onViewWords?: () => void;
  onAddWord?: () => void;
};



export function TopicCard({ topic, words, selected, onSelect, onViewWords, onAddWord }: Props) {
  const empty = topic.wordCount === 0;
  const pct = empty ? 0 : Math.round(((topic.audioCount ?? 0) / topic.wordCount) * 100);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const [tooltipPosition, setTooltipPosition] = useState<{ left: number; top: number } | null>(null);
  const statusLabels: Record<AudioStatusType, string> = {
    ready: "Đã có",
    generating: "Đang tạo",
    missing: "Chưa có",
    error: "Lỗi",
  };

  const cancelClose = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const openTooltip = () => {
    cancelClose();
    const rect = wrapperRef.current?.getBoundingClientRect();
    if (!rect) return;

    const margin = 12;
    const tooltipWidth = 360;
    const tooltipHeight = 410;
    const left = Math.max(
      margin,
      Math.min(rect.left, window.innerWidth - tooltipWidth - margin),
    );
    const belowTop = rect.bottom + 12;
    const aboveTop = rect.top - tooltipHeight - 12;
    const top = belowTop + tooltipHeight <= window.innerHeight - margin
      ? belowTop
      : Math.max(margin, aboveTop);

    setTooltipPosition({ left, top });
  };

  const closeTooltip = () => {
    cancelClose();
    closeTimerRef.current = window.setTimeout(() => {
      setTooltipPosition(null);
      closeTimerRef.current = null;
    }, 120);
  };

  const card = (
    <div
      className={cn(
        "relative flex h-full min-h-[240px] flex-col gap-3 rounded-[20px] border-2 bg-white p-5 transition-shadow font-['Baloo_2']",
        selected
          ? "border-[#1f7a2e] shadow-[0_0_0_4px_#dff1dc]"
          : "border-[#e4e4dc] hover:border-[#cfcfc4]",
      )}
    >
      <button
        type="button"
        onClick={onViewWords ?? onSelect}
        aria-pressed={selected}
        className="flex min-h-0 flex-1 flex-col gap-3 rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-[#1f7a2e] focus-visible:ring-offset-2"
      >
        <span
          className="flex size-12 items-center justify-center rounded-[14px] font-['Baloo_2'] text-[22px] font-extrabold text-white"
          style={{ backgroundColor: topic.color }}
          aria-hidden
        >
          {topic.name.trim().charAt(0).toUpperCase()}
        </span>
        <span>
          <span className="line-clamp-2 block break-words font-['Baloo_2'] text-[22px] font-bold leading-tight text-[#1d2a1f]">
            {topic.name}
          </span>
          <span className="mt-0.5 block text-[13px] text-[#566158]">
            {empty ? "Chưa có từ nào" : `${topic.wordCount} từ`}
          </span>
        </span>
        {!empty && (
          <span className="mt-auto block">
            <span className="block h-2.5 overflow-hidden rounded-full bg-[#ecece6]">
              <span
                className="block h-full rounded-full transition-[width]"
                style={{ width: `${pct}%`, backgroundColor: topic.color }}
              />
            </span>
            <span className="mt-1.5 block text-[13px] text-[#566158]">
              Âm thanh: {topic.audioCount}/{topic.wordCount} từ
            </span>
          </span>
        )}
      </button>

      {empty && (
        <Button
          type="button"
          variant="outline"
          onClick={onAddWord}
          className="mt-auto h-11 rounded-xl border-2 border-b-4 border-[#dcdcd4] font-extrabold font-['Baloo_2']"
        >
          + Thêm từ vào chủ đề
        </Button>
      )}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`Tùy chọn chủ đề ${topic.name}`}
            className="absolute right-3 top-3 size-11 rounded-xl text-[#566158]"
          >
            <MoreHorizontal className="size-5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onSelect}>Sửa chủ đề</DropdownMenuItem>
          {onViewWords && <DropdownMenuItem onSelect={onViewWords}>Xem từ vựng</DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );

  const tooltip = tooltipPosition
    ? createPortal(
        <div
          role="tooltip"
          onMouseEnter={cancelClose}
          onMouseLeave={closeTooltip}
          className="fixed z-[9999] w-[360px] overflow-hidden rounded-xl border border-[#dcdcd4] bg-white text-[#1d2a1f] shadow-xl"
          style={{ left: tooltipPosition.left, top: tooltipPosition.top }}
        >
          <div className="border-b px-3 py-2 font-['Baloo_2'] text-sm font-bold">
            Từ trong chủ đề · {topic.name}
          </div>
          {words.length === 0 ? (
            <p className="px-3 py-4 text-sm text-[#566158]">Chưa có từ nào trong chủ đề.</p>
          ) : (
            <div className="max-h-[360px] overflow-y-auto">
              <table className="w-full table-fixed text-sm">
                <thead className="sticky top-0 z-10">
                  <tr className="border-b bg-[#fafaf7] text-left text-xs text-[#566158]">
                    <th className="w-[42%] px-3 py-2 font-bold">Từ</th>
                    <th className="w-[38%] px-3 py-2 font-bold">Nghĩa</th>
                    <th className="w-[20%] px-3 py-2 font-bold">Âm thanh</th>
                  </tr>
                </thead>
                <tbody>
                  {words.map((word) => (
                    <tr key={word.id} className="border-b last:border-b-0">
                      <td className="px-3 py-2 font-bold">{word.word}</td>
                      <td className="truncate px-3 py-2" title={word.meaning ?? undefined}>
                        {word.meaning}
                      </td>
                      <td className="px-3 py-2">
                        <span className={cn(
                          "inline-flex rounded-full px-2 py-0.5 text-xs font-bold",
                          word.audio_status === "ready" && "bg-green-100 text-green-800",
                          word.audio_status === "generating" && "bg-sky-100 text-sky-800",
                          word.audio_status === "missing" && "bg-amber-100 text-amber-800",
                          word.audio_status === "error" && "bg-red-100 text-red-800",
                        )}>
                          {statusLabels[word.audio_status]}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>,
        document.body,
      )
    : null;

  return (
    <div
      ref={wrapperRef}
      className="relative h-full min-h-[240px]"
      onMouseEnter={openTooltip}
      onMouseLeave={closeTooltip}
    >
      {card}
      {tooltip}
    </div>
  );
}
