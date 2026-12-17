export type ExcelCellValue = string | number;

const CRC_TABLE = (() => {
	const table = new Uint32Array(256);
	for (let i = 0; i < 256; i++) {
		let c = i;
		for (let k = 0; k < 8; k++) {
			c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
		}
		table[i] = c >>> 0;
	}
	return table;
})();

function crc32(data: Uint8Array): number {
	let crc = 0xffffffff;
	for (let i = 0; i < data.length; i++) {
		crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
	}
	return (crc ^ 0xffffffff) >>> 0;
}

function stripInvalidXmlChars(value: string): string {
	let result = "";
	for (let i = 0; i < value.length; i++) {
		const code = value.charCodeAt(i);
		if (code === 0x09 || code === 0x0a || code === 0x0d || code >= 0x20) {
			result += value[i];
		}
	}
	return result;
}

function escapeXml(value: string): string {
	return stripInvalidXmlChars(value)
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&apos;");
}

function decodeXmlEntities(text: string): string {
	return text.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (_, entity: string) => {
		if (entity === "amp") return "&";
		if (entity === "lt") return "<";
		if (entity === "gt") return ">";
		if (entity === "quot") return '"';
		if (entity === "apos") return "'";
		if (entity.startsWith("#x")) {
			return String.fromCodePoint(Number.parseInt(entity.slice(2), 16));
		}
		return String.fromCodePoint(Number.parseInt(entity.slice(1), 10));
	});
}

function colIndexToLetter(index: number): string {
	let n = index + 1;
	let result = "";
	while (n > 0) {
		const rem = (n - 1) % 26;
		result = String.fromCharCode(65 + rem) + result;
		n = Math.floor((n - 1) / 26);
	}
	return result;
}

function colLetterToIndex(ref: string): number {
	const letters = ref.replace(/\d+$/, "").toUpperCase();
	let col = 0;
	for (let i = 0; i < letters.length; i++) {
		col = col * 26 + (letters.charCodeAt(i) - 64);
	}
	return Math.max(0, col - 1);
}

function buildWorksheetXml(
	rows: ExcelCellValue[][],
	options: { colWidths: number[]; headerStyle?: number; topicListFormula?: string },
): string {
	const colsXml = options.colWidths
		.map(
			(width, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${width}" customWidth="1"/>`,
		)
		.join("");

	const rowsXml = rows
		.map((row, rIdx) => {
			const rowNum = rIdx + 1;
			const cellsXml = row
				.map((cell, cIdx) => {
					const ref = `${colIndexToLetter(cIdx)}${rowNum}`;
					const styleAttr =
						rIdx === 0 && options.headerStyle !== undefined ? ` s="${options.headerStyle}"` : "";
					if (typeof cell === "number" && Number.isFinite(cell)) {
						return `<c r="${ref}"${styleAttr}><v>${cell}</v></c>`;
					}
					const text = escapeXml(String(cell));
					return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t xml:space="preserve">${text}</t></is></c>`;
				})
				.join("");
			return `<row r="${rowNum}">${cellsXml}</row>`;
		})
		.join("");

	const dataValidationsXml = options.topicListFormula
		? `<dataValidations count="1"><dataValidation type="list" allowBlank="0" showInputMessage="1" showErrorMessage="1" sqref="C2:C1000"><formula1>${escapeXml(options.topicListFormula)}</formula1></dataValidation></dataValidations>`
		: "";

	return [
		'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
		'<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
		`<cols>${colsXml}</cols>`,
		`<sheetData>${rowsXml}</sheetData>`,
		dataValidationsXml,
		"</worksheet>",
	].join("");
}

function buildZip(entries: { name: string; content: string }[]): Uint8Array {
	const encoder = new TextEncoder();
	const localChunks: Uint8Array[] = [];
	const centralChunks: Uint8Array[] = [];
	let offset = 0;

	for (const entry of entries) {
		const nameBytes = encoder.encode(entry.name);
		const data = encoder.encode(entry.content);
		const crc = crc32(data);

		const localHeader = new Uint8Array(30 + nameBytes.length);
		const lv = new DataView(localHeader.buffer);
		lv.setUint32(0, 0x04034b50, true);
		lv.setUint16(4, 20, true);
		lv.setUint16(6, 0x0800, true);
		lv.setUint16(8, 0, true);
		lv.setUint16(10, 0, true);
		lv.setUint16(12, 0x5421, true);
		lv.setUint32(14, crc, true);
		lv.setUint32(18, data.length, true);
		lv.setUint32(22, data.length, true);
		lv.setUint16(26, nameBytes.length, true);
		lv.setUint16(28, 0, true);
		localHeader.set(nameBytes, 30);

		localChunks.push(localHeader, data);

		const centralHeader = new Uint8Array(46 + nameBytes.length);
		const cv = new DataView(centralHeader.buffer);
		cv.setUint32(0, 0x02014b50, true);
		cv.setUint16(4, 20, true);
		cv.setUint16(6, 20, true);
		cv.setUint16(8, 0x0800, true);
		cv.setUint16(10, 0, true);
		cv.setUint16(12, 0, true);
		cv.setUint16(14, 0x5421, true);
		cv.setUint32(16, crc, true);
		cv.setUint32(20, data.length, true);
		cv.setUint32(24, data.length, true);
		cv.setUint16(28, nameBytes.length, true);
		cv.setUint16(30, 0, true);
		cv.setUint16(32, 0, true);
		cv.setUint16(34, 0, true);
		cv.setUint16(36, 0, true);
		cv.setUint32(38, 0, true);
		cv.setUint32(42, offset, true);
		centralHeader.set(nameBytes, 46);

		centralChunks.push(centralHeader);
		offset += localHeader.length + data.length;
	}

	const centralSize = centralChunks.reduce((sum, c) => sum + c.length, 0);
	const eocd = new Uint8Array(22);
	const ev = new DataView(eocd.buffer);
	ev.setUint32(0, 0x06054b50, true);
	ev.setUint16(4, 0, true);
	ev.setUint16(6, 0, true);
	ev.setUint16(8, entries.length, true);
	ev.setUint16(10, entries.length, true);
	ev.setUint32(12, centralSize, true);
	ev.setUint32(16, offset, true);
	ev.setUint16(20, 0, true);

	const totalSize = offset + centralSize + eocd.length;
	const output = new Uint8Array(totalSize);
	let cursor = 0;
	for (const chunk of localChunks) {
		output.set(chunk, cursor);
		cursor += chunk.length;
	}
	for (const chunk of centralChunks) {
		output.set(chunk, cursor);
		cursor += chunk.length;
	}
	output.set(eocd, cursor);
	return output;
}

/**
 * Tạo tệp Excel (.xlsx) mẫu để điền dữ liệu nhập hàng loạt từ vựng.
 * Sheet 1 ("Từ vựng") chứa cột word, meaning, topic, level và các dòng ví dụ.
 */
export function buildVocabularyTemplateXlsx(topics: string[] = []): Uint8Array {
	const availableTopics = topics.filter((t) => t.trim().length > 0);
	const t1 = availableTopics[0] ?? "Động vật";
	const t2 = availableTopics[1] ?? availableTopics[0] ?? "Trái cây";
	const t3 = availableTopics[2] ?? availableTopics[0] ?? "Phương tiện";

	const vocabRows: ExcelCellValue[][] = [
		["word", "meaning", "topic", "level"],
		["dog", "con chó", t1, 1],
		["apple", "quả táo", t2, 1],
		["bicycle", "xe đạp", t3, 2],
	];

	const topicListFormula =
		availableTopics.length > 0
			? `"${availableTopics.map((t) => t.replace(/"/g, '""')).join(",")}"`
			: undefined;

	const sheet1 = buildWorksheetXml(vocabRows, {
		colWidths: [22, 28, 22, 12],
		headerStyle: 1,
		topicListFormula,
	});

	const contentTypes = [
		'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
		'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">',
		'<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
		'<Default Extension="xml" ContentType="application/xml"/>',
		'<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
		'<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>',
		'<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>',
		"</Types>",
	].join("");

	const rootRels = [
		'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
		'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
		'<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>',
		"</Relationships>",
	].join("");

	const workbook = [
		'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
		'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">',
		"<sheets>",
		'<sheet name="Từ vựng" sheetId="1" r:id="rId1"/>',
		"</sheets>",
		"</workbook>",
	].join("");

	const workbookRels = [
		'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
		'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">',
		'<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>',
		'<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>',
		"</Relationships>",
	].join("");

	const styles = [
		'<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
		'<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">',
		'<fonts count="2">',
		'<font><sz val="11"/><name val="Calibri"/></font>',
		'<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>',
		"</fonts>",
		'<fills count="3">',
		'<fill><patternFill patternType="none"/></fill>',
		'<fill><patternFill patternType="gray125"/></fill>',
		'<fill><patternFill patternType="solid"><fgColor rgb="FF1F7A2E"/><bgColor indexed="64"/></patternFill></fill>',
		"</fills>",
		'<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>',
		'<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>',
		'<cellXfs count="2">',
		'<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>',
		'<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>',
		"</cellXfs>",
		"</styleSheet>",
	].join("");

	return buildZip([
		{ name: "[Content_Types].xml", content: contentTypes },
		{ name: "_rels/.rels", content: rootRels },
		{ name: "xl/workbook.xml", content: workbook },
		{ name: "xl/_rels/workbook.xml.rels", content: workbookRels },
		{ name: "xl/styles.xml", content: styles },
		{ name: "xl/worksheets/sheet1.xml", content: sheet1 },
	]);
}

async function inflateRaw(compressed: Uint8Array): Promise<Uint8Array> {
	const copy = new Uint8Array(compressed.length);
	copy.set(compressed);
	const stream = new Blob([copy]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
	return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function readZipEntries(bytes: Uint8Array): Promise<Map<string, string>> {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const minOffset = Math.max(0, bytes.length - 65557);
	let eocdOffset = -1;
	for (let i = bytes.length - 22; i >= minOffset; i--) {
		if (view.getUint32(i, true) === 0x06054b50) {
			eocdOffset = i;
			break;
		}
	}
	if (eocdOffset < 0) {
		throw new Error("Tệp Excel không hợp lệ (không tìm thấy cấu trúc ZIP)");
	}

	const entryCount = view.getUint16(eocdOffset + 10, true);
	let cdCursor = view.getUint32(eocdOffset + 16, true);
	const decoder = new TextDecoder("utf-8");
	const files = new Map<string, string>();

	for (let i = 0; i < entryCount; i++) {
		if (view.getUint32(cdCursor, true) !== 0x02014b50) break;
		const method = view.getUint16(cdCursor + 10, true);
		const compressedSize = view.getUint32(cdCursor + 20, true);
		const nameLen = view.getUint16(cdCursor + 28, true);
		const extraLen = view.getUint16(cdCursor + 30, true);
		const commentLen = view.getUint16(cdCursor + 32, true);
		const localOffset = view.getUint32(cdCursor + 42, true);
		const name = decoder.decode(bytes.subarray(cdCursor + 46, cdCursor + 46 + nameLen));
		cdCursor += 46 + nameLen + extraLen + commentLen;

		if (!name.endsWith(".xml") && !name.endsWith(".rels")) continue;
		if (view.getUint32(localOffset, true) !== 0x04034b50) continue;

		const lhNameLen = view.getUint16(localOffset + 26, true);
		const lhExtraLen = view.getUint16(localOffset + 28, true);
		const dataStart = localOffset + 30 + lhNameLen + lhExtraLen;
		const rawSlice = bytes.subarray(dataStart, dataStart + compressedSize);

		const payload =
			method === 0 ? rawSlice : method === 8 ? await inflateRaw(rawSlice) : new Uint8Array(0);
		if (payload.length > 0) {
			files.set(name, decoder.decode(payload));
		}
	}

	return files;
}

function extractTagTexts(xml: string, tagName: string): string {
	const regex = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)</${tagName}>`, "g");
	let out = "";
	for (const match of xml.matchAll(regex)) {
		out += decodeXmlEntities(match[1]);
	}
	return out;
}

function parseSharedStrings(xml?: string): string[] {
	if (!xml) return [];
	const strings: string[] = [];
	const siRegex = /<si(?:\s[^>]*)?>([\s\S]*?)<\/si>/g;
	for (const match of xml.matchAll(siRegex)) {
		strings.push(extractTagTexts(match[1], "t"));
	}
	return strings;
}

function findFirstSheetPath(files: Map<string, string>): string {
	const workbook = files.get("xl/workbook.xml");
	const rels = files.get("xl/_rels/workbook.xml.rels");
	if (workbook && rels) {
		const sheetMatch = workbook.match(/<sheet\b[^>]*r:id="([^"]+)"/);
		if (sheetMatch) {
			const rId = sheetMatch[1];
			const relRegex = new RegExp(
				`<Relationship\\b[^>]*Id="${rId}"[^>]*Target="([^"]+)"|<Relationship\\b[^>]*Target="([^"]+)"[^>]*Id="${rId}"`,
			);
			const relMatch = rels.match(relRegex);
			const target = relMatch?.[1] ?? relMatch?.[2];
			if (target) {
				const normalized = target.replace(/^\/+/, "");
				return normalized.startsWith("xl/") ? normalized : `xl/${normalized}`;
			}
		}
	}
	return "xl/worksheets/sheet1.xml";
}

function parseWorksheetRows(sheetXml: string, sharedStrings: string[]): string[][] {
	const rows: string[][] = [];
	const rowRegex = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
	const cellRegex = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;

	for (const rowMatch of sheetXml.matchAll(rowRegex)) {
		const cells: string[] = [];
		let fallbackCol = 0;

		for (const cellMatch of rowMatch[1].matchAll(cellRegex)) {
			const attrs = cellMatch[1];
			const inner = cellMatch[2] ?? "";
			const refMatch = attrs.match(/\br="([A-Za-z]+\d+)"/);
			const colIdx = refMatch ? colLetterToIndex(refMatch[1]) : fallbackCol;
			fallbackCol = colIdx + 1;

			const typeMatch = attrs.match(/\bt="([^"]+)"/);
			const cellType = typeMatch?.[1];

			let value = "";
			if (cellType === "inlineStr") {
				value = extractTagTexts(inner, "t");
			} else if (cellType === "s") {
				const idxText = extractTagTexts(inner, "v");
				const idx = Number.parseInt(idxText, 10);
				value = Number.isFinite(idx) ? (sharedStrings[idx] ?? "") : "";
			} else {
				value = extractTagTexts(inner, "v");
			}

			while (cells.length <= colIdx) cells.push("");
			cells[colIdx] = value.trim();
		}

		if (cells.some((c) => c.length > 0)) {
			rows.push(cells);
		}
	}

	return rows;
}

export function parseCsvRows(text: string): string[][] {
	const cleaned = text.replace(/^\uFEFF/, "");
	const rows: string[][] = [];
	for (const rawLine of cleaned.split(/\r?\n/)) {
		const line = rawLine.trim();
		if (!line) continue;
		const cells: string[] = [];
		let current = "";
		let inQuotes = false;
		for (let i = 0; i < line.length; i++) {
			const ch = line[i];
			if (ch === '"') {
				if (inQuotes && line[i + 1] === '"') {
					current += '"';
					i++;
				} else {
					inQuotes = !inQuotes;
				}
			} else if (ch === "," && !inQuotes) {
				cells.push(current.trim());
				current = "";
			} else {
				current += ch;
			}
		}
		cells.push(current.trim());
		rows.push(cells);
	}
	return rows;
}

/**
 * Đọc danh sách dòng [word, meaning, topic, level] từ tệp .xlsx hoặc .csv.
 */
export async function parseVocabularyFileRows(file: {
	name: string;
	text: () => Promise<string>;
	arrayBuffer: () => Promise<ArrayBuffer>;
}): Promise<string[][]> {
	if (file.name.toLowerCase().endsWith(".xlsx")) {
		const files = await readZipEntries(new Uint8Array(await file.arrayBuffer()));
		const sheetPath = findFirstSheetPath(files);
		const sheetXml = files.get(sheetPath);
		if (!sheetXml) {
			throw new Error("Không tìm thấy trang tính dữ liệu trong tệp Excel");
		}
		const sharedStrings = parseSharedStrings(files.get("xl/sharedStrings.xml"));
		return parseWorksheetRows(sheetXml, sharedStrings);
	}
	return parseCsvRows(await file.text());
}
