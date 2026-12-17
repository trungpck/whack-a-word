import { Tag, Trash2, Volume2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Progress } from "@/components/ui/progress"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "@/lib/utils"
import { type AudioStatusType } from "shared/schema"

export type StatusFilter = "all" | AudioStatusType

/* ---------- 1. Chip lọc + select chủ đề / cấp độ ---------- */

interface FilterBarProps {
  counts: Record<StatusFilter, number>
  status: StatusFilter
  onStatus: (v: StatusFilter) => void
  topic: string
  topics?: string[]
  onTopic: (v: string) => void
  level: string
  onLevel: (v: string) => void
}

const CHIPS: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "Tất cả" },
  { value: "missing", label: "Chưa có âm thanh" },
  { value: "generating", label: "Đang tạo" },
  { value: "error", label: "Lỗi" },
]

export function FilterBar({ counts, status, onStatus, topic, topics = [], onTopic, level, onLevel }: FilterBarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {CHIPS.map((c) => {
        const active = status === c.value
        return (
          <button
            key={c.value}
            type="button"
            onClick={() => onStatus(c.value)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors",
              active
                ? "border-green-600 bg-green-100 text-green-900 dark:bg-green-950 dark:text-green-200"
                : "bg-white hover:bg-muted dark:bg-transparent"
            )}
          >
            {c.label}
            <span className="text-xs font-semibold opacity-70">{counts[c.value].toLocaleString("vi-VN")}</span>
          </button>
        )
      })}

      <div className="flex w-full gap-2 sm:ml-auto sm:w-auto">
        <Select value={topic} onValueChange={onTopic}>
          <SelectTrigger className="h-9 min-w-0 flex-1 rounded-lg bg-white sm:w-[140px] sm:flex-none"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Mọi chủ đề</SelectItem>
            {topics.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={level} onValueChange={onLevel}>
          <SelectTrigger className="h-9 min-w-0 flex-1 rounded-lg bg-white sm:w-[120px] sm:flex-none"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Mọi cấp độ</SelectItem>
            {[1, 2, 3, 4, 5].map((l) => <SelectItem key={l} value={String(l)}>Cấp {l}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
    </div>
  )
}

/* ---------- 2. Thanh tiến độ tạo âm thanh ---------- */

export function AudioProgress({ done, total, onStop }: { done: number; total: number; onStop: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900 dark:bg-sky-950 dark:text-sky-200">
      <span className="whitespace-nowrap">Đang tạo âm thanh {done}/{total}</span>
      <Progress value={total ? (done / total) * 100 : 0} className="h-1.5 flex-1 bg-white" />
      <Button size="sm" variant="outline" className="h-7 bg-white px-3" onClick={onStop}>Dừng</Button>
    </div>
  )
}

/* ---------- 3. Thanh thao tác hàng loạt ---------- */

interface BulkActionBarProps {
  count: number
  topics?: string[]
  onGenerate: () => void
  onChangeTopic: (topic: string) => void
  onDelete: () => void
  onClear: () => void
}

export function BulkActionBar({ count, topics = [], onGenerate, onChangeTopic, onDelete, onClear }: BulkActionBarProps) {
  return (
    <div className="flex items-center gap-2 rounded-lg border-2 border-green-600/50 bg-white px-3 py-2">
      <Button variant="ghost" size="icon" className="size-7" onClick={onClear} aria-label="Bỏ chọn">
        <X className="size-4" />
      </Button>
      <span className="flex-1 text-sm font-semibold">Đã chọn {count} từ</span>

      <Button variant="outline" size="sm" onClick={onGenerate}>
        <Volume2 className="size-4" /> Tạo âm thanh
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm"><Tag className="size-4" /> Đổi chủ đề</Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {topics.map((t) => (
            <DropdownMenuItem key={t} onSelect={() => onChangeTopic(t)}>{t}</DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <Button variant="outline" size="sm" className="text-red-600 hover:text-red-700" onClick={onDelete}>
        <Trash2 className="size-4" /> Xóa
      </Button>
    </div>
  )
}

