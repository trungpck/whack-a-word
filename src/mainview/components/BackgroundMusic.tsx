import { AUDIO_SETTINGS_CHANGED, type BackgroundAudioSettings } from "@/lib/audio-settings-events";
import { electrobun } from "@/lib/electrobun";
import { useCallback, useEffect, useRef } from "react";

const melody = [
	523.25,
	659.25,
	783.99,
	659.25,
	587.33,
	698.46,
	783.99,
	null,
	659.25,
	783.99,
	880,
	783.99,
	698.46,
	659.25,
	523.25,
	null,
];
const bassLine = [130.81, 146.83, 174.61, 196];
const stepDurationMs = 320;

function scheduleTone(
	context: AudioContext,
	output: GainNode,
	frequency: number,
	start: number,
	duration: number,
	peak: number,
	type: OscillatorType,
) {
	const oscillator = context.createOscillator();
	const envelope = context.createGain();
	oscillator.type = type;
	oscillator.frequency.setValueAtTime(frequency, start);
	envelope.gain.setValueAtTime(0.0001, start);
	envelope.gain.linearRampToValueAtTime(peak, start + 0.025);
	envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
	oscillator.connect(envelope);
	envelope.connect(output);
	oscillator.start(start);
	oscillator.stop(start + duration);
}

export default function BackgroundMusic() {
	const settings = useRef<BackgroundAudioSettings>({ music: false, volume: 0.8 });
	const context = useRef<AudioContext | null>(null);
	const masterGain = useRef<GainNode | null>(null);
	const interval = useRef<number | null>(null);
	const step = useRef(0);

	const startMusic = useCallback(() => {
		if (!settings.current.music || document.hidden) return;

		try {
			if (!context.current || context.current.state === "closed") {
				context.current = new AudioContext();
				masterGain.current = context.current.createGain();
				masterGain.current.gain.value = 0;
				masterGain.current.connect(context.current.destination);
			}

			const audioContext = context.current;
			const output = masterGain.current;
			if (!output) return;
			output.gain.setTargetAtTime(settings.current.volume * 0.14, audioContext.currentTime, 0.08);

			const scheduleStep = () => {
				if (audioContext.state !== "running" || !settings.current.music) return;

				const currentStep = step.current % melody.length;
				const start = audioContext.currentTime + 0.03;
				const frequency = melody[currentStep];
				if (frequency !== null) {
					scheduleTone(audioContext, output, frequency, start, 0.28, 0.24, "triangle");
				}
				if (currentStep % 4 === 0) {
					const bass = bassLine[Math.floor(currentStep / 4) % bassLine.length];
					scheduleTone(audioContext, output, bass, start, 1.05, 0.12, "sine");
				}
				step.current += 1;
			};

			const beginPlayback = () => {
				if (!settings.current.music || document.hidden || interval.current !== null) return;
				step.current = 0;
				scheduleStep();
				interval.current = window.setInterval(scheduleStep, stepDurationMs);
			};

			if (audioContext.state === "suspended") {
				void audioContext
					.resume()
					.then(beginPlayback)
					.catch((error: unknown) => {
						console.error("Could not start background music:", error);
					});
			} else {
				beginPlayback();
			}
		} catch (error) {
			console.error("Could not initialize background music:", error);
		}
	}, []);

	const stopMusic = useCallback(() => {
		if (interval.current !== null) {
			window.clearInterval(interval.current);
			interval.current = null;
		}
		step.current = 0;
		if (context.current && masterGain.current) {
			masterGain.current.gain.setTargetAtTime(0, context.current.currentTime, 0.03);
		}
	}, []);

	useEffect(() => {
		let changedBeforeLoad = false;
		const applySettings = (next: BackgroundAudioSettings) => {
			settings.current = next;
			if (next.music) startMusic();
			else stopMusic();
		};
		const handleSettingsChange = (event: Event) => {
			changedBeforeLoad = true;
			applySettings((event as CustomEvent<BackgroundAudioSettings>).detail);
		};
		const handleUserGesture = () => startMusic();
		const handleVisibilityChange = () => {
			if (document.hidden) stopMusic();
			else if (context.current) startMusic();
		};

		window.addEventListener(AUDIO_SETTINGS_CHANGED, handleSettingsChange);
		window.addEventListener("pointerdown", handleUserGesture, { passive: true });
		window.addEventListener("keydown", handleUserGesture);
		document.addEventListener("visibilitychange", handleVisibilityChange);

		const rpc = electrobun.rpc;
		if (!rpc) {
			console.error("Cannot load audio settings for background music: RPC unavailable");
		} else {
			void rpc.request.getSettings({}).then(
				(loaded) => {
					if (changedBeforeLoad) return;
					settings.current = {
						music: loaded.audio.music,
						volume: loaded.audio.volume,
					};
				},
				(error) => {
					console.error("Could not load audio settings for background music:", error);
				},
			);
		}

		return () => {
			window.removeEventListener(AUDIO_SETTINGS_CHANGED, handleSettingsChange);
			window.removeEventListener("pointerdown", handleUserGesture);
			window.removeEventListener("keydown", handleUserGesture);
			document.removeEventListener("visibilitychange", handleVisibilityChange);
			stopMusic();
			if (context.current && context.current.state !== "closed") {
				void context.current.close().catch((error: unknown) => {
					console.error("Could not close background music:", error);
				});
			}
		};
	}, [startMusic, stopMusic]);

	return null;
}
