import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { notifyAudioSettingsChanged } from "@/lib/audio-settings-events";
import { electrobun } from "@/lib/electrobun";
import { Play, RotateCcw, Save } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
	DEFAULT_SETTINGS,
	DIFFICULTY_PRESETS,
	type LetterSize,
	type Settings,
	type SettingsPatch,
	type Theme,
	applyPatch,
	mergePatch,
	normalizeSettings,
} from "./Settings";
import { Row, Section } from "./setting-ui";
import { applyDisplayToDocument } from "./useSettings";

function getSettingsRpc() {
	const rpc = electrobun.rpc;
	if (!rpc) throw new Error("Bun RPC is not available");
	return rpc;
}

type SaveStatus = "idle" | "saving" | "saved" | "error";
const SAVE_LABEL: Record<SaveStatus, string> = {
	idle: "",
	saving: "Đang lưu…",
	saved: "✓ Đã lưu",
	error: "Không lưu được",
};

export default function SettingsPage() {
	const [settings, setSettings] = useState<Settings | null>(null);
	const [loadError, setLoadError] = useState(false);
	const [status, setStatus] = useState<SaveStatus>("idle");
	const settingsScrollRef = useRef<HTMLDivElement>(null);
	const settingsRef = useRef<Settings>(DEFAULT_SETTINGS);
	const pending = useRef<SettingsPatch>({});
	const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	const displaySettings = settings?.display;

	useEffect(() => {
		const container = settingsScrollRef.current;
		if (!container) return;

		let targetScrollTop = container.scrollTop;
		let animationFrame = 0;
		const handleWheel = (event: WheelEvent) => {
			if (
				window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
				event.deltaX !== 0 ||
				(event.deltaMode === WheelEvent.DOM_DELTA_PIXEL && Math.abs(event.deltaY) < 40)
			) {
				return;
			}

			const delta =
				event.deltaMode === WheelEvent.DOM_DELTA_LINE
					? event.deltaY * 16
					: event.deltaMode === WheelEvent.DOM_DELTA_PAGE
						? event.deltaY * container.clientHeight
						: event.deltaY;
			const currentTarget = animationFrame ? targetScrollTop : container.scrollTop;
			const nextTarget = Math.max(
				0,
				Math.min(container.scrollHeight - container.clientHeight, currentTarget + delta),
			);
			if (nextTarget === currentTarget) return;

			event.preventDefault();
			targetScrollTop = nextTarget;
			if (animationFrame) return;

			const animate = () => {
				const remaining = targetScrollTop - container.scrollTop;
				if (Math.abs(remaining) < 0.5) {
					container.scrollTop = targetScrollTop;
					animationFrame = 0;
					return;
				}

				container.scrollTop += remaining * 0.22;
				animationFrame = requestAnimationFrame(animate);
			};
			animationFrame = requestAnimationFrame(animate);
		};

		container.addEventListener("wheel", handleWheel, { passive: false });
		return () => {
			container.removeEventListener("wheel", handleWheel);
			if (animationFrame) cancelAnimationFrame(animationFrame);
		};
	}, []);

	const load = useCallback(async () => {
		setLoadError(false);
		try {
			const current = await getSettingsRpc().request.getSettings({});
			settingsRef.current = current;
			setSettings(current);
		} catch {
			setLoadError(true);
		}
	}, []);

	useEffect(() => {
		void load();
	}, [load]);

	useEffect(() => {
		if (displaySettings) applyDisplayToDocument(displaySettings);
	}, [displaySettings]);

	const flush = useCallback(async () => {
		clearTimeout(saveTimer.current);
		const patch = pending.current;
		pending.current = {};
		if (!Object.keys(patch).length) return;

		setStatus("saving");
		try {
			await getSettingsRpc().request.saveSettings(patch);
			if (!Object.keys(pending.current).length) setStatus("saved");
		} catch {
			pending.current = mergePatch(patch, pending.current);
			setStatus("error");
		}
	}, []);

	useEffect(
		() => () => {
			clearTimeout(saveTimer.current);
			void flush();
		},
		[flush],
	);

	const update = useCallback(
		(patch: SettingsPatch) => {
			const next = applyPatch(settingsRef.current, patch);
			settingsRef.current = next;
			setSettings(next);
			notifyAudioSettingsChanged(next.audio);
			pending.current = mergePatch(pending.current, patch);
			setStatus("saving");
			clearTimeout(saveTimer.current);
			saveTimer.current = setTimeout(() => void flush(), 400);
		},
		[flush],
	);

	if (loadError) {
		return (
			<div className="flex h-full min-h-0 items-center justify-center bg-white p-6">
				<div className="text-center">
					<p className="mb-3 text-stone-700">Không tải được cài đặt.</p>
					<Button variant="outline" onClick={() => void load()}>
						Thử lại
					</Button>
				</div>
			</div>
		);
	}

	if (!settings) {
		return <div className="p-10 text-stone-500">Đang tải cài đặt…</div>;
	}

	const reset = async () => {
		if (!window.confirm("Khôi phục tất cả cài đặt về mặc định?")) return;
		clearTimeout(saveTimer.current);
		pending.current = {};
		setStatus("saving");
		try {
			const defaults = await getSettingsRpc().request.resetSettings({});
			settingsRef.current = defaults;
			setSettings(defaults);
			notifyAudioSettingsChanged(defaults.audio);
			setStatus("saved");
			toast.success("Đã khôi phục cài đặt mặc định.");
		} catch {
			setStatus("error");
			toast.error("Không thể khôi phục cài đặt.");
		}
	};

	const exportSettings = () => {
		try {
			const blob = new Blob([JSON.stringify(settings, null, 2)], { type: "application/json" });
			const url = URL.createObjectURL(blob);
			const link = document.createElement("a");
			link.href = url;
			link.download = "whack-a-word-settings.json";
			link.click();
			URL.revokeObjectURL(url);
			toast.success("Đã xuất cài đặt.");
		} catch {
			toast.error("Không thể xuất cài đặt.");
		}
	};

	const importSettings = async (file?: File) => {
		if (!file) return;
		try {
			const imported = normalizeSettings(JSON.parse(await file.text()));
			clearTimeout(saveTimer.current);
			pending.current = {};
			setStatus("saving");
			const saved = await getSettingsRpc().request.saveSettings(imported);
			settingsRef.current = saved;
			setSettings(saved);
			setStatus("saved");
			toast.success("Đã nhập cài đặt.");
		} catch {
			setStatus("error");
			toast.error("File cài đặt không hợp lệ hoặc không thể lưu.");
		}
	};

	return (
		<div
			ref={settingsScrollRef}
			id="settings-scroll"
			className="h-full min-h-0 overflow-y-auto scrollbar-hidden bg-white font-['Baloo_2'] text-stone-800"
		>
			<main className="min-h-full p-6 max-sm:p-4">
				<div className="mx-auto grid w-full max-w-6xl items-start gap-5 xl:grid-cols-2">
					<header className="flex min-h-8 items-center gap-3 xl:col-span-2">
						<h1 className="flex-1 text-2xl font-extrabold">Cài đặt</h1>
						<span
							aria-live="polite"
							className={`text-sm ${status === "error" ? "text-red-700" : "text-emerald-800"}`}
						>
							{SAVE_LABEL[status]}
						</span>
						{status === "error" && (
							<Button size="sm" variant="outline" onClick={() => void flush()}>
								Thử lại
							</Button>
						)}
					</header>

					<Section
						id="game"
						title="Luật chơi mặc định"
						description="Áp dụng cho mọi bộ câu hỏi. Từng bộ có thể ghi đè thời gian và số chuột."
					>
						<Row label="Độ khó nhanh" hint="Tự đặt số chuột và thời gian cho mỗi câu.">
							<div className="flex overflow-hidden rounded-xl border border-stone-300 bg-white">
								{(
									[
										["easy", "Dễ"],
										["normal", "Vừa"],
										["hard", "Khó"],
									] as const
								).map(([difficulty, label]) => (
									<button
										key={difficulty}
										type="button"
										aria-pressed={settings.game.difficulty === difficulty}
										className={`h-10 min-w-[72px] px-4 font-bold transition-colors ${
											settings.game.difficulty === difficulty
												? "bg-emerald-700 text-white"
												: "text-stone-700 hover:bg-stone-50"
										}`}
										onClick={() => {
											const preset = DIFFICULTY_PRESETS[difficulty];
											update({ game: { difficulty, ...preset } });
										}}
									>
										{label}
									</button>
								))}
							</div>
						</Row>
						<SliderRow
							label="Thời gian mỗi câu"
							value={settings.game.secondsPerQuestion}
							min={2}
							max={20}
							format={(value) => `${value} giây`}
							onChange={(value) => update({ game: { secondsPerQuestion: value } })}
						/>
						<SliderRow
							label="Số chuột mỗi lượt"
							value={settings.game.mice}
							min={1}
							max={Math.min(4, settings.game.holes)}
							onChange={(value) => update({ game: { mice: value } })}
						/>
						<AdvancedGameSettings settings={settings} update={update} />
					</Section>

					<AudioSettings settings={settings} update={update} />

					<Section id="display" title="Giao diện cho trẻ">
						<Row label="Cỡ chữ cái" hint="Trẻ nhỏ cần chữ to.">
							<span
								aria-hidden="true"
								className={`flex size-14 items-center justify-center rounded-lg border border-amber-600 bg-amber-50 font-extrabold text-amber-900 ${
									settings.display.letterSize === "md"
										? "text-2xl"
										: settings.display.letterSize === "lg"
											? "text-3xl"
											: "text-5xl"
								}`}
							>
								a
							</span>
							<select
								aria-label="Cỡ chữ cái"
								className="h-10 rounded-md border border-stone-300 bg-white px-3"
								value={settings.display.letterSize}
								onChange={(event) =>
									update({ display: { letterSize: event.target.value as LetterSize } })
								}
							>
								<option value="md">Vừa</option>
								<option value="lg">Lớn</option>
								<option value="xl">Rất lớn</option>
							</select>
						</Row>
						<Row label="Hiện nghĩa tiếng Việt">
							<Switch
								checked={settings.display.showMeaning}
								aria-label="Hiện nghĩa tiếng Việt"
								onCheckedChange={(value) => update({ display: { showMeaning: value } })}
							/>
						</Row>
						<Row label="Hiện hình minh họa">
							<Switch
								checked={settings.display.showImage}
								aria-label="Hiện hình minh họa"
								onCheckedChange={(value) => update({ display: { showImage: value } })}
							/>
						</Row>
						<Row label="Nút nghe lại trong lúc chơi">
							<Switch
								checked={settings.display.showReplayButton}
								aria-label="Nút nghe lại trong lúc chơi"
								onCheckedChange={(value) => update({ display: { showReplayButton: value } })}
							/>
						</Row>
						<Row label="Giảm hiệu ứng chuyển động" hint="Dành cho bé dễ bị rối mắt.">
							<Switch
								checked={settings.display.reduceMotion}
								aria-label="Giảm hiệu ứng chuyển động"
								onCheckedChange={(value) => update({ display: { reduceMotion: value } })}
							/>
						</Row>
						<Row label="Chủ đề màu">
							<select
								aria-label="Chủ đề màu"
								className="h-10 rounded-md border border-stone-300 bg-white px-3"
								value={settings.display.theme}
								onChange={(event) => update({ display: { theme: event.target.value as Theme } })}
							>
								<option value="light">Sáng</option>
								<option value="dark">Tối</option>
								<option value="colorful">Nhiều màu</option>
							</select>
						</Row>
					</Section>

					<Section
						id="data"
						title="Dữ liệu"
						description="Xuất cấu hình để sao lưu hoặc chuyển sang máy khác."
					>
						<Row label="Sao lưu cài đặt" hint="Lưu luật chơi, âm thanh và giao diện vào file JSON.">
							<Button variant="outline" onClick={exportSettings}>
								<Save aria-hidden="true" /> Xuất cài đặt
							</Button>
						</Row>
						<Row
							label="Nhập cài đặt"
							hint="Các thiết lập hiện tại sẽ được thay bằng cấu hình trong file."
						>
							<label className="inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-md border bg-white px-4 text-sm font-medium hover:bg-stone-50">
								Nhập file…
								<input
									type="file"
									accept="application/json,.json"
									className="sr-only"
									aria-label="Chọn file cài đặt để nhập"
									onChange={(event) => {
										void importSettings(event.target.files?.[0]);
										event.target.value = "";
									}}
								/>
							</label>
						</Row>
						<Row label="Khôi phục mặc định" hint="Đặt lại toàn bộ cài đặt về giá trị ban đầu.">
							<Button
								variant="outline"
								className="border-red-300 text-red-700"
								onClick={() => void reset()}
							>
								<RotateCcw aria-hidden="true" /> Khôi phục
							</Button>
						</Row>
					</Section>

					<Section id="about" title="Thông tin">
						<Row label="Whack-a-Word" hint="Cài đặt được lưu trên thiết bị này.">
							<span className="text-sm text-stone-500">Ứng dụng học từ vựng</span>
						</Row>
					</Section>
				</div>
			</main>
		</div>
	);
}

function SliderRow({
	label,
	value,
	min,
	max,
	step = 1,
	format,
	onChange,
}: {
	label: string;
	value: number;
	min: number;
	max: number;
	step?: number;
	format?: (value: number) => string;
	onChange: (value: number) => void;
}) {
	return (
		<Row label={label}>
			<Slider
				className="w-48 [&_[data-slot=slider-range]]:bg-emerald-700 [&_[data-slot=slider-thumb]]:border-emerald-700 [&_[data-slot=slider-thumb]]:bg-emerald-700 [&_[data-slot=slider-track]]:bg-stone-200"
				aria-label={label}
				min={min}
				max={max}
				step={step}
				value={[value]}
				onValueChange={([next]) => onChange(next)}
			/>
			<span className="w-16 text-right font-extrabold tabular-nums">
				{format ? format(value) : value}
			</span>
		</Row>
	);
}

function AdvancedGameSettings({
	settings,
	update,
}: {
	settings: Settings;
	update: (patch: SettingsPatch) => void;
}) {
	const [expanded, setExpanded] = useState(false);

	return (
		<>
			<Row label="Tùy chọn nâng cao" hint="Số hố, số câu mỗi lượt, số mạng, trừ điểm khi sai.">
				<button
					type="button"
					className="font-bold text-emerald-800 hover:text-emerald-900"
					aria-expanded={expanded}
					onClick={() => setExpanded((value) => !value)}
				>
					{expanded ? "Thu gọn" : "Mở rộng"} <span aria-hidden="true">{expanded ? "▴" : "▾"}</span>
				</button>
			</Row>
			{expanded && (
				<div className="border-t border-stone-200 py-2">
					<SliderRow
						label="Số hố"
						value={settings.game.holes}
						min={4}
						max={9}
						onChange={(value) =>
							update({ game: { holes: value, mice: Math.min(value, settings.game.mice) } })
						}
					/>
					<SliderRow
						label="Số câu mỗi lượt chơi"
						value={settings.game.questionsPerRound}
						min={3}
						max={50}
						onChange={(value) => update({ game: { questionsPerRound: value } })}
					/>
					<Row label="Xáo thứ tự câu hỏi">
						<Switch
							checked={settings.game.shuffleQuestions}
							aria-label="Xáo thứ tự câu hỏi"
							onCheckedChange={(value) => update({ game: { shuffleQuestions: value } })}
						/>
					</Row>
					<Row label="Số mạng">
						<select
							aria-label="Số mạng"
							className="h-10 rounded-md border border-stone-300 bg-white px-3"
							value={settings.game.lives}
							onChange={(event) => update({ game: { lives: Number(event.target.value) } })}
						>
							<option value={0}>Không giới hạn</option>
							{[1, 2, 3, 4, 5].map((lives) => (
								<option key={lives} value={lives}>
									{lives} mạng
								</option>
							))}
						</select>
					</Row>
					<Row label="Trừ điểm khi đập sai" hint="Tắt đi nếu muốn trẻ chơi thoải mái.">
						<Switch
							checked={settings.game.wrongPenalty}
							aria-label="Trừ điểm khi đập sai"
							onCheckedChange={(value) => update({ game: { wrongPenalty: value } })}
						/>
					</Row>
				</div>
			)}
		</>
	);
}

function AudioSettings({
	settings,
	update,
}: {
	settings: Settings;
	update: (patch: SettingsPatch) => void;
}) {
	const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
	const [previewing, setPreviewing] = useState(false);

	useEffect(() => {
		if (!("speechSynthesis" in window)) return;
		const synth = window.speechSynthesis;
		const refresh = () => setVoices(synth.getVoices());
		refresh();
		synth.addEventListener("voiceschanged", refresh);
		return () => synth.removeEventListener("voiceschanged", refresh);
	}, []);

	const preview = () => {
		if (!("speechSynthesis" in window)) {
			toast.error("Thiết bị này không hỗ trợ đọc văn bản.");
			return;
		}

		window.speechSynthesis.cancel();
		const utterance = new SpeechSynthesisUtterance("Hello! Let's play Whack-a-Word.");
		utterance.rate = settings.audio.speechRate;
		utterance.volume = settings.audio.volume;
		utterance.voice = voices.find((voice) => voice.voiceURI === settings.audio.voice) ?? null;
		utterance.onend = () => setPreviewing(false);
		utterance.onerror = () => {
			setPreviewing(false);
			toast.error("Không phát được giọng đọc thử.");
		};
		setPreviewing(true);
		window.speechSynthesis.speak(utterance);
	};

	return (
		<Section id="audio" title="Âm thanh">
			<Row label="Đọc từ khi hiện câu hỏi">
				<Switch
					checked={settings.audio.speakWord}
					aria-label="Đọc từ khi hiện câu hỏi"
					onCheckedChange={(value) => update({ audio: { speakWord: value } })}
				/>
			</Row>
			<Row label="Giọng đọc">
				<select
					aria-label="Giọng đọc"
					className="h-10 max-w-56 rounded-md border border-stone-300 bg-white px-3"
					value={settings.audio.voice}
					onChange={(event) => update({ audio: { voice: event.target.value } })}
				>
					<option value="">Mặc định</option>
					{settings.audio.voice &&
						!voices.some((voice) => voice.voiceURI === settings.audio.voice) && (
							<option value={settings.audio.voice}>{settings.audio.voice}</option>
						)}
					{voices.map((voice) => (
						<option key={voice.voiceURI} value={voice.voiceURI}>
							{voice.name} ({voice.lang})
						</option>
					))}
				</select>
				<Button variant="outline" className="h-10" disabled={previewing} onClick={preview}>
					<Play aria-hidden="true" /> Nghe thử
				</Button>
			</Row>
			<SliderRow
				label="Tốc độ đọc"
				value={settings.audio.speechRate}
				min={0.6}
				max={1.2}
				step={0.1}
				format={(value) => `${value.toFixed(1)}×`}
				onChange={(value) => update({ audio: { speechRate: value } })}
			/>
			<SliderRow
				label="Âm lượng"
				value={settings.audio.volume}
				min={0}
				max={1}
				step={0.05}
				format={(value) => `${Math.round(value * 100)}%`}
				onChange={(value) => update({ audio: { volume: value } })}
			/>
			<Row label="Hiệu ứng đúng / sai">
				<Switch
					checked={settings.audio.sfx}
					aria-label="Hiệu ứng đúng / sai"
					onCheckedChange={(value) => update({ audio: { sfx: value } })}
				/>
			</Row>
			<Row label="Nhạc nền" hint="Bật hoặc tắt nhạc nền trên toàn ứng dụng.">
				<Switch
					checked={settings.audio.music}
					aria-label="Nhạc nền"
					onCheckedChange={(value) => update({ audio: { music: value } })}
				/>
			</Row>
		</Section>
	);
}
