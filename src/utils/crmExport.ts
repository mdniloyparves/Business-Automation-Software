export interface ExportSheet {
  name: string;
  headers: string[];
  rows: (string | number)[][];
  summaryRow?: (string | number)[];
}

const UTF8_ENCODER = new TextEncoder();

export function sanitizeSpreadsheetString(value: string, sanitizeFormulas: boolean): string {
  if (sanitizeFormulas && /^[=+\-@\t\r]/.test(value)) {
    return `'${value}`;
  }
  return value;
}

export function escapeCsvCell(value: string | number, sanitizeFormulas: boolean): string {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  const str = sanitizeSpreadsheetString(String(value ?? ''), sanitizeFormulas);
  return `"${str.replace(/"/g, '""')}"`;
}

export function buildCsvBlob(
  headers: string[],
  rows: (string | number)[][],
  options: {
    includeHeader?: boolean;
    summaryRow?: (string | number)[];
    sanitizeFormulas?: boolean;
  } = {}
): Blob {
  const { includeHeader = true, summaryRow, sanitizeFormulas = true } = options;
  const lines: string[] = [];

  if (includeHeader) {
    lines.push(headers.map((h) => escapeCsvCell(h, false)).join(','));
  }

  for (const row of rows) {
    lines.push(row.map((cell) => escapeCsvCell(cell, sanitizeFormulas)).join(','));
  }

  if (summaryRow && summaryRow.length > 0) {
    lines.push(summaryRow.map((cell) => escapeCsvCell(cell, false)).join(','));
  }

  // Prepend UTF-8 BOM so Microsoft Excel preserves international characters and symbols.
  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  return new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
}

export interface CsvReportSection {
  title: string;
  headers: string[];
  rows: (string | number)[][];
  summaryRow?: (string | number)[];
}

export function buildMultiSectionCsvBlob(
  reportTitle: string,
  metadataRows: (string | number)[][],
  sections: CsvReportSection[],
  sanitizeFormulas = true
): Blob {
  const lines: string[] = [];
  const pushRow = (cells: (string | number)[], sanitize = sanitizeFormulas) => {
    lines.push(cells.map((cell) => escapeCsvCell(cell, sanitize)).join(','));
  };

  pushRow([reportTitle], false);
  for (const meta of metadataRows) {
    pushRow(meta, false);
  }

  for (const section of sections) {
    lines.push('');
    pushRow([`=== ${section.title.toUpperCase()} ===`], false);
    if (section.headers.length > 0) {
      pushRow(section.headers, false);
    }
    for (const row of section.rows) {
      pushRow(row, sanitizeFormulas);
    }
    if (section.summaryRow && section.summaryRow.length > 0) {
      pushRow(section.summaryRow, false);
    }
  }

  // Prepend UTF-8 BOM and CRLF endings so Excel/Sheets open formatted sections cleanly.
  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  return new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
}

function escapeXml(value: string): string {
  return value
    // Strip characters disallowed by XML 1.0
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeSheetName(name: string, index: number): string {
  const cleaned = name.replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31);
  return cleaned || `Sheet${index + 1}`;
}

function columnIndexToLetter(index: number): string {
  let n = index + 1;
  let letters = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    letters = String.fromCharCode(65 + rem) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

function buildWorksheetXml(
  sheet: ExportSheet,
  includeHeader: boolean,
  sanitizeFormulas: boolean
): string {
  const colCount = Math.max(
    sheet.headers.length,
    ...sheet.rows.map((r) => r.length),
    sheet.summaryRow?.length ?? 0,
    1
  );

  // Estimate column widths from content (clamped between 10 and 42 characters)
  const widths = new Array<number>(colCount).fill(10);
  if (includeHeader) {
    sheet.headers.forEach((h, i) => {
      widths[i] = Math.max(widths[i], Math.min(42, String(h).length + 4));
    });
  }
  for (const row of sheet.rows) {
    row.forEach((cell, i) => {
      widths[i] = Math.max(widths[i], Math.min(42, String(cell ?? '').length + 3));
    });
  }
  if (sheet.summaryRow) {
    sheet.summaryRow.forEach((cell, i) => {
      widths[i] = Math.max(widths[i], Math.min(42, String(cell ?? '').length + 4));
    });
  }

  const colsXml = widths
    .map(
      (w, idx) =>
        `<col min="${idx + 1}" max="${idx + 1}" width="${w.toFixed(1)}" customWidth="1"/>`
    )
    .join('');

  const renderCell = (
    value: string | number,
    ref: string,
    styleIdx: number,
    shouldSanitize: boolean
  ): string => {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return `<c r="${ref}" s="${styleIdx}" t="n"><v>${value}</v></c>`;
    }
    const text = sanitizeSpreadsheetString(String(value ?? ''), shouldSanitize);
    return `<c r="${ref}" s="${styleIdx}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(
      text
    )}</t></is></c>`;
  };

  const rowsXml: string[] = [];
  let rowNum = 1;

  if (includeHeader && sheet.headers.length > 0) {
    const cells = sheet.headers
      .map((h, cIdx) => renderCell(h, `${columnIndexToLetter(cIdx)}${rowNum}`, 1, false))
      .join('');
    rowsXml.push(`<row r="${rowNum}" ht="22" customHeight="1">${cells}</row>`);
    rowNum += 1;
  }

  for (const row of sheet.rows) {
    const cells = row
      .map((cell, cIdx) =>
        renderCell(cell, `${columnIndexToLetter(cIdx)}${rowNum}`, 0, sanitizeFormulas)
      )
      .join('');
    rowsXml.push(`<row r="${rowNum}">${cells}</row>`);
    rowNum += 1;
  }

  if (sheet.summaryRow && sheet.summaryRow.length > 0) {
    const cells = sheet.summaryRow
      .map((cell, cIdx) =>
        renderCell(cell, `${columnIndexToLetter(cIdx)}${rowNum}`, 2, false)
      )
      .join('');
    rowsXml.push(`<row r="${rowNum}" ht="20" customHeight="1">${cells}</row>`);
  }

  const sheetViewsXml = includeHeader
    ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    : `<sheetViews><sheetView workbookViewId="0"/></sheetViews>`;

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  ${sheetViewsXml}
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml.join('')}</sheetData>
</worksheet>`;
}

// Precomputed CRC-32 table (IEEE 802.3 polynomial) for ZIP archive entries
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let j = 0; j < 8; j += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear());
  const dosDate = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  return { dosTime, dosDate };
}

function createZipBlob(files: { path: string; content: string }[], mimeType: string): Blob {
  const { dosTime, dosDate } = dosDateTime(new Date());
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = UTF8_ENCODER.encode(file.path);
    const dataBytes = UTF8_ENCODER.encode(file.content);
    const fileCrc = crc32(dataBytes);

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // Local file header signature
    lv.setUint16(4, 20, true); // Version needed to extract (2.0)
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // Compression method 0 (STORE)
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, fileCrc, true);
    lv.setUint32(18, dataBytes.length, true); // Compressed size
    lv.setUint32(22, dataBytes.length, true); // Uncompressed size
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true); // Extra field length
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    // Central directory header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // Central directory signature
    cv.setUint16(4, 20, true); // Version made by
    cv.setUint16(6, 20, true); // Version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 filename flag
    cv.setUint16(10, 0, true); // Method STORE
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, fileCrc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true); // Extra length
    cv.setUint16(32, 0, true); // Comment length
    cv.setUint16(34, 0, true); // Disk number start
    cv.setUint16(36, 0, true); // Internal attributes
    cv.setUint32(38, 0, true); // External attributes
    cv.setUint32(42, offset, true); // Relative offset of local header
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const endRecord = new Uint8Array(22);
  const ev = new DataView(endRecord.buffer);
  ev.setUint32(0, 0x06054b50, true); // End of central directory signature
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const blobParts: BlobPart[] = [...localParts, ...centralParts, endRecord].map(
    (part) => part.buffer.slice(part.byteOffset, part.byteOffset + part.byteLength) as ArrayBuffer
  );
  return new Blob(blobParts, { type: mimeType });
}

export function buildXlsxBlob(
  sheets: ExportSheet[],
  options: {
    includeHeader?: boolean;
    sanitizeFormulas?: boolean;
  } = {}
): Blob {
  const { includeHeader = true, sanitizeFormulas = true } = options;
  const safeSheets = sheets.map((s, i) => ({
    ...s,
    name: sanitizeSheetName(s.name, i),
  }));

  const contentTypesOverrides = safeSheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join('');

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${contentTypesOverrides}
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookSheetsXml = safeSheets
    .map(
      (s, i) =>
        `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`
    )
    .join('');

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>${workbookSheetsXml}</sheets>
</workbook>`;

  const workbookRelsEntries = safeSheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    )
    .join('');

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${workbookRelsEntries}
  <Relationship Id="rId${safeSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  // Styles: 0 = regular, 1 = bold header (slate fill), 2 = bold summary row (soft gray fill)
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="3">
    <font><sz val="11"/><name val="Calibri"/><color rgb="FF0F172A"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font>
    <font><b/><sz val="11"/><name val="Calibri"/><color rgb="FF0F172A"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1E293B"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border><left/><right/><top style="thin"><color rgb="FFCBD5E1"/></top><bottom style="thin"><color rgb="FFCBD5E1"/></bottom><diagonal/></border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="3">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
  </cellXfs>
</styleSheet>`;

  const files = [
    { path: '[Content_Types].xml', content: contentTypesXml },
    { path: '_rels/.rels', content: rootRelsXml },
    { path: 'xl/workbook.xml', content: workbookXml },
    { path: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml },
    { path: 'xl/styles.xml', content: stylesXml },
    ...safeSheets.map((sheet, i) => ({
      path: `xl/worksheets/sheet${i + 1}.xml`,
      content: buildWorksheetXml(sheet, includeHeader, sanitizeFormulas),
    })),
  ];

  return createZipBlob(
    files,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
