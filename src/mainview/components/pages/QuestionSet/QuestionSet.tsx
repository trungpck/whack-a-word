import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { toast as reactToast } from "react-toastify";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { electrobun } from "@/lib/electrobun";
import type { QuestionSetSummaryType, QuestionSetType } from "shared/schema";
import { QuestionItemPreview } from "./QuestionCard";
import QuestionSetEditor from "./QuestionSetEditor";
import { questionSetApi } from "./question-set-api";

export default function QuestionSetPage() {
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingSetId, setEditingSetId] = useState<number | undefined>();
  const [sets, setSets] = useState<QuestionSetSummaryType[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedSet, setSelectedSet] = useState<QuestionSetType | null>(null);
  const [loadingSets, setLoadingSets] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const refreshSets = useCallback(async (preferredId?: number) => {
    try {
      const result = await questionSetApi.listSets();
      setSets(result);
      setSelectedId((current) => {
        if (preferredId !== undefined && result.some((item) => item.id === preferredId)) {
          return preferredId;
        }
        if (current !== null && result.some((item) => item.id === current)) return current;
        return result[0]?.id ?? null;
      });
      setError(null);
    } catch (loadError) {
      console.error("Could not load question sets:", loadError);
      setError(loadError instanceof Error ? loadError.message : String(loadError));
    } finally {
      setLoadingSets(false);
    }
  }, []);

  useEffect(() => {
    if (!electrobun.rpc) {
      setError("Bun RPC is not available");
      setLoadingSets(false);
      return;
    }
    void refreshSets();
  }, [refreshSets]);

  useEffect(() => {
    if (selectedId === null) {
      setSelectedSet(null);
      return;
    }

    let active = true;
    setLoadingDetail(true);
    void questionSetApi.loadSet(selectedId)
      .then((result) => {
        if (active) {
          setSelectedSet(result);
          setError(result ? null : "Không tìm thấy bộ câu hỏi đã chọn.");
        }
      })
      .catch((loadError: unknown) => {
        if (!active) return;
        console.error("Could not load question-set details:", loadError);
        setError(loadError instanceof Error ? loadError.message : String(loadError));
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });

    return () => {
      active = false;
    };
  }, [selectedId]);

  const deleteSelectedSet = async (id: number, setName: string) => {
    setDeleting(true);
    try {
      await questionSetApi.deleteSet(id);
      toast.success(`Đã xóa bộ câu hỏi "${setName}"`);
      setSelectedId(null);
      setSelectedSet(null);
      await refreshSets();
    } catch (deleteError) {
      console.error("Could not delete question set:", deleteError);
      const message = deleteError instanceof Error ? deleteError.message : "Không thể xóa bộ câu hỏi.";
      toast.error(message);
      setError(message);
    } finally {
      setDeleting(false);
    }
  };

  const requestDeleteSelectedSet = () => {
    if (selectedId === null) return;
    const id = selectedId;
    const setName = sets.find((set) => set.id === id)?.name ?? "bộ câu hỏi này";

    reactToast(
      ({ closeToast }) => (
        <div className="question-set-delete-confirmation flex w-full flex-col gap-5">
          <div className="text-center">
            <p className="text-lg font-bold text-stone-900">Xác nhận xóa bộ câu hỏi</p>
            <p className="mt-2 break-words text-sm text-stone-600">
              Bạn có chắc muốn xóa <span className="font-semibold text-stone-800">"{setName}"</span>?
              Thao tác này không thể hoàn tác.
            </p>
          </div>
          <div className="flex w-full gap-3">
            <Button
              type="button"
              variant="destructive"
              className="h-10 flex-1"
              onClick={() => {
                closeToast();
                void deleteSelectedSet(id, setName);
              }}
            >
              Xác nhận xóa
            </Button>
            <Button type="button" variant="outline" className="h-10 flex-1" onClick={closeToast}>
              Hủy
            </Button>
          </div>
        </div>
      ),
      {
        containerId: "question-set-delete",
        type: "warning",
        closeButton: false,
        closeOnClick: false,
        draggable: false,
        autoClose: false,
      },
    );
  };

  if (!electrobun.rpc) {
    return <p role="alert">Bun RPC is not available</p>;
  }

  if (editorOpen) {
    return (
      <QuestionSetEditor
        api={questionSetApi}
        setId={editingSetId}
        onCancel={() => setEditorOpen(false)}
        onSaved={(id) => {
          setEditorOpen(false);
          void refreshSets(id);
          setSelectedId(id);
          setLoadingDetail(true);
          void questionSetApi.loadSet(id)
            .then((result) => {
              setSelectedSet(result);
              setError(result ? null : "Không tìm thấy bộ câu hỏi đã lưu.");
            })
            .catch((loadError: unknown) => {
              console.error("Could not reload saved question set:", loadError);
              setError(loadError instanceof Error ? loadError.message : String(loadError));
            })
            .finally(() => setLoadingDetail(false));
        }}
      />
    );
  }

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-stone-50 p-5 text-stone-900">
      <header className="mb-4">
        <h1 className="text-2xl font-extrabold text-stone-900">Bộ câu hỏi</h1>
        <p className="mt-1 text-sm text-stone-600">Chọn một bộ để xem các từ đã thêm.</p>
      </header>

      {error && (
        <p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[minmax(280px,0.8fr)_minmax(0,1.5fr)]">
        <section className="flex min-h-0 flex-col overflow-hidden rounded-xl border bg-white">
          <h2 className="border-b px-4 py-3 font-bold">Danh sách bộ câu hỏi</h2>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-white">
                <TableRow>
                  <TableHead>Tên bộ câu hỏi</TableHead>
                  <TableHead className="w-24 text-right">Số từ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sets.map((set) => (
                  <TableRow
                    key={set.id}
                    data-state={selectedId === set.id ? "selected" : undefined}
                    className={selectedId === set.id ? "bg-emerald-50" : ""}
                    onClick={() => setSelectedId(set.id)}
                    onDoubleClick={() => {
                      setEditingSetId(set.id);
                      setEditorOpen(true);
                    }}
                  >
                    <TableCell className="whitespace-normal">
                      <button
                        type="button"
                        onClick={() => setSelectedId(set.id)}
                        className="w-full text-left font-semibold hover:text-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
                      >
                        {set.name}
                      </button>
                    </TableCell>
                    <TableCell className="text-right">{set.itemCount}</TableCell>
                  </TableRow>
                ))}
                {!loadingSets && sets.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={2} className="py-8 text-center text-stone-500">
                      Chưa có bộ câu hỏi nào.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            {loadingSets && <p className="p-4 text-sm text-stone-500">Đang tải bộ câu hỏi…</p>}
          </div>
          <div className="flex gap-2 border-t p-3">
            <Button
              type="button"
              onClick={() => {
                setEditingSetId(undefined);
                setEditorOpen(true);
              }}
              className="h-11 flex-1 bg-emerald-700 font-bold hover:bg-emerald-800"
            >
              + Tạo mới bộ câu hỏi
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={requestDeleteSelectedSet}
              disabled={selectedId === null || deleting}
              className="h-11 flex-1 font-bold"
            >
              {deleting ? "Đang xóa…" : "Xóa bộ câu hỏi"}
            </Button>
          </div>
        </section>

        <section className="flex min-h-0 flex-col overflow-hidden rounded-xl border bg-white">
          <div className="border-b px-4 py-3">
            <h2 className="font-bold">
              {selectedSet ? selectedSet.name : "Các từ trong bộ câu hỏi"}
            </h2>
            {selectedSet && (
              <p className="mt-1 text-sm text-stone-600">
                {selectedSet.items.length} từ trong bộ câu hỏi
              </p>
            )}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {loadingDetail ? (
              <p className="p-6 text-center text-stone-500">Đang tải danh sách từ…</p>
            ) : selectedSet ? (
              <ol className="flex flex-col gap-2.5 p-3.5">
                  {selectedSet.items.map((item, index) => (
                    <QuestionItemPreview
                      key={item.key}
                      item={item}
                      index={index}
                      options={selectedSet.options}
                    />
                  ))}
              </ol>
            ) : (
              <p className="p-6 text-center text-stone-500">
                Chọn bộ câu hỏi ở bảng bên trái để xem danh sách từ.
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
