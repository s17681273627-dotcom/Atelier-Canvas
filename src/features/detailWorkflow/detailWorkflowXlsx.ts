import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import type { InteriorMedia } from '../interiorDesign/interiorDesign';
import { createScreenItem } from './detailWorkflowStore';
import type {
    DetailCompetitorRef,
    DetailScreenItem,
    DetailScreenKind,
    DetailScreenRatio,
} from './detailWorkflowTypes';

export interface ParsedWorkbookRow {
    sheetName: string;
    rowIndex: number;
    cells: string[];
    comments: string[];
}

export interface ParsedWorkbookResult {
    fileName: string;
    sheetNames: string[];
    rows: ParsedWorkbookRow[];
    rawSheetDigest: string;
    suggestedScreens: DetailScreenItem[];
    extractedRefs: DetailCompetitorRef[];
    warnings: string[];
}

const IMAGE_EXT_MIME: Record<string, string> = {
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
};

function uid(): string {
    return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `xlsx-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function cleanText(value: unknown): string {
    return String(value ?? '')
        .replace(/\r\n/g, '\n')
        .replace(/\s+/g, ' ')
        .trim();
}

function detectKind(sheetName: string, rowText: string): DetailScreenKind {
    const merged = `${sheetName} ${rowText}`;
    if (/sku|规格|套装|版本/i.test(merged)) return 'sku';
    if (/主图|首图|推广图|头图|轮播/i.test(merged)) return 'main';
    return 'detail';
}

function detectRatio(kind: DetailScreenKind, rowText: string): DetailScreenRatio {
    if (/16\s*[:：xX×]\s*9/.test(rowText)) return '16:9';
    if (/4\s*[:：xX×]\s*5/.test(rowText)) return '4:5';
    if (/3\s*[:：xX×]\s*4/.test(rowText)) return '3:4';
    if (/1\s*[:：xX×]\s*1/.test(rowText)) return '1:1';
    if (/9\s*[:：xX×]\s*16/.test(rowText)) return '9:16';
    return kind === 'detail' ? '9:16' : '1:1';
}

function isHeaderLikeRow(cells: string[]): boolean {
    const joined = cells.join(' ');
    return /^(屏序|序号|模块|页面|编号|屏号)\b/.test(joined) || (
        /文案|卖点|画面|参考/.test(joined) && /序号|屏序|模块|主题/.test(joined)
    );
}

/** 从 XLSX 文本行启发式构建初步屏序，供用户直接编辑或再交给 AI 5 项排雷。 */
export function buildSuggestedScreensFromRows(rows: ParsedWorkbookRow[]): DetailScreenItem[] {
    const screens: DetailScreenItem[] = [];
    let detailNo = 1;
    let mainNo = 1;
    let skuNo = 1;

    for (const row of rows) {
        if (!row.cells.length) continue;
        if (isHeaderLikeRow(row.cells)) continue;
        const merged = row.cells.join(' | ');
        if (merged.length < 2) continue;

        const kind = detectKind(row.sheetName, merged);
        const ratio = detectRatio(kind, merged);
        const titleCandidate = row.cells.find((c) => c.length >= 2 && c.length <= 28 && !/^\d+$/.test(c))
            || row.cells[0].slice(0, 24);
        const copyText = row.cells.join('\n');
        const leaveBlankNote = row.comments.join('；')
            || (/留白|检测报告|logo|Logo|LOGO|待贴|参数栏/.test(merged) ? '含留白/待贴/未核实参数提示，请核对后保留干净区域' : '');

        const code = kind === 'detail'
            ? String(detailNo++).padStart(2, '0')
            : kind === 'main'
                ? `M${mainNo++}`
                : `S${skuNo++}`;

        screens.push(createScreenItem({
            code,
            kind,
            title: titleCandidate,
            copyText,
            leaveBlankNote,
            ratio,
        }));
        if (screens.length >= 40) break;
    }

    return screens;
}

/** 在纯浏览器环境下把超过体积/像素上限的图片等比压缩成 PNG/JPEG 再交给 assetStore。 */
async function normalizeImageBlobForStore(blob: Blob, fileName: string): Promise<File> {
    const safeName = fileName.replace(/[<>:"/\\|?*]/g, '_') || 'sheet-image.png';
    if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') {
        return new File([blob], safeName, { type: blob.type || 'image/png' });
    }
    const maxBytes = 9 * 1024 * 1024;
    const maxPixels = 16_000_000;
    const maxEdge = 2400;
    let bitmap: ImageBitmap | null = null;
    try {
        bitmap = await createImageBitmap(blob);
        if (blob.size <= maxBytes && bitmap.width * bitmap.height <= maxPixels && Math.max(bitmap.width, bitmap.height) <= maxEdge) {
            return new File([blob], safeName, { type: blob.type || 'image/png' });
        }
        const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height), Math.sqrt(maxPixels / (bitmap.width * bitmap.height)));
        const width = Math.max(1, Math.round(bitmap.width * scale));
        const height = Math.max(1, Math.round(bitmap.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return new File([blob], safeName, { type: blob.type || 'image/png' });
        ctx.drawImage(bitmap, 0, 0, width, height);
        const compressed = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
        if (!compressed) return new File([blob], safeName, { type: blob.type || 'image/png' });
        return new File([compressed], safeName.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' });
    } catch {
        return new File([blob], safeName, { type: blob.type || 'image/png' });
    } finally {
        bitmap?.close();
    }
}

/** 解析 xl/drawings/* 与 xl/cellimages.xml（兼容 WPS DISPIMG），尽可能把 xl/media/* 映射回行号/标签。 */
async function collectMediaRowHints(zip: JSZip): Promise<Map<string, { note: string; rowIndex?: number }>> {
    const hints = new Map<string, { note: string; rowIndex?: number }>();

    const drawingFiles = Object.keys(zip.files).filter((p) => /^xl\/drawings\/drawing\d+\.xml$/i.test(p));
    for (const drawingPath of drawingFiles) {
        const relsPath = drawingPath.replace('xl/drawings/', 'xl/drawings/_rels/') + '.rels';
        const relsFile = zip.file(relsPath);
        const drawingFile = zip.file(drawingPath);
        if (!relsFile || !drawingFile) continue;
        const relsXml = await relsFile.async('text');
        const drawingXml = await drawingFile.async('text');

        const relMap = new Map<string, string>();
        for (const match of relsXml.matchAll(/Id="([^"]+)"[^>]*Target="([^"]+)"/g)) {
            const target = match[2].replace(/^\.\.\//, 'xl/').replace(/^\//, '');
            relMap.set(match[1], target);
        }
        const anchorPattern = /<xdr:(?:twoCellAnchor|oneCellAnchor)[\s\S]*?<\/xdr:(?:twoCellAnchor|oneCellAnchor)>/g;
        for (const block of drawingXml.matchAll(anchorPattern)) {
            const xml = block[0];
            const rowMatch = xml.match(/<xdr:from>[\s\S]*?<xdr:row>(\d+)<\/xdr:row>/);
            const embedMatch = xml.match(/r:embed="([^"]+)"/);
            if (!embedMatch) continue;
            const mediaPath = relMap.get(embedMatch[1]);
            if (!mediaPath) continue;
            const rowIndex = rowMatch ? Number(rowMatch[1]) + 1 : undefined;
            hints.set(mediaPath, {
                note: rowIndex ? `表格第 ${rowIndex} 行内嵌图` : '表格内嵌图',
                rowIndex,
            });
        }
    }

    // 兼容 WPS 嵌入式图片 cellimages.xml（DISPIMG 公式）
    const cellImgXmlFile = zip.file('xl/cellimages.xml');
    const cellImgRelsFile = zip.file('xl/_rels/cellimages.xml.rels');
    if (cellImgXmlFile && cellImgRelsFile) {
        const xml = await cellImgXmlFile.async('text');
        const rels = await cellImgRelsFile.async('text');
        const relMap = new Map<string, string>();
        for (const match of rels.matchAll(/Id="([^"]+)"[^>]*Target="([^"]+)"/g)) {
            const target = match[2].replace(/^\.\.\//, 'xl/').replace(/^\//, '');
            relMap.set(match[1], target);
        }
        for (const block of xml.matchAll(/<etc:cellImage[\s\S]*?<\/etc:cellImage>/g)) {
            const nameMatch = block[0].match(/name="([^"]+)"/);
            const embedMatch = block[0].match(/r:embed="([^"]+)"/);
            if (!embedMatch) continue;
            const mediaPath = relMap.get(embedMatch[1]);
            if (mediaPath && !hints.has(mediaPath)) {
                hints.set(mediaPath, {
                    note: nameMatch ? `WPS 嵌图（${nameMatch[1]}）` : 'WPS 单元格嵌图',
                });
            }
        }
    }

    return hints;
}

export async function parseDetailWorkbookFile(
    file: File,
    importImage?: (file: File) => Promise<InteriorMedia>,
    maxImages = 40,
): Promise<ParsedWorkbookResult> {
    const warnings: string[] = [];
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    const rows: ParsedWorkbookRow[] = [];

    for (const sheetName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sheetName];
        if (!sheet) continue;
        const ref = sheet['!ref'];
        if (!ref) continue;
        const range = XLSX.utils.decode_range(ref);

        for (let r = range.s.r; r <= range.e.r; r += 1) {
            const cells: string[] = [];
            const comments: string[] = [];
            for (let c = range.s.c; c <= range.e.c; c += 1) {
                const addr = XLSX.utils.encode_cell({ r, c });
                const cell = sheet[addr];
                if (!cell) continue;
                const text = cleanText(cell.w ?? cell.v);
                if (text && !/=DISPIMG\(/i.test(text)) {
                    cells.push(text);
                }
                if (Array.isArray(cell.c)) {
                    for (const comment of cell.c) {
                        const ct = cleanText(comment?.t);
                        if (ct) comments.push(ct);
                    }
                }
            }
            if (cells.length || comments.length) {
                rows.push({ sheetName, rowIndex: r + 1, cells, comments });
            }
        }
    }

    const digestLines: string[] = [];
    for (const row of rows.slice(0, 120)) {
        const commentPart = row.comments.length ? ` [批注: ${row.comments.join('；')}]` : '';
        digestLines.push(`[${row.sheetName}#R${row.rowIndex}] ${row.cells.join(' | ')}${commentPart}`);
    }
    const rawSheetDigest = digestLines.join('\n').slice(0, 16000);
    if (rows.length > 120) {
        warnings.push(`表格共 ${rows.length} 行非空内容，AI 摘要已截取前 120 行。`);
    }

    const extractedRefs: DetailCompetitorRef[] = [];
    const isZipWorkbook = /\.xlsx$/i.test(file.name) || new Uint8Array(buffer.slice(0, 2)).join(',') === '80,75';
    if (isZipWorkbook && importImage) {
        try {
            const zip = await JSZip.loadAsync(buffer);
            const hints = await collectMediaRowHints(zip);
            const mediaPaths = Object.keys(zip.files)
                .filter((p) => /^xl\/media\/[^/]+$/i.test(p) && !zip.files[p].dir)
                .sort();
            let skipped = 0;
            for (const mediaPath of mediaPaths) {
                if (extractedRefs.length >= maxImages) {
                    skipped += 1;
                    continue;
                }
                const ext = mediaPath.split('.').pop()?.toLowerCase() || '';
                const mime = IMAGE_EXT_MIME[ext];
                if (!mime) {
                    skipped += 1;
                    continue;
                }
                try {
                    const bytes = await zip.file(mediaPath)!.async('arraybuffer');
                    const blob = new Blob([bytes], { type: mime });
                    const rawName = mediaPath.split('/').pop() || `image.${ext}`;
                    const normalized = await normalizeImageBlobForStore(blob, rawName);
                    const media = await importImage(normalized);
                    const hint = hints.get(mediaPath);
                    extractedRefs.push({
                        id: uid(),
                        note: hint?.note ?? `表格提取图片（${rawName}）`,
                        rowIndex: hint?.rowIndex,
                        media,
                    });
                } catch {
                    skipped += 1;
                }
            }
            if (skipped > 0) {
                warnings.push(`已跳过 ${skipped} 张不支持格式、损坏或超出上限（${maxImages} 张）的表格内嵌图。`);
            }
        } catch {
            warnings.push('未能解析表格中的内嵌图片，已保留全部文字与批注。');
        }
    } else if (!isZipWorkbook) {
        warnings.push('当前为旧版 .xls 格式，仅提取文字与批注；如需自动抽内嵌图，请另存为 .xlsx。');
    }

    const suggestedScreens = buildSuggestedScreensFromRows(rows);
    return {
        fileName: file.name,
        sheetNames: [...workbook.SheetNames],
        rows,
        rawSheetDigest,
        suggestedScreens,
        extractedRefs,
        warnings,
    };
}
