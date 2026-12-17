type IconProps = { className?: string }

const ArrowDown = ({ className }: IconProps) => <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="M12 5v14m7-7-7 7-7-7" /></svg>
const ArrowUp = ({ className }: IconProps) => <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="M12 19V5m-7 7 7-7 7 7" /></svg>
const ChevronLeft = ({ className }: IconProps) => <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="m15 18-6-6 6-6" /></svg>
const ChevronRight = ({ className }: IconProps) => <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="m9 18 6-6-6-6" /></svg>
const MoreHorizontal = ({ className }: IconProps) => <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className={className}><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></svg>
const Play = ({ className }: IconProps) => <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className={className}><path d="m7 4 14 8-14 8z" /></svg>
const RefreshCw = ({ className }: IconProps) => <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="M20 7v5h-5M4 17v-5h5" /><path d="M5.6 9a7 7 0 0 1 11.6-2L20 12M4 12l2.8 5a7 7 0 0 0 11.6-2" /></svg>
const Trash2 = ({ className }: IconProps) => <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6" /></svg>
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Pencil } from "lucide-react"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { cn } from "@/lib/utils"
import type { AudioStatusType, SortKey, SortState, WordType } from "shared/schema"

const STATUS_UI: Record<AudioStatusType, { label: string; className: string }> = {
  ready: { label: "Đã có", className: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300" },
  generating: { label: "Đang tạo", className: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300" },
  missing: { label: "Chưa có", className: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300" },
  error: { label: "Lỗi", className: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300" },
}

interface VocabularyTableProps {
  words: WordType[] // các dòng của trang hiện tại
  selected: Set<string>
  onToggle: (id: string) => void
  onToggleAll: (checked: boolean) => void
  sort: SortState
  onSort: (key: SortKey) => void
  onPlay: (word: WordType) => void
  onOpenWord: (id: string) => void
  onRegenerate: (id: string) => void
  onDelete: (id: string) => void
  // phân trang
  total: number
  page: number
  pageSize: number
  pageSizes: number[]
  onPage: (page: number) => void
  onPageSize: (size: number) => void
}

export function VocabularyTable(p: VocabularyTableProps) {
  const pageIds = p.words.map((w) => w.id)
  const selectedOnPage = pageIds.filter((id) => p.selected.has(id)).length
  const headerChecked = pageIds.length > 0 && selectedOnPage === pageIds.length ? true : selectedOnPage > 0 ? "indeterminate" : false

  const totalPages = Math.max(1, Math.ceil(p.total / p.pageSize))
  const from = p.total === 0 ? 0 : (p.page - 1) * p.pageSize + 1
  const to = Math.min(p.total, p.page * p.pageSize)

  const SortHead = ({ k, label, className }: { k: SortKey; label: string; className?: string }) => (
    <TableHead className={cn("text-xs font-semibold text-muted-foreground", className)}>
      <button type="button" onClick={() => p.onSort(k)} className="inline-flex items-center gap-1 hover:text-foreground">
        {label}
        {p.sort.key === k && (p.sort.dir === "asc" ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
      </button>
    </TableHead>
  )

  return (
    <div>
      <div className="overflow-hidden rounded-2xl border bg-white">
        <Table className="min-w-[700px] table-fixed">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="h-11 w-11 pl-4">
                <Checkbox checked={headerChecked} onCheckedChange={(c) => p.onToggleAll(c === true)} aria-label="Chọn tất cả trên trang" />
              </TableHead>
              <SortHead k="word" label="Từ" className="w-[24%]" />
              <SortHead k="meaning" label="Nghĩa" className="w-[18%]" />
              <SortHead k="topic" label="Chủ đề" className="w-[16%]" />
              <SortHead k="level" label="Cấp" className="w-[8%]" />
              <TableHead className="text-xs font-semibold text-muted-foreground">Âm thanh</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>

          <TableBody>
            {p.words.map((w) => {
              const st = STATUS_UI[w.audio_status]
              const isSelected = p.selected.has(w.id)
              return (
                <TableRow
                  key={w.id}
                  tabIndex={0}
                  aria-label={`Xem thông tin từ ${w.word}`}
                  className={cn("h-[53px] cursor-pointer", isSelected && "bg-green-50 dark:bg-green-950/40")}
                  onClick={(event) => {
                    if (event.target instanceof Element && event.target.closest("button")) return
                    p.onOpenWord(w.id)
                  }}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault()
                      p.onOpenWord(w.id)
                    }
                  }}
                >
                  <TableCell className="pl-4">
                    <Checkbox checked={isSelected} onCheckedChange={() => p.onToggle(w.id)} aria-label={`Chọn ${w.word}`} />
                  </TableCell>

                  <TableCell>
                    <div className="flex items-center gap-2.5">
                      {w.image_path ? (
                        <img src={w.image_path} alt="" className="size-8 rounded-md object-cover" />
                      ) : (
                        <span className="size-8 shrink-0 rounded-md border border-dashed" aria-hidden />
                      )}
                      <span className="truncate font-bold">{w.word}</span>
                    </div>
                  </TableCell>

                  <TableCell className="truncate">{w.meaning}</TableCell>
                  <TableCell className="truncate">{w.topic_name}</TableCell>
                  <TableCell>{w.level}</TableCell>

                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="icon"
                        className="size-7 rounded-full"
                        disabled={w.audio_status !== "ready"}
                        onClick={() => p.onPlay(w)}
                        aria-label={`Nghe ${w.word}`}
                      >
                        <Play className="size-3.5" />
                      </Button>
                      <Badge variant="secondary" className={cn("rounded-full px-2.5 text-[11px] font-bold", st.className)}>
                        {st.label}
                      </Badge>
                      {(w.audio_status as AudioStatusType) === "error" && (
                        <Button variant="outline" size="sm" className="h-6 px-2 text-[11px]" onClick={() => p.onRegenerate(w.id)}>
                          Thử lại
                        </Button>
                      )}
                    </div>
                  </TableCell>

                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="size-8" aria-label={`Tùy chọn cho ${w.word}`}>
                          <MoreHorizontal className="size-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => p.onOpenWord(w.id)}>
                          <Pencil className="size-4" /> Sửa từ
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => p.onRegenerate(w.id)} disabled={w.audio_status === "generating"}>
                          <RefreshCw className="size-4" /> Tạo lại âm thanh
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => p.onDelete(w.id)} className="text-red-600 focus:text-red-600">
                          <Trash2 className="size-4" /> Xóa
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              )
            })}

            {p.words.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="h-32 text-center text-muted-foreground">
                  Không có từ nào khớp. Thử đổi bộ lọc, hoặc thêm từ mới / nhập từ file Excel.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Phân trang */}
      <div className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
        <span className="flex-1">{from}–{to} trên {p.total.toLocaleString("vi-VN")} từ</span>
        <Select value={String(p.pageSize)} onValueChange={(v) => p.onPageSize(Number(v))}>
          <SelectTrigger className="h-8 w-[112px] bg-white"><SelectValue /></SelectTrigger>
          <SelectContent>
            {p.pageSizes.map((s) => <SelectItem key={s} value={String(s)}>{s} / trang</SelectItem>)}
          </SelectContent>
        </Select>
        <span className="px-1">Trang {p.page}/{totalPages}</span>
        <Button variant="outline" size="icon" className="size-8" disabled={p.page <= 1} onClick={() => p.onPage(p.page - 1)} aria-label="Trang trước">
          <ChevronLeft className="size-4" />
        </Button>
        <Button variant="outline" size="icon" className="size-8" disabled={p.page >= totalPages} onClick={() => p.onPage(p.page + 1)} aria-label="Trang sau">
          <ChevronRight className="size-4" />
        </Button>
      </div>
    </div>
  )
}
