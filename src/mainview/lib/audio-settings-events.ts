import type { AudioSettings } from "shared/settings";

export const AUDIO_SETTINGS_CHANGED = "whack-a-word:audio-settings-changed";
export type BackgroundAudioSettings = Pick<AudioSettings, "music" | "volume">;

export function notifyAudioSettingsChanged(audio: AudioSettings) {
	window.dispatchEvent(
		new CustomEvent<BackgroundAudioSettings>(AUDIO_SETTINGS_CHANGED, {
			detail: { music: audio.music, volume: audio.volume },
		}),
	);
}
