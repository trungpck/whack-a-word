import { Button } from "@/components/ui/button";
import { electrobun } from "@/lib/electrobun";
import { ArrowLeft, Heart, Pause, Play, RotateCcw, Star, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { useNavigate } from "react-router";
import type { QuestionItemType, QuestionSetSummaryType, QuestionSetType } from "shared/schema";
import type { Settings } from "shared/settings";
import hammerCursor from "../../../../assets/img/game-hammer.svg";
import holeImage from "../../../../assets/img/game-hole.svg";
import mouseImage from "../../../../assets/img/game-mouse.svg";
import {
	isValidWord,
	pickDistractors,
	resolveMissingIndex,
	shuffle,
} from "../QuestionSet/question-set-function";

type PreparedQuestion = {
	item: QuestionItemType;
	missingIndex: number;
	correctLetter: string;
	holes: (string | null)[];
};

type GamePhase = "playing" | "paused" | "feedback" | "complete";

type GameRun = {
	questions: PreparedQuestion[];
	questionIndex: number;
	score: number;
	livesTotal: number;
	livesRemaining: number | null;
	wrongPenalty: boolean;
	durationMs: number;
	timeRemainingMs: number;
	phase: GamePhase;
	lastCorrect: boolean | null;
	timedOut: boolean;
	selectedLetter: string | null;
	finishAfterFeedback: boolean;
	results: boolean[];
};

type GameAction =
	| { type: "start"; questions: PreparedQuestion[]; settings: Settings }
	| { type: "answer"; letter: string | null }
	| { type: "tick"; elapsedMs: number; questionIndex: number }
	| { type: "advance"; questionIndex: number }
	| { type: "pause" }
	| { type: "resume" }
	| { type: "reset" };

function resolveAnswer(state: GameRun, letter: string | null): GameRun {
	if (state.phase !== "playing") return state;
	const correct = letter === state.questions[state.questionIndex].correctLetter;
	const livesRemaining =
		state.livesRemaining === null ? null : Math.max(0, state.livesRemaining - (correct ? 0 : 1));
	const score = correct
		? state.score + 10
		: letter !== null && state.wrongPenalty
			? Math.max(0, state.score - 5)
			: state.score;

	return {
		...state,
		phase: "feedback",
		score,
		livesRemaining,
		lastCorrect: correct,
		timedOut: letter === null,
		selectedLetter: letter,
		finishAfterFeedback: state.questionIndex === state.questions.length - 1 || livesRemaining === 0,
		results: [...state.results, correct],
	};
}

function gameReducer(state: GameRun | null, action: GameAction): GameRun | null {
	if (action.type === "start") {
		const lives = action.settings.game.lives;
		const durationMs = action.settings.game.secondsPerQuestion * 1000;
		return {
			questions: action.questions,
			questionIndex: 0,
			score: 0,
			livesTotal: lives,
			livesRemaining: lives === 0 ? null : lives,
			wrongPenalty: action.settings.game.wrongPenalty,
			durationMs,
			timeRemainingMs: durationMs,
			phase: "playing",
			lastCorrect: null,
			timedOut: false,
			selectedLetter: null,
			finishAfterFeedback: false,
			results: [],
		};
	}

	if (!state) return state;

	switch (action.type) {
		case "answer":
			return resolveAnswer(state, action.letter);
		case "tick": {
			if (state.phase !== "playing" || state.questionIndex !== action.questionIndex) return state;
			const timeRemainingMs = Math.max(0, state.timeRemainingMs - action.elapsedMs);
			return timeRemainingMs === 0
				? resolveAnswer({ ...state, timeRemainingMs }, null)
				: { ...state, timeRemainingMs };
		}
		case "advance":
			if (state.phase !== "feedback" || state.questionIndex !== action.questionIndex) return state;
			if (state.finishAfterFeedback) return { ...state, phase: "complete" };
			return {
				...state,
				phase: "playing",
				questionIndex: state.questionIndex + 1,
				timeRemainingMs: state.durationMs,
				lastCorrect: null,
				timedOut: false,
				selectedLetter: null,
			};
		case "pause":
			return state.phase === "playing" ? { ...state, phase: "paused" } : state;
		case "resume":
			return state.phase === "paused" ? { ...state, phase: "playing" } : state;
		case "reset":
			return null;
	}
}

function prepareQuestions(set: QuestionSetType, settings: Settings): PreparedQuestion[] {
	const validItems = set.items.filter((item) => isValidWord(item.word.toLowerCase()));
	const orderedItems = settings.game.shuffleQuestions ? shuffle(validItems) : validItems;

	return orderedItems.slice(0, settings.game.questionsPerRound).map((item) => {
		const word = item.word.toLowerCase();
		const normalizedItem = { ...item, word };
		const missingIndex =
			item.missingIndex !== null && item.missingIndex >= 0 && item.missingIndex < word.length
				? item.missingIndex
				: resolveMissingIndex({ ...normalizedItem, missingIndex: null }, set.options);
		const correctLetter = word[missingIndex];
		const mouseCount = Math.min(settings.game.mice, settings.game.holes);
		const supplied = (item.distractors ?? [])
			.map((letter) => letter.trim().toLowerCase())
			.filter((letter) => /^[a-z]$/.test(letter) && letter !== correctLetter);
		const automatic = pickDistractors(word, missingIndex, mouseCount + 2);
		const distractors = Array.from(new Set([...supplied, ...automatic])).filter(
			(letter) => letter !== correctLetter,
		);
		const answers = shuffle([correctLetter, ...shuffle(distractors).slice(0, mouseCount - 1)]);
		const holes: (string | null)[] = Array(mouseCount).fill(null);
		const positions = shuffle(Array.from({ length: holes.length }, (_, index) => index)).slice(
			0,
			answers.length,
		);
		positions.forEach((position, index) => {
			holes[position] = answers[index];
		});

		return { item: normalizedItem, missingIndex, correctLetter, holes };
	});
}

export default function GamePage() {
	const navigate = useNavigate();
	const [sets, setSets] = useState<QuestionSetSummaryType[]>([]);
	const [settings, setSettings] = useState<Settings | null>(null);
	const [selectedId, setSelectedId] = useState<number | null>(null);
	const [run, dispatch] = useReducer(gameReducer, null);
	const [loading, setLoading] = useState(true);
	const [starting, setStarting] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [retry, setRetry] = useState(0);
	const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
	const [soundOverride, setSoundOverride] = useState<boolean | null>(null);
	const answerAudioContext = useRef<AudioContext | null>(null);
	const soundEnabled = soundOverride ?? settings?.audio.speakWord ?? false;

	useEffect(() => {
		let active = true;
		const rpc = electrobun.rpc;
		if (retry > 0) setError(null);
		if (!rpc) {
			setError("Không thể kết nối với ứng dụng.");
			setLoading(false);
			return;
		}

		setLoading(true);
		Promise.all([rpc.request.listQuestionSets({}), rpc.request.getSettings({})])
			.then(([nextSets, nextSettings]) => {
				if (!active) return;
				setSets(nextSets);
				setSelectedId((current) =>
					current !== null && nextSets.some((set) => set.id === current)
						? current
						: (nextSets[0]?.id ?? null),
				);
				setSettings(nextSettings);
				setError(null);
			})
			.catch((loadError: unknown) => {
				if (!active) return;
				console.error("Could not load game data:", loadError);
				setError(
					loadError instanceof Error ? loadError.message : "Không tải được dữ liệu trò chơi.",
				);
			})
			.finally(() => {
				if (active) setLoading(false);
			});

		return () => {
			active = false;
		};
	}, [retry]);

	useEffect(() => {
		if (!("speechSynthesis" in window)) return;
		const synth = window.speechSynthesis;
		const refresh = () => setVoices(synth.getVoices());
		refresh();
		synth.addEventListener("voiceschanged", refresh);
		return () => {
			synth.removeEventListener("voiceschanged", refresh);
			synth.cancel();
		};
	}, []);

	useEffect(() => {
		return () => {
			const context = answerAudioContext.current;
			if (context && context.state !== "closed") {
				void context.close().catch((audioError: unknown) => {
					console.error("Could not close gameplay audio:", audioError);
				});
			}
		};
	}, []);

	useEffect(() => {
		if (run?.phase !== "playing") return;
		const timer = window.setInterval(
			() => dispatch({ type: "tick", elapsedMs: 100, questionIndex: run.questionIndex }),
			100,
		);
		return () => window.clearInterval(timer);
	}, [run?.phase, run?.questionIndex]);

	useEffect(() => {
		if (run?.phase !== "feedback") return;
		const timer = window.setTimeout(
			() => dispatch({ type: "advance", questionIndex: run.questionIndex }),
			700,
		);
		return () => window.clearTimeout(timer);
	}, [run?.phase, run?.questionIndex]);

	const currentQuestion = run?.questions[run.questionIndex];
	const speak = useCallback(
		(word: string) => {
			if (!("speechSynthesis" in window) || !settings) return;
			window.speechSynthesis.cancel();
			const utterance = new SpeechSynthesisUtterance(word);
			utterance.rate = settings.audio.speechRate;
			utterance.volume = settings.audio.volume;
			utterance.voice = voices.find((voice) => voice.voiceURI === settings.audio.voice) ?? null;
			window.speechSynthesis.speak(utterance);
		},
		[settings, voices],
	);

	const playAnswerSound = useCallback(
		(correct: boolean) => {
			if (!settings?.audio.sfx || settings.audio.volume <= 0) return;

			try {
				let context = answerAudioContext.current;
				if (!context || context.state === "closed") {
					context = new AudioContext();
					answerAudioContext.current = context;
				}
				if (context.state === "suspended") {
					void context.resume().catch((audioError: unknown) => {
						console.error("Could not resume gameplay audio:", audioError);
					});
				}

				const notes = correct ? [880, 1175] : [196, 164];
				const noteGap = correct ? 0.1 : 0.28;
				const noteDuration = correct ? 0.13 : 0.22;
				for (const [index, frequency] of notes.entries()) {
					const start = context.currentTime + index * noteGap;
					const end = start + noteDuration;
					const oscillator = context.createOscillator();
					const gain = context.createGain();
					oscillator.type = correct ? "sine" : "sawtooth";
					oscillator.frequency.setValueAtTime(frequency, start);
					gain.gain.setValueAtTime(0.0001, start);
					gain.gain.linearRampToValueAtTime(
						settings.audio.volume * (correct ? 0.18 : 0.14),
						start + 0.015,
					);
					gain.gain.exponentialRampToValueAtTime(0.0001, end);
					oscillator.connect(gain);
					gain.connect(context.destination);
					oscillator.start(start);
					oscillator.stop(end);
				}
			} catch (audioError) {
				console.error("Could not play gameplay sound effect:", audioError);
			}
		},
		[settings],
	);

	useEffect(() => {
		if (run?.phase === "playing" && currentQuestion && soundEnabled) {
			speak(currentQuestion.item.word);
		} else if (run?.phase !== "playing" && "speechSynthesis" in window) {
			window.speechSynthesis.cancel();
		}
	}, [run?.phase, currentQuestion, soundEnabled, speak]);

	const startGame = async () => {
		if (selectedId === null || !settings || !electrobun.rpc) return;
		setStarting(true);
		setError(null);
		try {
			const set = await electrobun.rpc.request.loadQuestionSet({ id: selectedId });
			if (!set) throw new Error("Không tìm thấy bộ câu hỏi đã chọn.");
			const questions = prepareQuestions(set, settings);
			if (questions.length === 0) {
				throw new Error("Bộ câu hỏi chưa có từ hợp lệ để chơi.");
			}
			dispatch({ type: "start", questions, settings });
		} catch (startError: unknown) {
			console.error("Could not start game:", startError);
			setError(startError instanceof Error ? startError.message : "Không thể bắt đầu trò chơi.");
		} finally {
			setStarting(false);
		}
	};

	if (loading || !settings) {
		return (
			<main className="flex h-svh items-center justify-center bg-sky-100 p-6 font-['Baloo_2']">
				<div className="text-center">
					{error ? (
						<>
							<p role="alert" className="mb-4 text-lg text-red-700">
								{error}
							</p>
							<Button onClick={() => setRetry((value) => value + 1)}>Thử lại</Button>
						</>
					) : (
						<p className="text-lg font-bold text-stone-700">Đang chuẩn bị trò chơi…</p>
					)}
				</div>
			</main>
		);
	}

	if (!run) {
		return (
			<main className="flex h-svh flex-col overflow-y-auto bg-sky-100 p-5 font-['Baloo_2'] text-stone-800 sm:p-8">
				<header className="mx-auto flex w-full max-w-5xl items-center gap-3">
					<Button
						type="button"
						variant="outline"
						size="icon"
						className="size-11 rounded-full bg-white"
						aria-label="Về trang chủ"
						onClick={() => navigate("/")}
					>
						<ArrowLeft />
					</Button>
					<div>
						<h1 className="text-2xl font-extrabold sm:text-3xl">Chọn bộ câu hỏi</h1>
						<p className="text-sm text-stone-600">Chọn bộ từ vựng để bắt đầu chơi.</p>
					</div>
				</header>

				<section className="mx-auto mt-8 w-full max-w-5xl">
					{error && (
						<p role="alert" className="mb-4 rounded-xl bg-red-50 p-4 text-red-700">
							{error}
						</p>
					)}
					{sets.length === 0 ? (
						<div className="rounded-3xl border-2 border-dashed border-sky-300 bg-white p-8 text-center shadow-sm">
							<p className="text-xl font-bold">Chưa có bộ câu hỏi để chơi</p>
							<p className="mt-2 text-stone-600">Tạo bộ câu hỏi và thêm từ vựng trước nhé.</p>
							<Button
								type="button"
								className="mt-5 h-12 bg-emerald-700 px-6 font-bold hover:bg-emerald-800"
								onClick={() => navigate("/teacher-page/question-sets")}
							>
								Tạo bộ câu hỏi
							</Button>
						</div>
					) : (
						<>
							<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
								{sets.map((set) => (
									<button
										key={set.id}
										type="button"
										aria-pressed={selectedId === set.id}
										className={`min-h-36 rounded-3xl border-2 bg-white p-5 text-left shadow-sm transition ${
											selectedId === set.id
												? "border-emerald-600 ring-4 ring-emerald-100"
												: "border-white hover:-translate-y-1 hover:border-sky-300"
										}`}
										onClick={() => setSelectedId(set.id)}
									>
										<span className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-amber-100 text-2xl">
											📚
										</span>
										<span className="block text-lg font-extrabold">{set.name}</span>
										<span className="mt-1 block text-sm text-stone-600">{set.itemCount} từ</span>
									</button>
								))}
							</div>
							<div className="mt-7 flex flex-wrap items-center justify-center gap-3">
								<Button
									type="button"
									variant="outline"
									className="h-12 rounded-2xl bg-white px-6"
									onClick={() => navigate("/")}
								>
									Trang chủ
								</Button>
								<Button
									type="button"
									className="h-12 rounded-2xl bg-emerald-700 px-8 text-base font-extrabold hover:bg-emerald-800"
									disabled={selectedId === null || starting}
									onClick={() => void startGame()}
								>
									{starting ? "Đang tải…" : "Bắt đầu chơi"}
								</Button>
							</div>
						</>
					)}
				</section>
			</main>
		);
	}

	if (run.phase === "complete") {
		const correctCount = run.results.filter(Boolean).length;
		return (
			<main className="flex h-svh items-center justify-center bg-sky-100 p-5 font-['Baloo_2'] text-stone-800">
				<section className="w-full max-w-lg rounded-[2rem] bg-white p-8 text-center shadow-xl sm:p-10">
					<div className="mx-auto mb-4 flex size-20 items-center justify-center rounded-full bg-amber-100 text-4xl">
						{run.livesRemaining === 0 ? "💪" : "🎉"}
					</div>
					<h1 className="text-3xl font-extrabold">
						{run.livesRemaining === 0 ? "Cố gắng lần sau nhé!" : "Hoàn thành!"}
					</h1>
					<p className="mt-2 text-stone-600">
						Bạn trả lời đúng {correctCount}/{run.results.length} câu.
					</p>
					<p className="my-6 flex items-center justify-center gap-2 text-3xl font-extrabold">
						<Star className="size-8 fill-amber-400 text-amber-500" /> {run.score}
					</p>
					<div className="flex flex-wrap justify-center gap-3">
						<Button
							type="button"
							variant="outline"
							className="h-12 rounded-2xl px-5"
							onClick={() => {
								dispatch({ type: "reset" });
							}}
						>
							Về chọn bộ
						</Button>
						<Button
							type="button"
							className="h-12 rounded-2xl bg-emerald-700 px-5 font-bold hover:bg-emerald-800"
							onClick={() => {
								dispatch({ type: "start", questions: run.questions, settings });
							}}
						>
							<RotateCcw className="size-4" /> Chơi lại
						</Button>
						<Button
							type="button"
							variant="ghost"
							className="h-12 px-5"
							onClick={() => navigate("/")}
						>
							Trang chủ
						</Button>
					</div>
				</section>
			</main>
		);
	}

	if (!currentQuestion) return null;
	const progress = run.timeRemainingMs / run.durationMs;
	const timerColor =
		progress > 0.5 ? "bg-emerald-500" : progress > 0.25 ? "bg-amber-400" : "bg-red-500";
	const letterSize = {
		md: "text-3xl",
		lg: "text-4xl",
		xl: "text-5xl",
	}[settings.display.letterSize];
	const transition = settings.display.reduceMotion ? "" : "transition-all duration-200";
	const lifeKeys = ["life-1", "life-2", "life-3", "life-4", "life-5"].slice(0, run.livesTotal);
	const wordTiles = [...currentQuestion.item.word].map((letter, index) => ({
		id: `${currentQuestion.item.wordId}-letter-${index}`,
		letter,
		index,
	}));
	const holeSlots = currentQuestion.holes.map((letter, index) => ({
		id: `${currentQuestion.item.key}-hole-${index}`,
		letter,
		index,
	}));
	const holeColumns = holeSlots.length === 4 ? 2 : holeSlots.length;

	return (
		<main className="flex h-svh min-h-0 flex-col overflow-hidden bg-sky-100 font-['Baloo_2'] text-stone-800">
			<header className="flex shrink-0 flex-wrap items-center justify-between gap-3 bg-sky-200 px-4 py-3 sm:px-7">
				<div className="flex min-w-0 items-center gap-3">
					<Button
						type="button"
						variant="outline"
						size="icon"
						className="size-10 shrink-0 rounded-full bg-white"
						aria-label="Thoát trò chơi"
						onClick={() => {
							dispatch({ type: "pause" });
							navigate("/");
						}}
					>
						<ArrowLeft />
					</Button>
					<div className="flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-white bg-white/70 text-lg font-extrabold text-emerald-800">
						{sets
							.find((set) => set.id === selectedId)
							?.name.slice(0, 1)
							.toUpperCase() ?? "W"}
					</div>
					<div className="min-w-0">
						<p className="truncate font-extrabold">
							{sets.find((set) => set.id === selectedId)?.name ?? "Whack-a-Word"}
						</p>
						<p className="truncate text-sm text-stone-600">Bộ câu hỏi</p>
					</div>
				</div>

				<div className="order-3 flex w-full items-center justify-center gap-1 sm:order-none sm:w-auto sm:flex-1">
					{run.questions.map((question, index) => (
						<span
							key={question.item.key}
							className={`h-3 w-3 rounded-full ${
								index < run.questionIndex
									? run.results[index]
										? "bg-emerald-600"
										: "bg-red-400"
									: index === run.questionIndex
										? "w-5 bg-amber-400"
										: "bg-white"
							}`}
						/>
					))}
					<span className="ml-2 whitespace-nowrap text-sm font-bold">
						Câu {run.questionIndex + 1} / {run.questions.length}
					</span>
				</div>

				<div className="ml-auto flex items-center gap-2 sm:ml-0">
					<span className="flex h-10 items-center gap-2 rounded-full bg-white px-4 font-extrabold">
						<Star className="size-5 fill-amber-400 text-amber-500" /> {run.score}
					</span>
					<span
						className="flex h-10 items-center gap-1 rounded-full bg-white px-3"
						aria-label="Số mạng"
					>
						{run.livesRemaining === null ? (
							<span className="text-xl font-extrabold text-rose-500">∞</span>
						) : (
							lifeKeys.map((lifeKey, index) => (
								<Heart
									key={lifeKey}
									className={`size-5 ${index < (run.livesRemaining ?? 0) ? "fill-rose-500 text-rose-500" : "fill-stone-300 text-stone-300"}`}
								/>
							))
						)}
					</span>
					<Button
						type="button"
						variant="outline"
						size="icon"
						className="size-10 rounded-full bg-white"
						aria-label={run.phase === "paused" ? "Tiếp tục" : "Tạm dừng"}
						disabled={run.phase === "feedback"}
						onClick={() => dispatch({ type: run.phase === "paused" ? "resume" : "pause" })}
					>
						{run.phase === "paused" ? (
							<Play className="fill-current" />
						) : (
							<Pause className="fill-current" />
						)}
					</Button>
					<Button
						type="button"
						variant="outline"
						size="icon"
						className="size-10 rounded-full bg-white"
						aria-label={soundEnabled ? "Tắt giọng đọc" : "Bật giọng đọc"}
						onClick={() => {
							const next = !soundEnabled;
							setSoundOverride(next);
							if (!next && "speechSynthesis" in window) window.speechSynthesis.cancel();
						}}
					>
						{soundEnabled ? <Volume2 /> : <VolumeX />}
					</Button>
				</div>
			</header>

			<div className="flex shrink-0 items-center gap-3 px-4 pt-3 sm:px-7">
				<div className="h-3 flex-1 overflow-hidden rounded-full bg-white/80">
					<div
						className={`h-full rounded-full ${timerColor} ${transition}`}
						style={{ width: `${progress * 100}%` }}
					/>
				</div>
				<span className="min-w-14 text-right text-sm font-extrabold">
					{Math.ceil(run.timeRemainingMs / 1000)} giây
				</span>
			</div>

			<div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[auto_minmax(0,1fr)] gap-3 p-3 sm:gap-4 sm:p-5 lg:grid-cols-[minmax(260px,0.36fr)_minmax(0,0.64fr)] lg:grid-rows-1">
				<section className="flex min-h-0 flex-col items-center justify-center rounded-[2rem] bg-white p-4 text-center shadow-sm sm:p-6">
					<p className="mb-3 text-sm font-bold text-stone-500">Điền chữ cái còn thiếu</p>
					{settings.display.showImage && currentQuestion.item.image_path && (
						<img
							src={currentQuestion.item.image_path}
							alt={currentQuestion.item.meaning ?? currentQuestion.item.word}
							className="mb-3 size-24 rounded-2xl object-cover sm:size-32"
						/>
					)}
					<div className="flex max-w-full flex-wrap justify-center gap-1.5 sm:gap-2">
						{wordTiles.map(({ id, letter, index }) => (
							<span
								key={id}
								className={`flex size-11 items-center justify-center rounded-xl border-2 font-extrabold sm:size-14 ${letterSize} ${
									index === currentQuestion.missingIndex
										? "border-dashed border-amber-600 bg-amber-50 text-amber-800"
										: "border-stone-200 bg-white"
								}`}
							>
								{index === currentQuestion.missingIndex ? "?" : letter}
							</span>
						))}
					</div>
					{settings.display.showMeaning && currentQuestion.item.meaning && (
						<p className="mt-3 text-lg font-extrabold sm:text-xl">{currentQuestion.item.meaning}</p>
					)}
					{settings.display.showReplayButton && (
						<Button
							type="button"
							className="mt-4 h-11 rounded-2xl bg-emerald-700 px-5 font-bold hover:bg-emerald-800"
							onClick={() => speak(currentQuestion.item.word)}
						>
							<Volume2 className="size-5" /> Nghe lại
						</Button>
					)}
					{run.phase === "feedback" && (
						<p
							aria-live="polite"
							className={`mt-3 text-lg font-extrabold ${run.lastCorrect ? "text-emerald-700" : "text-amber-700"}`}
						>
							{run.timedOut ? "Hết giờ!" : run.lastCorrect ? "Chính xác!" : "Chưa đúng!"}
						</p>
					)}
				</section>

				<section
					aria-label="Sân chơi"
					className="relative grid min-h-0 gap-2 overflow-hidden rounded-[2rem] bg-[#7bc86c] p-3 shadow-[0_8px_0_#58a64d] sm:gap-4 sm:p-6"
					style={{
						gridTemplateColumns: `repeat(${holeColumns}, minmax(0, 1fr))`,
					}}
				>
					<div
						aria-hidden="true"
						className="pointer-events-none absolute right-4 top-2 rotate-[-28deg] text-4xl opacity-70 sm:right-8 sm:top-4 sm:text-5xl"
					>
						🔨
					</div>
					{holeSlots.map(({ id, letter, index }) => {
						const selected = letter !== null && letter === run.selectedLetter;
						const selectedCorrect = selected && run.lastCorrect;
						return (
							<button
								key={id}
								type="button"
								disabled={!letter || run.phase !== "playing"}
								aria-label={letter ? `Đập chữ ${letter}` : `Hố ${index + 1} trống`}
								className="group relative flex min-h-0 items-end justify-center focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
								style={
									letter && run.phase === "playing"
										? { cursor: `url("${hammerCursor}") 24 24, pointer` }
										: undefined
								}
								onClick={() => {
									if (letter) {
										playAnswerSound(letter === currentQuestion.correctLetter);
										dispatch({ type: "answer", letter });
									}
								}}
							>
								<img
									src={holeImage}
									alt=""
									aria-hidden="true"
									className="absolute bottom-0 z-0 w-[min(100%,220px)] object-contain sm:w-[min(100%,280px)]"
								/>
								{letter && (
									<span
										className={`relative z-10 mb-3 flex flex-col items-center ${transition} ${
											run.phase === "playing" ? "group-hover:-translate-y-1" : ""
										}`}
									>
										<img
											src={mouseImage}
											alt=""
											aria-hidden="true"
											className="size-20 object-contain sm:size-28"
										/>
										<span
											className={`-mt-3 flex size-16 items-center justify-center rounded-2xl border-2 border-amber-500 bg-amber-50 text-4xl font-extrabold text-stone-800 shadow sm:size-[4.25rem] sm:text-5xl ${
												selected
													? selectedCorrect
														? "border-emerald-600 bg-emerald-100"
														: "border-red-500 bg-red-100"
													: ""
											}`}
										>
											{letter}
										</span>
									</span>
								)}
							</button>
						);
					})}
				</section>
			</div>

			{run.phase === "paused" && (
				<div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/45 p-5">
					<section className="w-full max-w-sm rounded-3xl bg-white p-8 text-center shadow-2xl">
						<h2 className="text-2xl font-extrabold">Đang tạm dừng</h2>
						<p className="mt-2 text-stone-600">Sẵn sàng thì mình chơi tiếp nhé!</p>
						<Button
							type="button"
							className="mt-6 h-12 rounded-2xl bg-emerald-700 px-8 font-bold hover:bg-emerald-800"
							onClick={() => dispatch({ type: "resume" })}
						>
							<Play className="size-4 fill-current" /> Chơi tiếp
						</Button>
					</section>
				</div>
			)}
		</main>
	);
}
