import type { SheetData } from "write-excel-file/browser";

type Cell = string | number;
type ExcelCell = { value: string | number; fontWeight?: "bold" };
export type ExcelSection = {
  title?: string;
  headers: string[];
  rows: Cell[][];
  total?: Cell[];
};

const cell = (value: Cell, bold = false): ExcelCell => ({
  value: typeof value === "number" && Number.isFinite(value) ? value : String(value ?? ""),
  ...(bold ? { fontWeight: "bold" as const } : {}),
});

async function writeWorkbook(filename: string, data: SheetData, columns: number): Promise<void> {
  const { default: writeExcelFile } = await import("write-excel-file/browser");
  const blob = await writeExcelFile(data, {
    sheet: "Laporan",
    columns: Array.from({ length: Math.max(1, columns) }, () => ({ width: 24 })),
  }).toBlob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Generates a real XLSX workbook from the successfully loaded report. */
export async function downloadExcel(filename: string, headers: string[], rows: (string | number)[][]): Promise<void> {
  const data: SheetData = [
    headers.map((value) => cell(value, true)),
    ...rows.map((row) => row.map((value) => cell(value))),
  ];
  await writeWorkbook(filename, data, headers.length);
}

/** Generates one XLSX sheet with every report section, title, and total row. */
export async function downloadExcelSections(filename: string, sections: ExcelSection[]): Promise<void> {
  const data: SheetData = [];
  let columns = 1;
  sections.forEach((section, index) => {
    if (index > 0) data.push([]);
    if (section.title) data.push([cell(section.title, true)]);
    data.push(section.headers.map((value) => cell(value, true)));
    for (const row of section.rows) data.push(row.map((value) => cell(value)));
    if (section.total) data.push(section.total.map((value) => cell(value, true)));
    columns = Math.max(columns, section.headers.length);
  });
  await writeWorkbook(filename, data, columns);
}
