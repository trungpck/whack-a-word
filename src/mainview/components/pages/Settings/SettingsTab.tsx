import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  DIFFICULTY_PRESETS, type AudioStatus, type Difficulty, type LetterSize, type Settings,
  type SettingsPatch, type Theme,
} from "./Settings";
import type { SettingsApi } from "./api";
import { AboutSection, DataSection } from "./DataSection";
import { PinDialog } from "./PinDialogs";
import { Row, Section, SliderRow } from "./setting-ui";
import { useSettings, type SaveStatus } from "./useSettings";

const NAV = [
  { id: "game", label: "Luật chơi" },
  { id: "audio", label: "Âm thanh" },
  { id: "display", label: "Giao diện cho trẻ" },
  { id: "security", label: "Quản trị" },
  { id: "data", label: "Dữ liệu" },
  { id: "about", label: "Thông tin" },
];

const STATUS_TEXT: Record<SaveStatus, string> = {
  idle: "", saving: "Đang lưu…", saved: "Đã lưu", error: "Không lưu được",
};

type Update = (p: SettingsPatch) => void;

/** Nội dung tab "Cài đặt" (không có header/thanh tab của app). */
export function SettingsTab({ api }: { api: SettingsApi }) {
  const { settings, update, status, retry, setSettings } = useSettings(api);
  if (!settings) return <div className="p-10 text-stone-500">Đang tải…</div>;

  return (
    <div className="flex h-full min-h-0 bg-stone-50 text-stone-900">
      <nav aria-label="Nhóm cài đặt" className="w-52 flex-none p-6 pr-2">
        <ul className="sticky top-6 grid gap-1">
          {NAV.map((n) => (
            <li key={n.id}>
              <button type="button" className="h-10 w-full rounded-lg px-3 text-left font-bold text-stone-700 hover:bg-white"
                onClick={() => document.getElementById(n.id)?.scrollIntoView({ behavior: "smooth", block: "start" })}>
                {n.label}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <div className="min-h-0 flex-1 overflow-y-auto p-6 pl-4">
        <div className="mx-auto grid max-w-3xl gap-5">
          <div className="flex items-center gap-3">
            <h1 className="flex-1 text-2xl font-extrabold">Cài đặt</h1>
            <span aria-live="polite" className={`text-sm ${status === "error" ? "text-red-700" : "text-stone-600"}`}>
              {STATUS_TEXT[status]}
            </span>
            {status === "error" && <Button size="sm" variant="outline" onClick={retry}>Thử lại</Button>}
          </div>

          <GameSection s={settings} update={update} />
          <AudioSection api={api} s={settings} update={update} />
          <DisplaySection s={settings} update={update} />
          <SecuritySection api={api} s={settings} update={update} onPinChanged={() => api.getSettings().then(setSettings)} />
          <DataSection api={api} onSettingsReset={setSettings} />
          <AboutSection api={api} />
        </div>
      </div>
    </div>
  );
}

/* ---------- 1. Luật chơi ---------- */

function GameSection({ s, update }: { s: Settings; update: Update }) {
  const g = s.game;
  const onDifficulty = (v: string) => {
    if (v !== "custom") update({ game: DIFFICULTY_PRESETS[v as keyof typeof DIFFICULTY_PRESETS] });
  };
  return (
    <Section id="game" title="Luật chơi mặc định"
      description="Áp dụng cho mọi bộ câu hỏi. Từng bộ có thể ghi đè thời gian và số chuột.">
      <Row label="Độ khó nhanh" hint="Tự đặt số chuột và thời gian cho mỗi câu.">
        <Select value={g.difficulty} onValueChange={onDifficulty}>
          <SelectTrigger className="h-11 w-44" aria-label="Độ khó"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="easy">Dễ</SelectItem>
            <SelectItem value="normal">Vừa</SelectItem>
            <SelectItem value="hard">Khó</SelectItem>
            <SelectItem value="custom" disabled>Tùy chỉnh</SelectItem>
          </SelectContent>
        </Select>
      </Row>
      <SliderRow label="Thời gian mỗi câu" value={g.secondsPerQuestion} min={2} max={20}
        format={(v) => `${v} giây`} onChange={(v) => update({ game: { secondsPerQuestion: v } })} />
      <SliderRow label="Số chuột mỗi lượt" value={g.mice} min={1} max={Math.min(4, g.holes)}
        onChange={(v) => update({ game: { mice: v } })} />
      <SliderRow label="Số hố" value={g.holes} min={4} max={9}
        onChange={(v) => update({ game: { holes: v } })} />
      <SliderRow label="Số câu mỗi lượt chơi" value={g.questionsPerRound} min={3} max={50}
        onChange={(v) => update({ game: { questionsPerRound: v } })} />
      <Row label="Xáo thứ tự câu hỏi">
        <Switch checked={g.shuffleQuestions} aria-label="Xáo thứ tự câu hỏi"
          onCheckedChange={(v) => update({ game: { shuffleQuestions: v } })} />
      </Row>
      <Row label="Số mạng" hint="Hết mạng thì kết thúc lượt chơi.">
        <Select value={String(g.lives)} onValueChange={(v) => update({ game: { lives: Number(v) } })}>
          <SelectTrigger className="h-11 w-44" aria-label="Số mạng"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="0">Không giới hạn</SelectItem>
            {[1, 2, 3, 4, 5].map((n) => <SelectItem key={n} value={String(n)}>{n} mạng</SelectItem>)}
          </SelectContent>
        </Select>
      </Row>
      <Row label="Trừ điểm khi đập sai" hint="Tắt đi nếu muốn trẻ chơi thoải mái, không áp lực.">
        <Switch checked={g.wrongPenalty} aria-label="Trừ điểm khi đập sai"
          onCheckedChange={(v) => update({ game: { wrongPenalty: v } })} />
      </Row>
    </Section>
  );
}

/* ---------- 2. Âm thanh ---------- */

function AudioSection({ api, s, update }: { api: SettingsApi; s: Settings; update: Update }) {
  const a = s.audio;
  const [voices, setVoices] = useState<string[]>([]);
  const [previewing, setPreviewing] = useState(false);

  useEffect(() => { api.listVoices().then(setVoices).catch(() => setVoices([])); }, [api]);

  const preview = async () => {
    setPreviewing(true);
    try {
      const audio = new Audio(await api.previewVoice(a.voice, a.speechRate));
      audio.volume = a.volume;
      await audio.play();
    } catch {
      toast.error("Không phát được giọng đọc thử.");
    } finally {
      setPreviewing(false);
    }
  };

  return (
    <Section id="audio" title="Âm thanh">
      <Row label="Đọc từ khi hiện câu hỏi">
        <Switch checked={a.speakWord} aria-label="Đọc từ khi hiện câu hỏi"
          onCheckedChange={(v) => update({ audio: { speakWord: v } })} />
      </Row>
      <Row label="Giọng đọc">
        <Select value={a.voice || "default"} onValueChange={(v) => update({ audio: { voice: v === "default" ? "" : v } })}>
          <SelectTrigger className="h-11 w-52" aria-label="Giọng đọc"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="default">Mặc định</SelectItem>
            {voices.map((v) => <SelectItem key={v} value={v}>{v}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button variant="outline" className="h-11" disabled={previewing} onClick={preview}>Nghe thử</Button>
      </Row>
      <SliderRow label="Tốc độ đọc" hint="Chậm hơn sẽ dễ nghe với trẻ nhỏ." value={a.speechRate}
        min={0.6} max={1.2} step={0.1} format={(v) => `${v.toFixed(1)}×`}
        onChange={(v) => update({ audio: { speechRate: v } })} />
      <SliderRow label="Âm lượng" value={a.volume} min={0} max={1} step={0.05}
        format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => update({ audio: { volume: v } })} />
      <Row label="Hiệu ứng đúng / sai">
        <Switch checked={a.sfx} aria-label="Hiệu ứng đúng sai"
          onCheckedChange={(v) => update({ audio: { sfx: v } })} />
      </Row>
      <Row label="Nhạc nền">
        <Switch checked={a.music} aria-label="Nhạc nền"
          onCheckedChange={(v) => update({ audio: { music: v } })} />
      </Row>
      <AudioGeneration api={api} />
    </Section>
  );
}

/** Tiến độ tạo audio bằng Piper; hỏi lại trạng thái mỗi giây khi worker đang chạy. */
function AudioGeneration({ api }: { api: SettingsApi }) {
  const [st, setSt] = useState<AudioStatus | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const poll = async () => {
    const next = await api.audioStatus();
    setSt(next);
    clearTimeout(timer.current);
    if (next.running) timer.current = setTimeout(poll, 1000);
  };
  useEffect(() => { void poll(); return () => clearTimeout(timer.current); }, [api]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = async (mode: "missing" | "errors" | "all") => {
    await api.queueAudio(mode);
    void poll();
  };

  const done = st && st.total ? (st.done / st.total) * 100 : 0;
  return (
    <div className="py-4">
      <div className="mb-2 flex items-center gap-2">
        <span className="font-bold">Audio phát âm</span>
        {st && (
          <span className="text-sm text-stone-600">
            {st.done}/{st.total} từ đã có
            {st.error > 0 && <> · <span className="text-red-700">{st.error} lỗi</span></>}
          </span>
        )}
        {st?.running && <Badge variant="secondary">Đang tạo…</Badge>}
      </div>
      <Progress value={done} aria-label="Tiến độ tạo audio" />
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="outline" disabled={!st || st.running || st.pending === 0} onClick={() => start("missing")}>
          Tạo audio cho từ còn thiếu{st && st.pending > 0 ? ` (${st.pending})` : ""}
        </Button>
        <Button variant="outline" disabled={!st || st.running || st.error === 0} onClick={() => start("errors")}>
          Thử lại các từ lỗi
        </Button>
        <Button variant="ghost" disabled={!st || st.running}
          onClick={() => confirm("Tạo lại audio cho TẤT CẢ các từ? Việc này có thể mất nhiều phút.") && start("all")}>
          Tạo lại tất cả
        </Button>
      </div>
    </div>
  );
}

/* ---------- 3. Giao diện cho trẻ ---------- */

const LETTER_CLASS: Record<LetterSize, string> = { md: "text-3xl", lg: "text-5xl", xl: "text-7xl" };

function DisplaySection({ s, update }: { s: Settings; update: Update }) {
  const d = s.display;
  return (
    <Section id="display" title="Giao diện cho trẻ">
      <Row label="Cỡ chữ cái" hint="Trẻ nhỏ cần chữ to.">
        <span aria-hidden="true"
          className={`flex h-20 w-20 items-center justify-center rounded-xl border-2 border-dashed border-amber-600 bg-amber-50 font-extrabold text-amber-900 ${LETTER_CLASS[d.letterSize]}`}>
          a
        </span>
        <Select value={d.letterSize} onValueChange={(v) => update({ display: { letterSize: v as LetterSize } })}>
          <SelectTrigger className="h-11 w-40" aria-label="Cỡ chữ"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="md">Vừa</SelectItem>
            <SelectItem value="lg">Lớn</SelectItem>
            <SelectItem value="xl">Rất lớn</SelectItem>
          </SelectContent>
        </Select>
      </Row>
      <Row label="Hiện nghĩa tiếng Việt">
        <Switch checked={d.showMeaning} aria-label="Hiện nghĩa tiếng Việt"
          onCheckedChange={(v) => update({ display: { showMeaning: v } })} />
      </Row>
      <Row label="Hiện hình minh họa">
        <Switch checked={d.showImage} aria-label="Hiện hình minh họa"
          onCheckedChange={(v) => update({ display: { showImage: v } })} />
      </Row>
      <Row label="Nút nghe lại trong lúc chơi">
        <Switch checked={d.showReplayButton} aria-label="Nút nghe lại"
          onCheckedChange={(v) => update({ display: { showReplayButton: v } })} />
      </Row>
      <Row label="Chủ đề màu">
        <Select value={d.theme} onValueChange={(v) => update({ display: { theme: v as Theme } })}>
          <SelectTrigger className="h-11 w-40" aria-label="Chủ đề màu"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="light">Sáng</SelectItem>
            <SelectItem value="dark">Tối</SelectItem>
            <SelectItem value="colorful">Nhiều màu</SelectItem>
          </SelectContent>
        </Select>
      </Row>
      <Row label="Giảm hiệu ứng chuyển động" hint="Dành cho bé dễ bị rối mắt.">
        <Switch checked={d.reduceMotion} aria-label="Giảm hiệu ứng chuyển động"
          onCheckedChange={(v) => update({ display: { reduceMotion: v } })} />
      </Row>
    </Section>
  );
}

/* ---------- 4. Quản trị ---------- */

function SecuritySection({
  api, s, update, onPinChanged,
}: { api: SettingsApi; s: Settings; update: Update; onPinChanged: () => void }) {
  const [pinMode, setPinMode] = useState<"set" | "clear" | null>(null);
  const sec = s.security;
  return (
    <Section id="security" title="Quản trị">
      <Row label="Mã PIN" hint="Hỏi mã khi mở các tab quản trị, để trẻ không vô tình xóa dữ liệu.">
        <Badge variant={sec.pinEnabled ? "default" : "secondary"}>{sec.pinEnabled ? "Đang bật" : "Đang tắt"}</Badge>
        <Button variant="outline" onClick={() => setPinMode("set")}>{sec.pinEnabled ? "Đổi PIN" : "Đặt PIN"}</Button>
        {sec.pinEnabled && <Button variant="ghost" onClick={() => setPinMode("clear")}>Tắt PIN</Button>}
      </Row>
      <Row label="Tên trường / lớp" hint="In ở đầu báo cáo PDF gửi phụ huynh." htmlFor="school-name">
        <Input id="school-name" className="h-11 w-72" maxLength={120} value={sec.schoolName}
          onChange={(e) => update({ security: { schoolName: e.target.value } })} />
      </Row>
      <Row label="Hỏi chọn học sinh khi vào chơi" hint="Tắt đi thì chơi ẩn danh và không ghi lại tiến độ.">
        <Switch checked={sec.askStudentOnStart} aria-label="Hỏi chọn học sinh khi vào chơi"
          onCheckedChange={(v) => update({ security: { askStudentOnStart: v } })} />
      </Row>
      <PinDialog api={api} mode={pinMode} hasPin={sec.pinEnabled} onClose={() => setPinMode(null)}
        onDone={() => { setPinMode(null); onPinChanged(); }} />
    </Section>
  );
}
