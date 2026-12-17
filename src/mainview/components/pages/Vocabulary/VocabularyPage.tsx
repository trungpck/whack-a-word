import { useEffect, useMemo, useRef, useState } from "react"
import { useLocation } from "react-router"
import { AlertTriangle, FileSpreadsheet, Plus, Search, Trash2, Upload } from "lucide-react"
import { ToastContainer, toast } from "react-toastify"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { AddWordSidebar } from "./AddWordSidebar"
import { ExcelImportReview, type ImportPreviewRow } from "./ExcelImportReview"
import { AudioProgress, BulkActionBar, FilterBar, type StatusFilter } from "./VocabularyToolbar"
import { VocabularyTable } from "./VocabularyTable"
import { buildVocabularyTemplateXlsx, parseVocabularyFileRows } from "shared/excel"
import {
  type AudioStatusType,
  type LevelType,
  type NewWordPayloadType,
  type SortKey,
  type SortState,
  type TopicType,
  type WordType,
} from "shared/schema"
import { electrobun } from "@/lib/electrobun"

const PAGE_SIZES = [10, 25, 50]

type Word = {
  id: string
  word: string
  meaning: string
  topic: string
  topicId: number | null
  level: LevelType
  audioStatus: AudioStatusType
  audioSource: WordType["audio_source"]
  audioUrl?: string
  imageUrl?: string
  createdAt: number
}

const fromDatabaseWord = (databaseWord: WordType): Word => ({
  id: databaseWord.id,
  word: databaseWord.word,
  meaning: databaseWord.meaning,
  topic: databaseWord.topic_name ?? "",
  topicId: databaseWord.topic_id,
  level: databaseWord.level,
  audioStatus: databaseWord.audio_status,
  audioSource: databaseWord.audio_source ?? "tts",
  audioUrl: databaseWord.audio_path || undefined,
  imageUrl: databaseWord.image_path || undefined,
  createdAt: databaseWord.created_at,
})

const toDatabaseWord = (word: Word): WordType => ({
  id: word.id,
  word: word.word,
  meaning: word.meaning,
  topic_id: word.topicId,
  topic_name: word.topic || null,
  level: word.level,
  audio_status: word.audioStatus,
  audio_source: word.audioSource,
  audio_path: word.audioUrl ?? null,
  image_path: word.imageUrl ?? null,
  created_at: word.createdAt,
})

export default function VocabularyPage() {
  const location = useLocation()
  const addWordTopicId = (location.state as { addWordTopicId?: number } | null)?.addWordTopicId
  const viewTopicName = (location.state as { viewTopicName?: string } | null)?.viewTopicName
  const [words, setWords] = useState<Word[]>([])
  const [topicsList, setTopicsList] = useState<TopicType[]>([])
  const [topicNames, setTopicNames] = useState<string[]>([])
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [initialTopicId, setInitialTopicId] = useState<number | undefined>(addWordTopicId)
  const [editingWordId, setEditingWordId] = useState<string | null>(null)
  const [importReview, setImportReview] = useState<{ fileName: string; rows: ImportPreviewRow[] } | null>(null)
  const [deleteDialog, setDeleteDialog] = useState<{ ids: string[]; description: string } | null>(null)

  // bộ lọc / sắp xếp / phân trang
  const [query, setQuery] = useState("")
  const [status, setStatus] = useState<StatusFilter>("all")
  const [topic, setTopic] = useState("all")
  const [level, setLevel] = useState("all")
  const [sort, setSort] = useState<SortState>({ key: "word", dir: "asc" })
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(PAGE_SIZES[0])

  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [batchTotal, setBatchTotal] = useState(0)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let active = true
    const rpc = electrobun.rpc

    async function loadDatabaseWords() {
      if (!rpc) return
      try {
        const [topics, databaseWords] = await Promise.all([
          rpc.request.getTopics({}),
          rpc.request.getWords({}),
        ])
        if (!active) return

        setTopicsList(topics)
        setTopicNames(topics.map((topic) => topic.name))
        setWords(databaseWords.map(fromDatabaseWord))
      } catch (error) {
        console.error("Could not load vocabulary:", error)
      }
    }

    void loadDatabaseWords()
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (addWordTopicId === undefined) return
    const selectedTopic = topicsList.find((item) => item.id === addWordTopicId)
    if (!selectedTopic) return

    setInitialTopicId(selectedTopic.id)
    setTopic(selectedTopic.name)
    setEditingWordId(null)
    setSidebarOpen(true)
    setPage(1)
  }, [addWordTopicId, topicsList])

  useEffect(() => {
    if (!viewTopicName) return
    setTopic(viewTopicName)
    setStatus("all")
    setLevel("all")
    setPage(1)
  }, [viewTopicName])

  // Đổi bộ lọc => về trang 1 và bỏ chọn
  const changeFilter = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v)
    setPage(1)
    setSelected(new Set())
  }

  /* ---------- Dữ liệu hiển thị ---------- */
  const counts = useMemo(() => {
    const c: Record<StatusFilter, number> = { all: words.length, ready: 0, generating: 0, missing: 0, error: 0 }
    words.forEach((x) => c[x.audioStatus]++)
    return c
  }, [words])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const rows = words.filter(
      (x) =>
        (status === "all" || x.audioStatus === status) &&
        (topic === "all" || x.topic === topic) &&
        (level === "all" || x.level === Number(level)) &&
        (!q || x.word.toLowerCase().includes(q) || x.meaning.toLowerCase().includes(q))
    )
    const dir = sort.dir === "asc" ? 1 : -1
    return rows.sort((a, b) => {
      const av = a[sort.key], bv = b[sort.key]
      return (typeof av === "number" ? av - (bv as number) : String(av).localeCompare(String(bv), "vi")) * dir
    })
  }, [words, query, status, topic, level, sort])

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage = Math.min(page, totalPages)
  const pageRows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)
  const editingWord = editingWordId
    ? words.find((word) => word.id === editingWordId)
    : undefined

  const openNewWord = () => {
    setEditingWordId(null)
    setInitialTopicId(undefined)
    setSidebarOpen(true)
  }

  const openWordEditor = (id: string) => {
    setEditingWordId(id)
    setSidebarOpen(true)
  }

  const closeWordSidebar = () => {
    setSidebarOpen(false)
    setEditingWordId(null)
    setInitialTopicId(undefined)
  }

  /* ---------- Chọn dòng ---------- */
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })

  const toggleAll = (checked: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev)
      pageRows.forEach((r) => (checked ? next.add(r.id) : next.delete(r.id)))
      return next
    })

  /* ---------- Âm thanh ---------- */
  const queueAudio = async (ids: string[]) => {
    const targets = words.filter((x) => ids.includes(x.id) && x.audioStatus !== "generating")
    if (targets.length === 0) return
    const rpc = electrobun.rpc
    if (!rpc) {
      toast.error("Không thể kết nối cơ sở dữ liệu")
      return
    }

    const targetIds = targets.map((word) => word.id)
    try {
      await rpc.request.updateWordsAudioStatus({
        ids: targetIds,
        audioStatus: "generating",
      })
    } catch (error) {
      console.error("Could not mark words as generating:", error)
      toast.error("Không thể cập nhật trạng thái âm thanh trong cơ sở dữ liệu")
      return
    }
    const queuedIds = new Set(targetIds)
    setWords((prev) => prev.map((x) => (
      queuedIds.has(x.id) ? { ...x, audioStatus: "generating" } : x
    )))
    setBatchTotal((t) => t + queuedIds.size)
  }

  const stopGenerating = async () => {
    const rpc = electrobun.rpc
    const generatingIds = words.filter((x) => x.audioStatus === "generating").map((x) => x.id)
    if (!rpc || generatingIds.length === 0) return

    try {
      await rpc.request.updateWordsAudioStatus({
        ids: generatingIds,
        audioStatus: "missing",
      })
    } catch (error) {
      console.error("Could not reset audio statuses:", error)
      toast.error("Không thể cập nhật trạng thái cho các từ")
      return
    }
    const stoppedIds = new Set(generatingIds)
    setWords((prev) => prev.map((x) => (
      stoppedIds.has(x.id) ? { ...x, audioStatus: "missing" } : x
    )))
  }

  // This demo timer stands in for the audio-generation result until a generator is connected.
  const pendingAudioId = words.find((x) => x.audioStatus === "generating")?.id
  const isGenerating = counts.generating > 0
  useEffect(() => {
    if (!pendingAudioId) {
      setBatchTotal(0)
      return
    }

    let active = true
    const timer = setTimeout(async () => {
      try {
        const rpc = electrobun.rpc
        if (!rpc) throw new Error("Bun RPC is not available")
        await rpc.request.updateWordAudioStatus({
          id: pendingAudioId,
          audioStatus: "ready",
        })
        if (active) {
          setWords((prev) => prev.map((word) => (
            word.id === pendingAudioId ? { ...word, audioStatus: "ready" } : word
          )))
        }
      } catch (error) {
        console.error(`Could not save audio status for word ${pendingAudioId}:`, error)
        if (active) {
          toast.error("Không thể lưu trạng thái âm thanh vào cơ sở dữ liệu")
          setWords((prev) => prev.map((word) => (
            word.id === pendingAudioId ? { ...word, audioStatus: "error" } : word
          )))
        }
      }
    }, 700)

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [pendingAudioId])

  const total = Math.max(batchTotal, counts.generating)

  const play = (word: Word) => {
    if (word.audioUrl) return void new Audio(word.audioUrl).play()
    const u = new SpeechSynthesisUtterance(word.word) // dự phòng khi dữ liệu mẫu chưa có file
    u.lang = "en-US"
    speechSynthesis.speak(u)
  }

  /* ---------- Thêm / xóa / sửa hàng loạt ---------- */
  const removeWords = async (ids: string[]) => {
    const rpc = electrobun.rpc
    if (ids.length === 0) return
    if (!rpc) {
      toast.error("Không thể kết nối cơ sở dữ liệu")
      return
    }

    try {
      await rpc.request.deleteWords({ ids })
      const deleted = new Set(ids)
      setWords((prev) => prev.filter((x) => !deleted.has(x.id)))
      setSelected((prev) => new Set([...prev].filter((id) => !deleted.has(id))))
      if (editingWordId && deleted.has(editingWordId)) closeWordSidebar()
    } catch (error) {
      console.error("Could not delete words:", error)
      toast.error("Không thể xóa từ khỏi cơ sở dữ liệu")
    }
  }

  const confirmDelete = (ids: string[], description: string) => {
    if (ids.length === 0) return
    setDeleteDialog({ ids, description })
  }

  const deleteSelected = () => {
    confirmDelete([...selected], `Bạn có chắc muốn xóa ${selected.size} từ đã chọn?`)
  }

  const changeTopicSelected = (t: string) =>
    setWords((prev) => prev.map((x) => (selected.has(x.id) ? { ...x, topic: t } : x)))

  const handleSave = async (p: NewWordPayloadType) => {
    const rpc = electrobun.rpc
    if (!rpc) {
      toast.error("Không thể kết nối cơ sở dữ liệu")
      return
    }

    try {
      const input = {
        word: p.word,
        meaning: p.meaning,
        topicId: p.topicId,
        level: p.level,
        audioStatus: p.audioStatus,
        audioSource: p.audioSource,
        audioPath: p.audioUrl,
        imagePath: p.imageUrl,
      }
      const databaseWord = editingWordId
        ? await rpc.request.updateWord({ id: editingWordId, ...input })
        : await rpc.request.createWord(input)
      const savedWord = fromDatabaseWord(databaseWord)

      setWords((prev) => editingWordId
        ? prev.map((word) => word.id === editingWordId ? savedWord : word)
        : [...prev, savedWord])
      if (p.audioStatus === "generating") setBatchTotal((t) => t + 1)
      toast.success(editingWordId ? "Đã cập nhật từ vựng" : "Đã thêm từ mới")
      closeWordSidebar()
    } catch (error) {
      console.error("Could not save word:", error)
      toast.error(error instanceof Error ? error.message : "Không thể lưu từ vào cơ sở dữ liệu")
    }
  }

  // Excel (.xlsx) / CSV: mỗi dòng [word, meaning, topic, level] (chỉ level có thể bỏ trống)
  const importSpreadsheet = async (file: File) => {
    try {
      const rows = await parseVocabularyFileRows(file)
      const seen = new Set(words.map((x) => `${x.word.toLowerCase()}|${x.meaning.toLowerCase()}`))
      const previewRows: ImportPreviewRow[] = []

      rows.forEach((cells, index) => {
        const word = (cells[0] ?? "").trim()
        const meaning = (cells[1] ?? "").trim()
        const t = (cells[2] ?? "").trim()
        const lv = (cells[3] ?? "").trim() || "1"

        if (word.toLowerCase() === "word") return

        const level = Math.min(5, Math.max(1, Number(lv) || 1)) as LevelType
        if (!word || !meaning || !t) {
          previewRows.push({
            rowNumber: index + 1,
            word,
            meaning,
            topic: t,
            level,
            status: "error",
            reason: "Thiếu từ, nghĩa hoặc chủ đề",
          })
          return
        }

        const key = `${word.toLowerCase()}|${meaning.toLowerCase()}`
        if (seen.has(key)) {
          previewRows.push({
            rowNumber: index + 1,
            word,
            meaning,
            topic: t,
            level,
            status: "duplicate",
            reason: "Đã tồn tại",
          })
          return
        }

        seen.add(key)
        previewRows.push({
          rowNumber: index + 1,
          word,
          meaning,
          topic: t,
          level,
          status: "new",
        })
      })

      setImportReview({ fileName: file.name, rows: previewRows })
    } catch (error) {
      console.error("Could not import spreadsheet:", error)
      toast.error("Không thể đọc tệp Excel/CSV. Vui lòng kiểm tra lại định dạng tệp.")
    }
  }

  const confirmImportReview = async () => {
    if (!importReview) return
    const newRows = importReview.rows.filter((r) => r.status === "new")
    const duplicateCount = importReview.rows.filter((r) => r.status === "duplicate").length
    let errorCount = importReview.rows.filter((r) => r.status === "error").length

    const rpc = electrobun.rpc
    const added: Word[] = []

    if (rpc) {
      const topicIdByName = new Map(
        topicsList.map((item) => [item.name.trim().toLowerCase(), item.id]),
      )

      for (const r of newRows) {
        const topicId = topicIdByName.get(r.topic.trim().toLowerCase())
        if (topicId === undefined) {
          errorCount++
          continue
        }
        try {
          const databaseWord = await rpc.request.createWord({
            word: r.word,
            meaning: r.meaning,
            topicId,
            level: r.level,
            audioStatus: "missing",
            audioSource: "tts",
            audioPath: "",
            imagePath: "",
          })
          added.push(fromDatabaseWord(databaseWord))
        } catch (error) {
          console.error("Could not import word to database:", error)
          errorCount++
        }
      }
    } else {
      for (const r of newRows) {
        added.push({
          id: crypto.randomUUID(),
          word: r.word,
          meaning: r.meaning,
          topic: r.topic,
          topicId: topicsList.find((item) => item.name === r.topic)?.id ?? null,
          level: r.level,
          audioStatus: "missing",
          audioSource: "tts",
          createdAt: Math.floor(Date.now() / 1000),
        })
      }
    }

    if (added.length > 0) {
      setWords((prev) => [...prev, ...added])
    }
    setImportReview(null)
    toast.success(
      `Đã thêm ${added.length} từ mới, ${duplicateCount} từ trùng, ${errorCount} từ lỗi không thêm được.`,
    )
  }

  const downloadExcelTemplate = async () => {
    const rpc = electrobun.rpc
    if (rpc) {
      try {
        const { filePath } = await rpc.request.saveExcelTemplate({ topics: topicNames })
        toast.success(`Đã tạo tệp mẫu Excel: ${filePath}`)
        return
      } catch (error) {
        console.error("Could not save Excel template via RPC:", error)
      }
    }

    const bytes = buildVocabularyTemplateXlsx(topicNames)
    const buffer = new Uint8Array(bytes.length)
    buffer.set(bytes)
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = "mau-nhap-tu-vung.xlsx"
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
    toast.success("Đã tải xuống tệp mẫu mau-nhap-tu-vung.xlsx")
  }

  const onSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }))

  return (
    <div className="flex min-h-full min-w-0 bg-white font-['Baloo_2'] text-[#1d2a1f]">
      <main className="min-w-0 flex-1 space-y-3 p-3 sm:p-4 lg:p-5">
        {importReview ? (
          <ExcelImportReview
            fileName={importReview.fileName}
            existingWords={words.map((x) => ({
              id: x.id,
              word: x.word,
              meaning: x.meaning,
              topic: x.topic,
              level: x.level,
            }))}
            previewRows={importReview.rows}
            onConfirm={confirmImportReview}
            onCancel={() => setImportReview(null)}
          />
        ) : (
          <>
            <header className="mb-3 flex flex-wrap items-center gap-3">
          <h1 className="w-full text-3xl font-['Baloo_2'] font-extrabold sm:w-auto sm:flex-1 sm:text-4xl">Từ vựng</h1>

          <div className="relative w-full sm:w-[220px]">
            <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => changeFilter(setQuery)(e.target.value)}
              placeholder="Tìm từ..."
              className="h-11 w-full rounded-xl border-2 bg-white pl-9"
            />
          </div>

          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void importSpreadsheet(f)
              e.target.value = ""
            }}
          />
          <Button variant="outline" className="h-11 rounded-xl border-2 bg-white font-bold" onClick={() => fileRef.current?.click()}>
            <Upload className="size-4" /> Nhập từ Excel
          </Button>
          <Button
            type="button"
            variant="outline"
            className="h-11 rounded-xl border-2 bg-white font-bold"
            onClick={() => void downloadExcelTemplate()}
          >
            <FileSpreadsheet className="size-4" /> Tải file mẫu Excel
          </Button>

          <Button
            onClick={openNewWord}
            className="h-11 rounded-xl border-2 border-green-800/40 bg-[#1f7a2e] px-5 font-bold text-white shadow-[0_4px_0_0_rgba(0,0,0,0.15)] hover:bg-green-600/90 active:translate-y-0.5 active:shadow-[0_2px_0_0_rgba(0,0,0,0.15)]"
          >
            <Plus className="size-4" /> Thêm từ
          </Button>
        </header>

        <FilterBar
          counts={counts}
          status={status} onStatus={changeFilter(setStatus)}
          topic={topic} onTopic={changeFilter(setTopic)}
          topics={topicNames}
          level={level} onLevel={changeFilter(setLevel)}
        />

        {isGenerating && <AudioProgress done={total - counts.generating} total={total} onStop={stopGenerating} />}

        {selected.size > 0 && (
          <BulkActionBar
            count={selected.size}
            topics={topicNames}
            onGenerate={() => queueAudio([...selected])}
            onChangeTopic={changeTopicSelected}
            onDelete={deleteSelected}
            onClear={() => setSelected(new Set())}
          />
        )}

        <VocabularyTable
          words={pageRows.map(toDatabaseWord)}
          selected={selected}
          onToggle={toggle}
          onToggleAll={toggleAll}
          sort={sort}
          onSort={onSort}
          onPlay={(row) => {
            const word = words.find((item) => item.id === row.id)
            if (word) play(word)
          }}
          onOpenWord={openWordEditor}
          onRegenerate={(id) => queueAudio([id])}
          onDelete={(id) => {
            const word = words.find((item) => item.id === id)
            confirmDelete([id], `Bạn có chắc muốn xóa từ "${word?.word ?? ""}" khỏi cơ sở dữ liệu?`)
          }}
          total={filtered.length}
          page={safePage}
          pageSize={pageSize}
          pageSizes={PAGE_SIZES}
          onPage={setPage}
          onPageSize={(s) => { setPageSize(s); setPage(1) }}
        />
          </>
        )}
      </main>

      {sidebarOpen && (
        <>
          <button
            type="button"
            aria-label={editingWord ? "Đóng bảng sửa từ" : "Đóng bảng thêm từ"}
            className="fixed inset-0 z-30 bg-black/30 lg:hidden"
            onClick={closeWordSidebar}
          />
          <AddWordSidebar
            key={editingWordId ?? `new-${initialTopicId ?? "all"}`}
            initialWord={editingWord ? toDatabaseWord(editingWord) : undefined}
            initialTopicId={editingWord ? undefined : initialTopicId}
            onSave={handleSave}
            onCancel={closeWordSidebar}
            onDelete={editingWord
              ? () => confirmDelete([editingWord.id], `Bạn có chắc muốn xóa từ "${editingWord.word}" khỏi cơ sở dữ liệu?`)
              : undefined}
          />
        </>
      )}
      {deleteDialog && (
        <div className="fixed inset-0 z-[9999] grid place-items-center p-4">
          <section
            aria-labelledby="delete-confirmation-title"
            aria-describedby="delete-confirmation-description"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl border border-red-100 bg-white p-6 font-['Baloo_2'] text-[#1d2a1f] shadow-2xl"
            role="alertdialog"
          >
            <div className="mb-4 flex size-12 items-center justify-center rounded-full bg-red-50 text-red-600">
              <AlertTriangle className="size-6" />
            </div>
            <h2 id="delete-confirmation-title" className="text-xl font-extrabold">
              Xác nhận xóa
            </h2>
            <p id="delete-confirmation-description" className="mt-2 text-sm text-muted-foreground">
              {deleteDialog.description} Thao tác này không thể hoàn tác.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                className="rounded-xl border-2 font-bold"
                onClick={() => setDeleteDialog(null)}
              >
                Hủy
              </Button>
              <Button
                type="button"
                className="rounded-xl bg-red-600 font-bold text-white hover:bg-red-700"
                onClick={() => {
                  const ids = deleteDialog.ids
                  setDeleteDialog(null)
                  void removeWords(ids)
                }}
              >
                <Trash2 className="size-4" />
                Xóa
              </Button>
            </div>
          </section>
        </div>
      )}
      <ToastContainer
        closeOnClick={false}
        draggable={false}
        hideProgressBar
        limit={1}
        pauseOnFocusLoss={false}
        position="top-center"
      />
    </div>
  )
}
