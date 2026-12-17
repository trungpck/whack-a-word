import { useCallback, useEffect, useRef, useState } from "react";
import {
  applyPatch, mergePatch, type Settings, type SettingsPatch, type DisplaySettings,
} from "./Settings";
import type { SettingsApi } from "./api";

export type SaveStatus = "idle" | "saving" | "saved" | "error";

/** Áp dụng giao diện lên toàn app: chủ đề và giảm chuyển động. */
export function applyDisplayToDocument(d: DisplaySettings) {
  const root = document.documentElement;
  root.classList.toggle("dark", d.theme === "dark");
  root.dataset.theme = d.theme;
  root.dataset.motion = d.reduceMotion ? "reduce" : "full";
}

/**
 * Đọc cài đặt và tự lưu: thay đổi hiện ngay (lạc quan), các thay đổi liên tiếp
 * được gom lại và gửi sau 400 ms. Không cần nút "Lưu".
 */
export function useSettings(api: SettingsApi) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [status, setStatus] = useState<SaveStatus>("idle");
  const pending = useRef<SettingsPatch>({});
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => { api.getSettings().then(setSettings); }, [api]);
  useEffect(() => { if (settings) applyDisplayToDocument(settings.display); }, [settings?.display]);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    const patch = pending.current;
    pending.current = {};
    if (Object.keys(patch).length === 0) return;
    setStatus("saving");
    try {
      setSettings(await api.saveSettings(patch)); // dùng bản máy chủ đã chuẩn hóa
      setStatus("saved");
    } catch {
      pending.current = mergePatch(patch, pending.current); // giữ lại để thử lại
      setStatus("error");
    }
  }, [api]);

  const update = useCallback(
    (patch: SettingsPatch) => {
      setSettings((s) => (s ? applyPatch(s, patch) : s));
      pending.current = mergePatch(pending.current, patch);
      setStatus("saving");
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, 400);
    },
    [flush],
  );

  // Rời tab thì lưu nốt phần còn chờ.
  useEffect(() => () => { void flush(); }, [flush]);

  return { settings, update, status, retry: flush, setSettings };
}
