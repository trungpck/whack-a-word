import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { Check, X } from "lucide-react";
import type { LevelType } from "shared/schema";

export type ImportRowStatus = "new" | "duplicate" | "error";

export type ImportPreviewRow = {
	rowNumber: number;
	word: string;
	meaning: string;
	topic: string;
	level: LevelType;
	status: ImportRowStatus;
	reason?: string;
};

export type ExistingWordRow = {
	id: string;
	word: string;
	meaning: string;
	topic: string;
	level: LevelType;
};

interface ExcelImportReviewProps {
	fileName: string;
	existingWords: ExistingWordRow[];
	previewRows: ImportPreviewRow[];
	onConfirm: () => void;
	onCancel: () => void;
}

const STATUS_BADGE: Record<ImportRowStatus, { label: string; className: string }> = {
	new: { label: "Thêm mới", className: "bg-green-100 text-green-800" },
	duplicate: { label: "Trùng", className: "bg-amber-100 text-amber-800" },
	error: { label: "Lỗi", className: "bg-red-100 text-red-800" },
};

export function ExcelImportReview({
	fileName,
	existingWords,
	previewRows,
	onConfirm,
	onCancel,
}: ExcelImportReviewProps) {
	const newCount = previewRows.filter((r) => r.status === "new").length;
	const duplicateCount = previewRows.filter((r) => r.status === "duplicate").length;
	const errorCount = previewRows.filter((r) => r.status === "error").length;

	return (
		<div className="space-y-4">
			<header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-4">
				<div>
					<h2 className="text-2xl font-extrabold">Xem trước dữ liệu nhập từ Excel</h2>
					<p className="text-sm text-muted-foreground">
						Tệp: <span className="font-semibold text-foreground">{fileName}</span>
					</p>
				</div>

				<div className="flex flex-wrap items-center gap-2">
					<Badge className="rounded-full bg-green-100 px-3 py-1 text-xs font-bold text-green-800">
						Thêm mới: {newCount}
					</Badge>
					<Badge className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
						Trùng: {duplicateCount}
					</Badge>
					<Badge className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-800">
						Lỗi: {errorCount}
					</Badge>
				</div>

				<div className="flex items-center gap-2">
					<Button
						type="button"
						variant="outline"
						className="h-11 rounded-xl border-2 bg-white font-bold"
						onClick={onCancel}
					>
						<X className="size-4" /> Hủy
					</Button>
					<Button
						type="button"
						onClick={onConfirm}
						className="h-11 rounded-xl border-2 border-green-800/40 bg-[#1f7a2e] px-5 font-bold text-white shadow-[0_4px_0_0_rgba(0,0,0,0.15)] hover:bg-green-600/90 active:translate-y-0.5 active:shadow-[0_2px_0_0_rgba(0,0,0,0.15)]"
					>
						<Check className="size-4" /> Xác nhận
					</Button>
				</div>
			</header>

			<div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
				<section className="overflow-hidden rounded-2xl border bg-white">
					<div className="border-b bg-muted/30 px-4 py-3">
						<h3 className="text-base font-extrabold">
							Dữ liệu hiện tại ({existingWords.length} từ)
						</h3>
					</div>
					<div className="max-h-[62vh] overflow-auto">
						<Table>
							<TableHeader>
								<TableRow className="hover:bg-transparent">
									<TableHead className="text-xs font-semibold">Từ</TableHead>
									<TableHead className="text-xs font-semibold">Nghĩa</TableHead>
									<TableHead className="text-xs font-semibold">Chủ đề</TableHead>
									<TableHead className="w-16 text-xs font-semibold">Cấp</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{existingWords.length === 0 ? (
									<TableRow>
										<TableCell colSpan={4} className="h-28 text-center text-muted-foreground">
											Chưa có từ vựng nào.
										</TableCell>
									</TableRow>
								) : (
									existingWords.map((w) => (
										<TableRow key={w.id}>
											<TableCell className="font-bold">{w.word}</TableCell>
											<TableCell>{w.meaning}</TableCell>
											<TableCell>{w.topic}</TableCell>
											<TableCell>{w.level}</TableCell>
										</TableRow>
									))
								)}
							</TableBody>
						</Table>
					</div>
				</section>

				<section className="overflow-hidden rounded-2xl border bg-white">
					<div className="border-b bg-muted/30 px-4 py-3">
						<h3 className="text-base font-extrabold">
							Dữ liệu từ tệp tải lên ({previewRows.length} dòng)
						</h3>
					</div>
					<div className="max-h-[62vh] overflow-auto">
						<Table>
							<TableHeader>
								<TableRow className="hover:bg-transparent">
									<TableHead className="text-xs font-semibold">Từ</TableHead>
									<TableHead className="text-xs font-semibold">Nghĩa</TableHead>
									<TableHead className="text-xs font-semibold">Chủ đề</TableHead>
									<TableHead className="w-14 text-xs font-semibold">Cấp</TableHead>
									<TableHead className="text-xs font-semibold">Trạng thái</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody>
								{previewRows.length === 0 ? (
									<TableRow>
										<TableCell colSpan={5} className="h-28 text-center text-muted-foreground">
											Tệp không có dòng dữ liệu nào.
										</TableCell>
									</TableRow>
								) : (
									previewRows.map((row) => {
										const badge = STATUS_BADGE[row.status];
										return (
											<TableRow
												key={`${row.rowNumber}-${row.word}-${row.meaning}`}
												className={cn(
													row.status === "new" && "bg-green-50/60",
													row.status === "duplicate" && "bg-amber-50/60",
													row.status === "error" && "bg-red-50/60",
												)}
											>
												<TableCell className="font-bold">{row.word || "—"}</TableCell>
												<TableCell>{row.meaning || "—"}</TableCell>
												<TableCell>{row.topic || "—"}</TableCell>
												<TableCell>{row.level}</TableCell>
												<TableCell>
													<div className="flex flex-col gap-0.5">
														<Badge
															variant="secondary"
															className={cn(
																"w-fit rounded-full px-2.5 text-[11px] font-bold",
																badge.className,
															)}
														>
															{badge.label}
														</Badge>
														{row.reason && (
															<span className="text-[11px] text-muted-foreground">
																{row.reason}
															</span>
														)}
													</div>
												</TableCell>
											</TableRow>
										);
									})
								)}
							</TableBody>
						</Table>
					</div>
				</section>
			</div>
		</div>
	);
}
