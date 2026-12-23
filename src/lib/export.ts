import type { SheetData } from "write-excel-file/browser";

/** Generates a real XLSX workbook from the successfully loaded report. */
export async function downloadExcel(filename: string, headers: string[], rows: (string | number)[][]): Promise<void> {
  const { default: writeExcelFile } = await import("write-excel-file/browser");
  const data: SheetData = [
    headers.map((value) => ({ value, fontWeight: "bold" })),
    ...rows.map((row) => row.map((value) => ({ value: typeof value === "number" && Number.isFinite(value) ? value : String(value ?? "") }))),
  ];
  const blob = await writeExcelFile(data, { sheet: "Laporan", columns: headers.map(() => ({ width: 24 })) }).toBlob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
