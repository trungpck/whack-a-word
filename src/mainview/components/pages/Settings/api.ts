import type { AudioStatus, PinResult, Settings, SettingsPatch } from "shared/settings";

/**
 * Nối từng hàm với RPC bạn đang dùng. Các hàm có sẵn trong bun/settings-db.ts
 * được ghi chú tên; các hàm còn lại phụ thuộc vào Electrobun (hộp thoại file,
 * mở thư mục, khởi động lại, cập nhật) hoặc worker Piper nên bạn tự cài đặt.
 */
export interface SettingsApi {
  getSettings(): Promise<Settings>; // getSettings
  saveSettings(patch: SettingsPatch): Promise<Settings>; // saveSettings
  resetSettings(): Promise<Settings>; // resetSettings

  // Mã PIN
  verifyPin(pin: string): Promise<PinResult>; // verifyPin
  setPin(newPin: string, currentPin?: string): Promise<PinResult>; // setPin
  clearPin(currentPin: string): Promise<PinResult>; // clearPin

  // Âm thanh
  listVoices(): Promise<string[]>; // liệt kê model Piper đã cài
  /** Tạo và trả về URL phát được bằng <audio> để nghe thử giọng. */
  previewVoice(voice: string, rate: number): Promise<string>;
  audioStatus(): Promise<AudioStatus>; // audioCounts + cờ `running` của worker
  queueAudio(mode: "missing" | "errors" | "all"): Promise<void>; // queueAudio + bật worker

  // Dữ liệu
  dataSummary(): Promise<{ words: number; questionSets: number; students: number; dbBytes: number }>;
  /** Mở hộp thoại "Lưu như…", gọi backupTo; trả về đường dẫn hoặc null nếu hủy. */
  backup(): Promise<string | null>;
  /**
   * Mở hộp thoại chọn file, validateBackup; nếu hợp lệ thì đóng db,
   * replaceDatabaseFile rồi khởi động lại app.
   */
  restore(): Promise<"ok" | "cancelled" | "invalid">;
  exportWords(): Promise<string | null>; // hộp thoại "Lưu như…" + exportWordsXlsx
  clearPlayHistory(): Promise<{ attempts: number; sessions: number }>; // clearPlayHistory

  // Thông tin ứng dụng
  appInfo(): Promise<{ version: string; dataDir: string }>;
  openDataDir(): Promise<void>;
  checkUpdate(): Promise<{ available: boolean; version?: string }>;
  installUpdate(): Promise<void>;
}
