import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { type TopicType, type TopicInputType } from "shared/schema";
import { TOPIC_COLORS } from "shared/schema";

type Props = {
  topic?: TopicType; // có = sửa, không có = tạo mới
  topics: TopicType[];
  onSubmit: (input: TopicInputType) => Promise<void>;
  onDelete: (id: number, moveToId: number | null) => Promise<void>;
  onCancel: () => void;
};

const primaryBtn =
  "h-11 rounded-xl border-2 border-b-4 border-[#176322] bg-[#1f7a2e] font-extrabold text-white hover:bg-[#176322]";

export function TopicPanel({ topic, topics, onSubmit, onDelete, onCancel }: Props) {
  const isEdit = !!topic;
  const [name, setName] = useState(topic?.name ?? "");
  const [color, setColor] = useState<string>(topic?.color ?? TOPIC_COLORS[0].value)
  const [moveTo, setMoveTo] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const trimmed = name.trim();
  const duplicate = topics.some(
    (t) => t.id !== topic?.id && t.name.trim().toLowerCase() === trimmed.toLowerCase(),
  );
  const error = !trimmed ? "Vui lòng nhập tên chủ đề" : duplicate ? "Đã có chủ đề trùng tên" : null;
  const showError = error && (touched || duplicate);

  const others = topics.filter((t) => t.id !== topic?.id);
  const hasWords = (topic?.wordCount ?? 0) > 0;
  const canDelete = hasWords ? moveTo !== "" : true;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (error) return;
    setBusy(true);
    setSubmitError(null);
    try {
      await onSubmit({ name: trimmed, color });
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!topic || !canDelete) return;
    setBusy(true);
    setSubmitError(null);
    try {
      await onDelete(topic.id, hasWords ? Number(moveTo) : null);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="p-6 font-['Baloo_2'] bg-white">
      <h2 className="font-['Baloo_2'] text-2xl font-bold text-[#1d2a1f]">
        {isEdit ? "Sửa chủ đề" : "Thêm chủ đề"}
      </h2>

      <form onSubmit={submit} noValidate>
        <div className="mt-5 space-y-1.5">
          <Label htmlFor="topic-name" className="text-[13px] font-extrabold text-[#3d4a40] font-['Baloo_2']">
            Tên chủ đề
          </Label>
          <Input
            id="topic-name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setSubmitError(null);
            }}
            onBlur={() => setTouched(true)}
            aria-invalid={!!showError}
            aria-describedby={showError ? "topic-name-error" : undefined}
            placeholder="Ví dụ: Đồ dùng học tập"
            className="h-12 w-full max-w-full rounded-xl border-2 border-[#dcdcd4] bg-white px-3.5 text-[15px] font-semibold font-['Baloo_2']"
          />
          {showError && (
            <p id="topic-name-error" className="text-[13px] font-semibold text-[#a3261d]">
              {error}
            </p>
          )}
        </div>

        <div className="mt-5">
          <Label className="text-[13px] font-extrabold text-[#3d4a40]">Màu nhận diện</Label>
          <div className="mt-1.5 flex flex-wrap gap-2" role="radiogroup" aria-label="Màu nhận diện">
            {TOPIC_COLORS.map((c) => {
              const active = c.value === color;
              return (
                <button
                  key={c.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={c.name}
                  onClick={() => setColor(c.value)}
                  className={cn(
                    "size-11 rounded-full border-[3px] border-white ring-2 ring-[#dcdcd4] outline-none focus-visible:ring-[#1f7a2e]",
                    active && "ring-[3px] ring-[#1d2a1f]",
                  )}
                  style={{ backgroundColor: c.value }}
                />
              );
            })}
          </div>
        </div>

        {submitError && (
          <p role="alert" className="mt-3 text-[13px] font-semibold text-[#a3261d]">
            {submitError}
          </p>
        )}

        <div className="mt-7 grid grid-cols-2 gap-3">
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            className="h-11 w-full rounded-xl border-2 border-b-4 border-[#dcdcd4] font-extrabold"
          >
            Hủy
          </Button>
          <Button type="submit" disabled={busy} className={cn(primaryBtn, "w-full")}>
            {isEdit ? "Lưu chủ đề" : "Thêm chủ đề"}
          </Button>
        </div>
      </form>

      {isEdit && (
        <section className="mt-9 rounded-2xl border-2 border-[#f0d0cc] bg-white p-4">
          <h3 className="text-sm font-extrabold text-[#a3261d]">Xóa chủ đề</h3>
          {hasWords ? (
            <>
              <p className="mt-1.5 text-sm leading-relaxed text-[#3d4a40]">
                Chủ đề này có {topic.wordCount} từ. Chuyển các từ sang chủ đề khác trước khi xóa.
              </p>
              {others.length === 0 ? (
                <p className="mt-3 text-sm font-semibold text-[#a3261d]">
                  Hãy tạo thêm một chủ đề khác để chuyển các từ sang.
                </p>
              ) : (
                <div className="mt-3 space-y-1.5">
                  <Label htmlFor="move-to" className="text-[13px] font-extrabold text-[#3d4a40]">
                    Chuyển sang
                  </Label>
                  <Select value={moveTo} onValueChange={setMoveTo}>
                    <SelectTrigger id="move-to" className="h-12 rounded-xl border-2 border-[#dcdcd4] bg-white">
                      <SelectValue placeholder="Chọn chủ đề" />
                    </SelectTrigger>
                    <SelectContent>
                      {others.map((t) => (
                        <SelectItem key={t.id} value={String(t.id)}>
                          {t.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </>
          ) : (
            <p className="mt-1.5 text-sm leading-relaxed text-[#3d4a40]">
              Chủ đề này chưa có từ nào, có thể xóa ngay.
            </p>
          )}
          <Button
            type="button"
            variant="outline"
            disabled={busy || !canDelete || (hasWords && others.length === 0)}
            onClick={remove}
            className="mt-3.5 h-11 w-full rounded-xl border-2 border-b-4 border-[#e7b4b0] bg-white font-extrabold text-[#a3261d] hover:bg-[#fdf4f3] hover:text-[#a3261d]"
          >
            {hasWords ? "Chuyển từ và xóa" : "Xóa chủ đề"}
          </Button>
        </section>
      )}
    </div>
  );
}
