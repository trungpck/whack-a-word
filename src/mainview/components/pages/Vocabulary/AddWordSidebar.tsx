import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {electrobun} from "@/lib/electrobun"
import { cn } from "@/lib/utils"
import {
  type AudioModeType,
  type LevelType,
  type NewWordPayloadType,
  type TopicType,
  type WordType,
} from "shared/schema"
const LEVELS: LevelType[] = [1, 2, 3, 4, 5]

const AUDIO_MODES: { value: AudioModeType; label: string }[] = [
  { value: "auto", label: "Tự tạo" },
  { value: "record", label: "Thu âm" },
  { value: "upload", label: "Tải file" },
]

// Nút "chunky" kiểu Duolingo: viền dưới dày, nhấn xuống khi click
const chunky =
  "rounded-xl border-2 font-bold shadow-[0_4px_0_0_rgba(0,0,0,0.12)] active:translate-y-0.5 active:shadow-[0_2px_0_0_rgba(0,0,0,0.12)] transition-all"

const readImageAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result)
      else reject(new Error("Không thể đọc dữ liệu ảnh"))
    }
    reader.onerror = () => reject(reader.error ?? new Error("Không thể đọc dữ liệu ảnh"))
    reader.readAsDataURL(file)
  })

type AddWordSidebarProps = {
  onSave: (payload: NewWordPayloadType) => Promise<void>
  onCancel: () => void
  initialWord?: WordType
  initialTopicId?: number
  onDelete?: () => void
}
const rpc = electrobun.rpc;
export function AddWordSidebar({ onSave, onCancel, initialWord, initialTopicId, onDelete }: AddWordSidebarProps) {
  const [word, setWord] = useState(initialWord?.word ?? "")
  const [meaning, setMeaning] = useState(initialWord?.meaning ?? "")
  const [topics, setTopics] = useState<TopicType[]>([])
  const [topicId, setTopicId] = useState<number | undefined>(initialWord?.topic_id ?? initialTopicId)
  const [topicLoading, setTopicLoading] = useState(true)
  const [topicError, setTopicError] = useState("")
  const [level, setLevel] = useState<LevelType>(initialWord?.level ?? 1)

  const [audioMode, setAudioMode] = useState<AudioModeType>(
    initialWord?.audio_source === "recorded"
      ? "record"
      : initialWord?.audio_source === "uploaded"
        ? "upload"
        : "auto",
  )
  const [audioBlob, setAudioBlob] = useState<Blob | undefined>()
  const [audioChanged, setAudioChanged] = useState(false)
  const [recording, setRecording] = useState(false)
  const [saving, setSaving] = useState(false)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const audioFileRef = useRef<HTMLInputElement>(null)

  const [imageFile, setImageFile] = useState<File | undefined>()
  const [imagePreview, setImagePreview] = useState<string | undefined>(initialWord?.image_path ?? undefined)
  const [imageError, setImageError] = useState("")
  const [dragging, setDragging] = useState(false)
  const imageInputRef = useRef<HTMLInputElement>(null)
 
  useEffect(() => {
    let active = true

    const loadTopics = async () => {
      if (!rpc) {
        setTopicLoading(false)
        setTopicError("Không thể kết nối cơ sở dữ liệu")
        return
      }

      try {
        const result = await rpc.request.getTopics({})
        if (active) setTopics(result)
      } catch (error) {
        console.error("Could not load topics:", error)
        if (active) setTopicError("Không thể tải danh sách chủ đề")
      } finally {
        if (active) setTopicLoading(false)
      }
    }

    void loadTopics()
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!imageFile) return
    const url = URL.createObjectURL(imageFile)
    setImagePreview(url)
    return () => URL.revokeObjectURL(url)
  }, [imageFile])
  
  const handleAudioMode = async (mode: AudioModeType) => {
    setAudioMode(mode)
    if (mode === "upload") {
      setAudioChanged(true)
      setAudioBlob(undefined)
      audioFileRef.current?.click()
      return
    }
    setAudioChanged(true)
    setAudioBlob(undefined)
    if (mode === "record") await toggleRecording(true)
  }

  const toggleRecording = async (forceStart = false) => {
    if (recording && !forceStart) {
      recorderRef.current?.stop()
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const recorder = new MediaRecorder(stream)
      const chunks: Blob[] = []
      recorder.ondataavailable = (e) => chunks.push(e.data)
      recorder.onstop = () => {
        setAudioBlob(new Blob(chunks, { type: "audio/webm" }))
        stream.getTracks().forEach((t) => t.stop())
        setRecording(false)
      }
      recorder.start()
      recorderRef.current = recorder
      setRecording(true)
    } catch {
      setAudioMode("auto")
    }
  }

  const handlePreview = () => {
    if (audioBlob) {
      new Audio(URL.createObjectURL(audioBlob)).play()
      return
    }
    if (!audioChanged && initialWord?.audio_path) {
      new Audio(initialWord.audio_path).play()
      return
    }
    if (!word.trim()) return
    const utter = new SpeechSynthesisUtterance(word)
    utter.lang = "en-US"
    speechSynthesis.speak(utter)
  }

  const pickImage = (file?: File) => {
    if (file?.type.startsWith("image/")) {
      setImageError("")
      setImageFile(file)
    }
  }

  const selectedTopic = topics.find((item) => item.id === topicId)
  const canSave = word.trim() !== "" && meaning.trim() !== "" && topicId !== undefined

  const handleSave = async () => {
    if (!canSave || topicId === undefined) return
    const audioSource = audioChanged
      ? audioMode === "record" ? "recorded" : audioMode === "upload" ? "uploaded" : "tts"
      : initialWord?.audio_source ?? (audioMode === "record" ? "recorded" : audioMode === "upload" ? "uploaded" : "tts")
    const audioStatus = audioBlob
      ? "ready"
      : audioChanged
        ? audioMode === "auto" ? "generating" : "missing"
        : initialWord?.audio_status ?? (audioMode === "auto" ? "generating" : "missing")
    setSaving(true)
    setImageError("")
    let imageUrl = initialWord?.image_path?.startsWith("blob:")
      ? ""
      : initialWord?.image_path ?? ""
    if (imageFile) {
      try {
        imageUrl = await readImageAsDataUrl(imageFile)
      } catch (error) {
        console.error("Could not read the selected image:", error)
        setImageError("Không thể lưu ảnh. Hãy thử chọn ảnh khác.")
        setSaving(false)
        return
      }
    }

    try {
      await onSave({
      word: word.trim(),
      meaning: meaning.trim(),
      topic: selectedTopic?.name ?? "",
      topicId,
      level,
      audioStatus,
      audioSource,
      audioUrl: audioBlob
        ? URL.createObjectURL(audioBlob)
        : audioChanged ? "" : initialWord?.audio_path ?? "",
      imageUrl,
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <aside
      onPaste={(event) => {
        const imageItem = Array.from(event.clipboardData.items).find((item) =>
          item.type.startsWith("image/"),
        )
        const pastedImage = imageItem?.getAsFile()
        if (pastedImage) {
          event.preventDefault()
          pickImage(pastedImage)
        }
      }}
      className="fixed inset-y-0 right-0 z-40 flex h-svh w-[min(100vw,340px)] max-w-full flex-col gap-5 overflow-y-auto border-l bg-white p-4 shadow-xl sm:p-6 lg:relative lg:inset-auto lg:h-auto lg:w-[340px] lg:shrink-0 lg:shadow-none"
    >
      <h2 className="text-xl font-extrabold">{initialWord ? "Chỉnh sửa từ" : "Thêm từ mới"}</h2>

      {initialWord && (
        <section className="space-y-1 rounded-xl border bg-stone-50 p-3 text-xs">
          <p><span className="font-bold">Mã từ:</span> {initialWord.id}</p>
          <p><span className="font-bold">Trạng thái âm thanh:</span> {initialWord.audio_status}</p>
          <p><span className="font-bold">Nguồn âm thanh:</span> {initialWord.audio_source}</p>
          {initialWord.audio_path && (
            <audio controls src={initialWord.audio_path} className="mt-2 w-full" aria-label={`Âm thanh của ${initialWord.word}`} />
          )}
          {initialWord.created_at > 0 && (
            <p>
              <span className="font-bold">Ngày tạo:</span>{" "}
              {new Date(initialWord.created_at * 1000).toLocaleString("vi-VN")}
            </p>
          )}
        </section>
      )}

      <div className="space-y-2">
        <Label htmlFor="word" className="text-xs font-semibold">Từ tiếng Anh</Label>
        <Input
          id="word"
          value={word}
          onChange={(e) => setWord(e.target.value)}
          className="h-12 rounded-xl border-2 text-base"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="meaning" className="text-xs font-semibold">Nghĩa tiếng Việt</Label>
        <Input
          id="meaning"
          value={meaning}
          onChange={(e) => setMeaning(e.target.value)}
          className="h-12 rounded-xl border-2 text-base"
        />
      </div>

      <div className="space-y-2">
        <Label className="text-xs font-semibold">Chủ đề</Label>
        <Select
          value={topicId?.toString()}
          onValueChange={(value) => setTopicId(Number(value))}
        >
          <SelectTrigger className="h-12 w-full rounded-xl border-2 text-base">
            <SelectValue placeholder={topicLoading ? "Đang tải chủ đề..." : "Chọn chủ đề"} />
          </SelectTrigger>
          <SelectContent>
            {topics.map((item) => (
              <SelectItem key={item.id} value={item.id.toString()}>
                <span className="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="size-3 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  {item.name}
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {topicError && (
          <p className="text-xs font-semibold text-red-600">{topicError}</p>
        )}
        {!topicLoading && !topicError && topics.length === 0 && (
          <p className="text-xs text-muted-foreground">Chưa có chủ đề trong cơ sở dữ liệu</p>
        )}
      </div>

      <div className="space-y-2">
        <Label className="text-xs font-semibold">Cấp độ</Label>
        <div className="flex gap-2.5">
          {LEVELS.map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setLevel(l)}
              className={cn(
                "size-10 rounded-xl border-2 text-sm font-bold transition-colors",
                level === l
                  ? "border-green-600 bg-green-100 text-green-900"
                  : "border-border bg-white hover:bg-muted"
              )}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <Label className="text-xs font-semibold">Âm thanh</Label>
        <div className="grid grid-cols-3 gap-2">
          {AUDIO_MODES.map((m) => {
            const active = audioMode === m.value
            return (
              <Button
                key={m.value}
                type="button"
                variant="outline"
                onClick={() => (m.value === "record" && recording ? toggleRecording() : handleAudioMode(m.value))}
                className={cn(
                  chunky,
                  "h-10 px-2 text-sm",
                  active ? "border-green-600 bg-green-100 text-green-900 hover:bg-green-100" : "bg-white"
                )}
              >
                {m.value === "record" && recording ? "Dừng" : m.label}
              </Button>
            )
          })}
        </div>
        <input
          ref={audioFileRef}
          type="file"
          accept="audio/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) {
              setAudioBlob(file)
              setAudioChanged(true)
            }
          }}
        />
        <Button
          type="button"
          variant="outline"
          onClick={handlePreview}
          className={cn(chunky, "h-11 w-full bg-white")}
        >
          Nghe thử
        </Button>
      </div>

      <div className="space-y-2">
        <Label className="text-xs font-semibold">Hình minh họa</Label>
        <div
          role="button"
          tabIndex={0}
          onClick={() => imageInputRef.current?.click()}
          onKeyDown={(e) => e.key === "Enter" && imageInputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragging(false)
            pickImage(e.dataTransfer.files[0])
          }}
          className={cn(
            "flex h-[70px] cursor-pointer items-center justify-center overflow-hidden rounded-xl border-2 border-dashed text-sm text-muted-foreground transition-colors",
            dragging && "border-green-600 bg-green-50"
          )}
        >
          {imagePreview ? (
            <img src={imagePreview} alt="Hình minh họa" className="h-full w-full object-cover" />
          ) : (
            "Kéo thả, dán (Ctrl+V) hoặc chọn ảnh"
          )}
        </div>
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => pickImage(e.target.files?.[0])}
        />
        {imageError && <p role="alert" className="text-xs font-semibold text-red-600">{imageError}</p>}
      </div>

      {initialWord && onDelete && (
        <Button
          type="button"
          variant="outline"
          onClick={onDelete}
          className="h-11 w-full rounded-xl border-2 border-red-200 font-bold text-red-600 hover:bg-red-50"
        >
          Xóa từ
        </Button>
      )}

      <div className="mt-auto grid grid-cols-[1fr_1.4fr] gap-3 pt-2">
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          className={cn(chunky, "h-12 bg-white")}
        >
          Hủy
        </Button>
        <Button
          type="button"
          onClick={() => void handleSave()}
          disabled={!canSave || saving}
          className={cn(
            chunky,
            "h-12 border-green-800/40 bg-green-600 text-white hover:bg-green-600/90 disabled:opacity-50"
          )}
        >
          {saving ? "Đang lưu..." : initialWord ? "Lưu thay đổi" : "Lưu từ"}
        </Button>
      </div>
    </aside>
  )
}
