import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { Settings } from "./Settings";
import type { SettingsApi } from "./api";
import { Row, Section } from "./setting-ui";

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

type Summary = Awaited<ReturnType<SettingsApi["dataSummary"]>>;

export function DataSection({
  api, onSettingsReset,
}: { api: SettingsApi; onSettingsReset: (s: Settings) => void }) {
  const [info, setInfo] = useState<{ dataDir: string } | null>(null);
  const [sum, setSum] = useState<Summary | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<"history" | "settings" | null>(null);
  const [typed, setTyped] = useState("");

  const refresh = () => api.dataSummary().then(setSum);
  useEffect(() => { api.appInfo().then(setInfo); refresh(); }, [api]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try { await fn(); } catch { toast.error("Thao tác không thành công. Hãy thử lại."); } finally { setBusy(null); }
  };

  const backup = () => run("backup", async () => {
    const path = await api.backup();
    if (path) toast.success(`Đã sao lưu: ${path}`);
  });

  const restore = () => run("restore", async () => {
    const r = await api.restore();
    if (r === "invalid") toast.error("File không phải bản sao lưu hợp lệ của app.");
    // r === "ok": app sẽ tự khởi động lại; "cancelled": không làm gì
  });

  const exportWords = () => run("export", async () => {
    const path = await api.exportWords();
    if (path) toast.success(`Đã xuất danh sách từ: ${path}`);
  });

  const doConfirm = async () => {
    if (confirm === "history") {
      const r = await api.clearPlayHistory();
      toast.success(`Đã xóa ${r.sessions} lượt chơi (${r.attempts} lượt trả lời)`);
      refresh();
    } else if (confirm === "settings") {
      onSettingsReset(await api.resetSettings());
      toast.success("Đã khôi phục cài đặt mặc định");
    }
    setConfirm(null);
    setTyped("");
  };

  return (
    <>
      <Section id="data" title="Dữ liệu" description="Sao lưu để không mất dữ liệu khi đổi máy hoặc máy hỏng.">
        <Row label="Dữ liệu hiện có"
          hint={sum ? `${sum.words} từ · ${sum.questionSets} bộ câu hỏi · ${sum.students} học sinh · ${mb(sum.dbBytes)}` : "Đang tải…"}>
          <Button variant="outline" disabled={busy !== null} onClick={exportWords}>Xuất từ vựng ra Excel</Button>
        </Row>
        <Row label="Sao lưu và khôi phục" hint="Bản sao lưu là một file duy nhất, chứa toàn bộ từ, bộ câu hỏi, học sinh và lịch sử chơi.">
          <Button variant="outline" disabled={busy !== null} onClick={restore}>Khôi phục…</Button>
          <Button className="bg-emerald-700 hover:bg-emerald-800" disabled={busy !== null} onClick={backup}>
            Sao lưu ngay
          </Button>
        </Row>
        <Row label="Thư mục dữ liệu" hint={info?.dataDir ?? "…"}>
          <Button variant="outline" onClick={() => api.openDataDir()}>Mở thư mục</Button>
        </Row>

        <div className="my-4 rounded-xl border border-red-200 bg-red-50/50 px-4">
          <div className="divide-y divide-red-100">
            <Row label="Xóa lịch sử chơi"
              hint="Xóa mọi lượt chơi và đặt lại tiến độ của tất cả học sinh (từ đã thuộc, độ chính xác, chuỗi ngày). Không xóa học sinh, từ vựng hay bộ câu hỏi.">
              <Button variant="outline" className="border-red-300 text-red-700" onClick={() => setConfirm("history")}>
                Xóa lịch sử…
              </Button>
            </Row>
            <Row label="Khôi phục cài đặt mặc định" hint="Đưa luật chơi, âm thanh, giao diện về như ban đầu. Mã PIN được giữ nguyên.">
              <Button variant="outline" className="border-red-300 text-red-700" onClick={() => setConfirm("settings")}>
                Khôi phục…
              </Button>
            </Row>
          </div>
        </div>
      </Section>

      <Dialog open={confirm !== null} onOpenChange={(o) => { if (!o) { setConfirm(null); setTyped(""); } }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{confirm === "history" ? "Xóa toàn bộ lịch sử chơi?" : "Khôi phục cài đặt mặc định?"}</DialogTitle>
            <DialogDescription>
              {confirm === "history"
                ? "Thao tác này không thể hoàn tác. Hãy sao lưu trước nếu bạn chưa chắc. Gõ XÓA để xác nhận."
                : "Các cài đặt hiện tại sẽ bị thay bằng giá trị mặc định."}
            </DialogDescription>
          </DialogHeader>
          {confirm === "history" && (
            <Input aria-label="Gõ XÓA để xác nhận" className="h-11" value={typed}
              onChange={(e) => setTyped(e.target.value)} autoFocus />
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => { setConfirm(null); setTyped(""); }}>Hủy</Button>
            <Button variant="destructive"
              disabled={confirm === "history" && typed.trim().toUpperCase() !== "XÓA"} onClick={doConfirm}>
              {confirm === "history" ? "Xóa lịch sử" : "Khôi phục"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function AboutSection({ api }: { api: SettingsApi }) {
  const [info, setInfo] = useState<{ version: string } | null>(null);
  const [update, setUpdate] = useState<{ available: boolean; version?: string } | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => { api.appInfo().then(setInfo); }, [api]);

  const check = async () => {
    setChecking(true);
    try { setUpdate(await api.checkUpdate()); }
    catch { toast.error("Không kiểm tra được cập nhật. Kiểm tra kết nối mạng."); }
    finally { setChecking(false); }
  };

  return (
    <Section id="about" title="Thông tin ứng dụng">
      <Row label="Phiên bản" hint={info ? `Whack-a-Word ${info.version}` : "…"}>
        {update && !update.available && <Badge variant="secondary">Đang dùng bản mới nhất</Badge>}
        {update?.available ? (
          <Button className="bg-emerald-700 hover:bg-emerald-800" onClick={() => api.installUpdate()}>
            Cập nhật lên {update.version}
          </Button>
        ) : (
          <Button variant="outline" disabled={checking} onClick={check}>
            {checking ? "Đang kiểm tra…" : "Kiểm tra cập nhật"}
          </Button>
        )}
      </Row>
    </Section>
  );
}
