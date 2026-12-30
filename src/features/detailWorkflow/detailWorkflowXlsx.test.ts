import { describe, expect, it, vi } from 'vitest';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import { parseDetailWorkbookFile } from './detailWorkflowXlsx';

const ONE_PIXEL_PNG = Uint8Array.from(
    Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64'),
);

async function buildSampleXlsx(): Promise<File> {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
        ['屏序', '模块', '文案内容'],
        ['01', '首屏主视觉', '2000W 大功率高压洗车机，左上角留白待贴 Logo'],
        ['02', '核心泵头', '斜盘柱塞泵剖面图'],
        ['M1', '主图1', '爆款首图 1:1 比例'],
        ['S1', 'SKU 标配款', '标配主机 + 短枪'],
    ]);
    ws.C2.c = [{ a: '设计师', t: '顶部天空留白 35%' }];
    XLSX.utils.book_append_sheet(wb, ws, '详情需求');
    const baseBytes = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

    const zip = await JSZip.loadAsync(baseBytes);
    zip.file('xl/media/image1.png', ONE_PIXEL_PNG);
    zip.file(
        'xl/drawings/drawing1.xml',
        '<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><xdr:twoCellAnchor><xdr:from><xdr:row>1</xdr:row></xdr:from><xdr:pic><xdr:blipFill><a:blip xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" r:embed="rId1"/></xdr:blipFill></xdr:pic></xdr:twoCellAnchor></xdr:wsDr>',
    );
    zip.file(
        'xl/drawings/_rels/drawing1.xml.rels',
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="../media/image1.png"/></Relationships>',
    );
    const mergedBytes = await zip.generateAsync({ type: 'uint8array' });
    return new File([mergedBytes], 'test-demand.xlsx', {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
}

describe('detailWorkflowXlsx', () => {
    it('extracts rows, comments, suggested screens, and isolates embedded images', async () => {
        const importImage = vi.fn(async (file: File) => ({
            name: file.name,
            width: 1,
            height: 1,
            url: `blob:${file.name}`,
        }));

        const file = await buildSampleXlsx();
        const result = await parseDetailWorkbookFile(file, importImage);

        expect(result.sheetNames).toEqual(['详情需求']);
        expect(result.rawSheetDigest).toContain('2000W 大功率高压洗车机');
        expect(result.rawSheetDigest).toContain('顶部天空留白 35%');

        expect(result.suggestedScreens.map((s) => s.kind)).toEqual(['detail', 'detail', 'main', 'sku']);
        expect(result.suggestedScreens[0].leaveBlankNote).toContain('顶部天空留白 35%');

        expect(importImage).toHaveBeenCalledTimes(1);
        expect(result.extractedRefs).toHaveLength(1);
        expect(result.extractedRefs[0].rowIndex).toBe(2);
        expect(result.extractedRefs[0].note).toContain('第 2 行');
    });
});
