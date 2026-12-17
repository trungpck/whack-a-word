import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { PinResult } from "./Settings";
import type { SettingsApi } from "./api";

const digits = (s: string) => s.replace(/\D/g, "").slice(0, 4);
const message = (r: PinResult) =>
  r === "locked" ? "Nhập sai nhiều lần. Hãy thử lại sau 30 giây." : "Mã PIN không đúng.";

function PinField({
  id, label, value, onChange, autoFocus,
}: { id: string; label: string; value: string; onChange: (v: string) => void; autoFocus?: boolean }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="password" inputMode="numeric" autoComplete="off" autoFocus={autoFocus}
        maxLength={4} className="h-12 w-40 text-center text-2xl tracking-[0.5em]"
        value={value} onChange={(e) => onChange(digits(e.target.value))} />
    </div>
  );
}

interface DialogProps {
  api: SettingsApi;
  /** "set": đặt hoặc đổi PIN; "clear": tắt PIN; null: đóng. */
  mode: "set" | "clear" | null;
  /** Đã có PIN hay chưa (quyết định có phải nhập PIN hiện tại không). */
  hasPin: boolean;
  onClose: () => void;
  onDone: () => void;
}

export function PinDialog({ api, mode, hasPin, onClose, onDone }: DialogProps) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => { setCurrent(""); setNext(""); setAgain(""); setError(""); }, [mode]);

  const needCurrent = hasPin;
  const valid =
    mode === "clear"
      ? current.length === 4
      : next.length === 4 && next === again && (!needCurrent || current.length === 4);

  const submit = async () => {
    if (!valid || !mode) return;
    setBusy(true);
    setError("");
    try {
      const r = mode === "clear" ? await api.clearPin(current) : await api.setPin(next, needCurrent ? current : undefined);
      if (r !== "ok") return setError(message(r));
      toast.success(mode === "clear" ? "Đã tắt mã PIN" : hasPin ? "Đã đổi mã PIN" : "Đã đặt mã PIN");
      onDone();
    } catch {
      setError("Có lỗi xảy ra. Hãy thử lại.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={mode !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{mode === "clear" ? "Tắt mã PIN" : hasPin ? "Đổi mã PIN" : "Đặt mã PIN"}</DialogTitle>
          <DialogDescription>
            {mode === "clear"
              ? "Nhập mã PIN hiện tại để tắt."
              : "Mã gồm 4 chữ số, hỏi khi mở các tab Từ vựng, Bộ câu hỏi, Học sinh và Cài đặt."}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          {(mode === "clear" || needCurrent) && (
            <PinField id="pin-cur" label="Mã PIN hiện tại" value={current} onChange={setCurrent} autoFocus />
          )}
          {mode === "set" && (
            <>
              <PinField id="pin-new" label="Mã PIN mới" value={next} onChange={setNext} autoFocus={!needCurrent} />
              <PinField id="pin-again" label="Nhập lại mã PIN mới" value={again} onChange={setAgain} />
              {again.length === 4 && next !== again && (
                <p className="text-sm text-red-700">Hai mã PIN chưa khớp.</p>
              )}
            </>
          )}
          {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Hủy</Button>
          <Button className="bg-emerald-700 hover:bg-emerald-800" disabled={!valid || busy} onClick={submit}>
            {mode === "clear" ? "Tắt PIN" : "Lưu"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Bọc các tab quản trị. Khi `enabled` mà chưa nhập đúng PIN thì chỉ hiện màn hình nhập;
 * nhập đúng một lần là mở cho đến khi tắt app (trạng thái nằm trong bộ nhớ).
 *
 *   <PinGate api={api} enabled={settings.security.pinEnabled}> …các tab… </PinGate>
 */
export function PinGate({ api, enabled, children }: { api: SettingsApi; enabled: boolean; children: ReactNode }) {
  const [unlocked, setUnlocked] = useState(false);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");

  if (!enabled || unlocked) return <>{children}</>;

  const tryUnlock = async (value: string) => {
    if (value.length < 4) return;
    const r = await api.verifyPin(value);
    if (r === "ok") return setUnlocked(true);
    setError(message(r));
    setPin("");
  };

  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 bg-stone-50">
      <h1 className="text-xl font-extrabold">Nhập mã PIN để tiếp tục</h1>
      <Input type="password" inputMode="numeric" autoComplete="off" autoFocus maxLength={4}
        aria-label="Mã PIN" className="h-14 w-44 text-center text-3xl tracking-[0.5em]"
        value={pin}
        onChange={(e) => { const v = digits(e.target.value); setPin(v); setError(""); void tryUnlock(v); }} />
      <p role="alert" className="min-h-5 text-sm text-red-700">{error}</p>
    </div>
  );
}
