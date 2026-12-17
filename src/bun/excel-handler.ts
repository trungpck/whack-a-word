import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Utils } from "electrobun/bun";
import { buildVocabularyTemplateXlsx } from "../../shared/excel";

function getUniqueTemplatePath(directory: string): string {
	const baseName = "mau-nhap-tu-vung";
	const extension = ".xlsx";
	let candidate = join(directory, `${baseName}${extension}`);
	let counter = 1;

	while (existsSync(candidate)) {
		candidate = join(directory, `${baseName} (${counter})${extension}`);
		counter++;
	}

	return candidate;
}

export function saveVocabularyTemplate(topics: string[]): { filePath: string } {
	const downloadsDir = Utils.paths.downloads;
	mkdirSync(downloadsDir, { recursive: true });

	const filePath = getUniqueTemplatePath(downloadsDir);
	const bytes = buildVocabularyTemplateXlsx(topics);
	writeFileSync(filePath, bytes);
	Utils.showItemInFolder(filePath);

	return { filePath };
}
