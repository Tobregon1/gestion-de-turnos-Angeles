import { BRAND } from '@/lib/brand';
import { formatDateAR, getTodayISO } from '@/lib/formatters';
import type {
  Appointment,
  PaymentMethod,
  Transaction,
  TransactionCategory,
} from '@/types/studio';

export const MANUAL_INCOME_LABEL = 'Caja manual (sin turno)';

export interface ProfessionalBillingSummary {
  professional: string;
  income: number;
  appointmentsCount: number;
  averageTicket: number;
  share: number;
  pct: number;
  byMethod: Record<PaymentMethod, number>;
  isManualBucket: boolean;
}

export function computeProfessionalBilling(
  transactions: Transaction[],
  appointmentById: ReadonlyMap<string, Pick<Appointment, 'id' | 'professional'>>,
  knownProfessionals: string[] = []
): ProfessionalBillingSummary[] {
  const buckets = new Map<
    string,
    {
      professional: string;
      income: number;
      aptIds: Set<string>;
      manualCount: number;
      byMethod: Record<PaymentMethod, number>;
      isManualBucket: boolean;
    }
  >();

  const ensureBucket = (name: string, isManualBucket: boolean) => {
    const key = isManualBucket ? '__manual__' : name.trim().toLowerCase();
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        professional: name,
        income: 0,
        aptIds: new Set<string>(),
        manualCount: 0,
        byMethod: {
          Efectivo: 0,
          Transferencia: 0,
          'Tarjeta / Mercado Pago': 0,
        },
        isManualBucket,
      };
      buckets.set(key, bucket);
    }
    return bucket;
  };

  for (const prof of knownProfessionals) {
    if (prof.trim()) {
      ensureBucket(prof.trim(), false);
    }
  }

  let totalIncome = 0;

  for (const tx of transactions) {
    if (tx.type !== 'Ingreso') continue;
    const amount = Number(tx.amount) || 0;
    totalIncome += amount;

    const linkedApt = tx.appointmentId
      ? appointmentById.get(tx.appointmentId)
      : undefined;
    const profName = linkedApt?.professional?.trim() || null;

    const bucket = profName
      ? ensureBucket(profName, false)
      : ensureBucket(MANUAL_INCOME_LABEL, true);

    bucket.income += amount;
    bucket.byMethod[tx.method] = (bucket.byMethod[tx.method] ?? 0) + amount;
    if (linkedApt) {
      bucket.aptIds.add(linkedApt.id);
    } else {
      bucket.manualCount += 1;
    }
  }

  const rows: ProfessionalBillingSummary[] = [];
  for (const bucket of buckets.values()) {
    if (bucket.isManualBucket && bucket.income <= 0) continue;
    const appointmentsCount = bucket.isManualBucket
      ? bucket.manualCount
      : bucket.aptIds.size;
    const share = totalIncome > 0 ? bucket.income / totalIncome : 0;
    rows.push({
      professional: bucket.professional,
      income: bucket.income,
      appointmentsCount,
      averageTicket:
        appointmentsCount > 0
          ? Math.round(bucket.income / appointmentsCount)
          : 0,
      share,
      pct: Math.round(share * 100),
      byMethod: bucket.byMethod,
      isManualBucket: bucket.isManualBucket,
    });
  }

  return rows.toSorted((a, b) => {
    if (a.isManualBucket !== b.isManualBucket) {
      return a.isManualBucket ? 1 : -1;
    }
    if (b.income !== a.income) return b.income - a.income;
    return a.professional.localeCompare(b.professional);
  });
}

const PAYMENT_METHODS: PaymentMethod[] = [
  'Efectivo',
  'Transferencia',
  'Tarjeta / Mercado Pago',
];

const CATEGORIES: TransactionCategory[] = [
  'Manicura',
  'Peluquería',
  'Insumos',
  'Otros',
  'Egreso',
];

interface ZipEntry {
  name: string;
  data: Uint8Array;
}

// Tabla precomputada CRC-32 (IEEE 802.3) para archivo ZIP estándar
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function getDosTimestamp(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(1980, date.getFullYear());
  const dosTime =
    ((date.getHours() & 0x1f) << 11) |
    ((date.getMinutes() & 0x3f) << 5) |
    ((Math.floor(date.getSeconds() / 2) & 0x1f));
  const dosDate =
    (((year - 1980) & 0x7f) << 9) |
    (((date.getMonth() + 1) & 0x0f) << 5) |
    (date.getDate() & 0x1f);
  return { dosTime, dosDate };
}

/**
 * Empaqueta archivos XML en un archivo ZIP sin compresión (STORE, método 0),
 * 100% compatible con Microsoft Excel, Google Sheets, LibreOffice Calc y Apple Numbers.
 */
function buildZipArchive(entries: ZipEntry[]): Uint8Array {
  const encoder = new TextEncoder();
  const now = new Date();
  const { dosTime, dosDate } = getDosTimestamp(now);

  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = entry.data;
    const checksum = crc32(data);

    // Local File Header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true); // Signature
    lv.setUint16(4, 20, true); // Version needed (2.0)
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // Compression: STORE
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, checksum, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true); // Extra length
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, data);

    // Central Directory Header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true); // Signature
    cv.setUint16(4, 20, true); // Version made by
    cv.setUint16(6, 20, true); // Version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // Compression: STORE
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, checksum, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true); // Extra length
    cv.setUint16(32, 0, true); // Comment length
    cv.setUint16(34, 0, true); // Disk number
    cv.setUint16(36, 0, true); // Internal attrs
    cv.setUint32(38, 0, true); // External attrs
    cv.setUint32(42, offset, true); // Relative offset of local header
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + data.length;
  }

  const centralDirOffset = offset;
  let centralDirSize = 0;
  for (const part of centralParts) centralDirSize += part.length;

  // End of Central Directory Record (22 bytes)
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralDirSize, true);
  ev.setUint32(16, centralDirOffset, true);
  ev.setUint16(20, 0, true);

  const totalSize = centralDirOffset + centralDirSize + eocd.length;
  const output = new Uint8Array(totalSize);
  let cursor = 0;
  for (const part of localParts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  for (const part of centralParts) {
    output.set(part, cursor);
    cursor += part.length;
  }
  output.set(eocd, cursor);
  return output;
}

function escapeXml(raw: string): string {
  return raw
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colLetter(colIndexZeroBased: number): string {
  let n = colIndexZeroBased + 1;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

type CellSpec =
  | { type: 'str'; value: string; style?: number }
  | { type: 'num'; value: number; style?: number }
  | { type: 'formula'; formula: string; cachedValue: number; style?: number };

function renderRow(rowIndexOneBased: number, cells: CellSpec[]): string {
  const xmlCells = cells
    .map((cell, colIdx) => {
      const ref = `${colLetter(colIdx)}${rowIndexOneBased}`;
      const styleAttr = cell.style !== undefined ? ` s="${cell.style}"` : '';

      if (cell.type === 'str') {
        return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t xml:space="preserve">${escapeXml(cell.value)}</t></is></c>`;
      }
      if (cell.type === 'formula') {
        return `<c r="${ref}"${styleAttr}><f>${escapeXml(cell.formula)}</f><v>${cell.cachedValue}</v></c>`;
      }
      return `<c r="${ref}"${styleAttr}><v>${cell.value}</v></c>`;
    })
    .join('');

  return `<row r="${rowIndexOneBased}">${xmlCells}</row>`;
}

// Índices de estilos definidos en xl/styles.xml
const STYLE = {
  TEXT: 0,
  HEADER: 1,
  CURRENCY: 2,
  INCOME_TEXT: 3,
  EXPENSE_TEXT: 4,
  INCOME_CURRENCY: 5,
  EXPENSE_CURRENCY: 6,
  TOTAL_LABEL: 7,
  TOTAL_CURRENCY: 8,
  SECTION_TITLE: 9,
  PERCENT: 10,
  INTEGER: 11,
} as const;

function buildStylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1">
    <numFmt numFmtId="164" formatCode="&quot;$&quot;#,##0;&quot;-$&quot;#,##0;&quot;$&quot;0"/>
  </numFmts>
  <fonts count="5">
    <font><sz val="11"/><color rgb="FF3A3232"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FF3A3232"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FF047857"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFBE123C"/><name val="Calibri"/></font>
    <font><b/><sz val="13"/><color rgb="FF3A3232"/><name val="Calibri"/></font>
  </fonts>
  <fills count="5">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF9D8E6"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF7F3EE"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFEFE6DC"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="3">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFDFD3C3"/></left>
      <right style="thin"><color rgb="FFDFD3C3"/></right>
      <top style="thin"><color rgb="FFDFD3C3"/></top>
      <bottom style="thin"><color rgb="FFDFD3C3"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left/><right/>
      <top style="medium"><color rgb="FFD47B99"/></top>
      <bottom style="double"><color rgb="FFD47B99"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="12">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"><alignment vertical="center"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/>
    <xf numFmtId="164" fontId="2" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>
    <xf numFmtId="164" fontId="3" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>
    <xf numFmtId="0" fontId="1" fillId="3" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
    <xf numFmtId="164" fontId="1" fillId="3" borderId="2" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>
    <xf numFmtId="0" fontId="4" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
    <xf numFmtId="9" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
    <xf numFmtId="1" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
  </cellXfs>
</styleSheet>`;
}

function buildMovementsSheetXml(
  transactions: Transaction[],
  professionalByTxId: ReadonlyMap<string, string>
): string {
  const sorted = transactions.toSorted((a, b) => b.date.localeCompare(a.date));

  const headers: CellSpec[] = [
    { type: 'str', value: 'Fecha', style: STYLE.HEADER },
    { type: 'str', value: 'Tipo', style: STYLE.HEADER },
    { type: 'str', value: 'Concepto', style: STYLE.HEADER },
    { type: 'str', value: 'Rubro / Categoría', style: STYLE.HEADER },
    { type: 'str', value: 'Profesional', style: STYLE.HEADER },
    { type: 'str', value: 'Método de Pago', style: STYLE.HEADER },
    { type: 'str', value: 'Ingreso ($ ARS)', style: STYLE.HEADER },
    { type: 'str', value: 'Egreso ($ ARS)', style: STYLE.HEADER },
    { type: 'str', value: 'Impacto Neto ($ ARS)', style: STYLE.HEADER },
  ];

  const rows: string[] = [renderRow(1, headers)];

  let totalIn = 0;
  let totalOut = 0;

  sorted.forEach((tx, idx) => {
    const rowNum = idx + 2;
    const amount = Number(tx.amount) || 0;
    const isIncome = tx.type === 'Ingreso';
    const inAmount = isIncome ? amount : 0;
    const outAmount = isIncome ? 0 : amount;
    const netAmount = isIncome ? amount : -amount;
    const profLabel = professionalByTxId.get(tx.id) ?? '—';

    totalIn += inAmount;
    totalOut += outAmount;

    rows.push(
      renderRow(rowNum, [
        { type: 'str', value: formatDateAR(tx.date), style: STYLE.TEXT },
        {
          type: 'str',
          value: tx.type,
          style: isIncome ? STYLE.INCOME_TEXT : STYLE.EXPENSE_TEXT,
        },
        { type: 'str', value: tx.concept, style: STYLE.TEXT },
        { type: 'str', value: tx.category, style: STYLE.TEXT },
        { type: 'str', value: profLabel, style: STYLE.TEXT },
        { type: 'str', value: tx.method, style: STYLE.TEXT },
        {
          type: 'num',
          value: inAmount,
          style: isIncome ? STYLE.INCOME_CURRENCY : STYLE.CURRENCY,
        },
        {
          type: 'num',
          value: outAmount,
          style: !isIncome ? STYLE.EXPENSE_CURRENCY : STYLE.CURRENCY,
        },
        {
          type: 'num',
          value: netAmount,
          style: isIncome ? STYLE.INCOME_CURRENCY : STYLE.EXPENSE_CURRENCY,
        },
      ])
    );
  });

  const lastDataRow = sorted.length + 1;
  const totalsRowNum = lastDataRow + 1;

  if (sorted.length > 0) {
    rows.push(
      renderRow(totalsRowNum, [
        { type: 'str', value: 'TOTALES', style: STYLE.TOTAL_LABEL },
        {
          type: 'str',
          value: `${sorted.length} movimientos`,
          style: STYLE.TOTAL_LABEL,
        },
        { type: 'str', value: '', style: STYLE.TOTAL_LABEL },
        { type: 'str', value: '', style: STYLE.TOTAL_LABEL },
        { type: 'str', value: '', style: STYLE.TOTAL_LABEL },
        { type: 'str', value: '', style: STYLE.TOTAL_LABEL },
        {
          type: 'formula',
          formula: `SUM(G2:G${lastDataRow})`,
          cachedValue: totalIn,
          style: STYLE.TOTAL_CURRENCY,
        },
        {
          type: 'formula',
          formula: `SUM(H2:H${lastDataRow})`,
          cachedValue: totalOut,
          style: STYLE.TOTAL_CURRENCY,
        },
        {
          type: 'formula',
          formula: `SUM(I2:I${lastDataRow})`,
          cachedValue: totalIn - totalOut,
          style: STYLE.TOTAL_CURRENCY,
        },
      ])
    );
  }

  const maxConceptLen = Math.min(
    55,
    Math.max(24, ...sorted.map((t) => t.concept.length + 4))
  );

  const autoFilterXml =
    sorted.length > 0 ? `<autoFilter ref="A1:I${lastDataRow}"/>` : '';

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView workbookViewId="0">
      <pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <cols>
    <col min="1" max="1" width="14" customWidth="1"/>
    <col min="2" max="2" width="14" customWidth="1"/>
    <col min="3" max="3" width="${maxConceptLen}" customWidth="1"/>
    <col min="4" max="4" width="20" customWidth="1"/>
    <col min="5" max="5" width="20" customWidth="1"/>
    <col min="6" max="6" width="24" customWidth="1"/>
    <col min="7" max="7" width="18" customWidth="1"/>
    <col min="8" max="8" width="18" customWidth="1"/>
    <col min="9" max="9" width="20" customWidth="1"/>
  </cols>
  <sheetData>${rows.join('')}</sheetData>
  ${autoFilterXml}
</worksheet>`;
}

function buildSummarySheetXml(
  transactions: Transaction[],
  filterDescription: string,
  professionalBilling: ProfessionalBillingSummary[]
): string {
  let totalIn = 0;
  let totalOut = 0;
  let inCount = 0;
  let outCount = 0;

  const byMethod = new Map<PaymentMethod, number>(
    PAYMENT_METHODS.map((m) => [m, 0])
  );
  const byCategory = new Map<
    TransactionCategory,
    { income: number; expense: number }
  >(CATEGORIES.map((c) => [c, { income: 0, expense: 0 }]));

  for (const tx of transactions) {
    const amount = Number(tx.amount) || 0;
    const catStats = byCategory.get(tx.category) ?? { income: 0, expense: 0 };
    if (tx.type === 'Ingreso') {
      totalIn += amount;
      inCount++;
      byMethod.set(tx.method, (byMethod.get(tx.method) ?? 0) + amount);
      catStats.income += amount;
    } else {
      totalOut += amount;
      outCount++;
      catStats.expense += amount;
    }
    byCategory.set(tx.category, catStats);
  }

  const rows: string[] = [];
  let r = 1;

  rows.push(
    renderRow(r++, [
      {
        type: 'str',
        value: `${BRAND.name} — Resumen de Caja y Finanzas`,
        style: STYLE.SECTION_TITLE,
      },
    ])
  );
  rows.push(
    renderRow(r++, [
      { type: 'str', value: 'Exportado el', style: STYLE.TEXT },
      { type: 'str', value: formatDateAR(getTodayISO()), style: STYLE.TEXT },
    ])
  );
  rows.push(
    renderRow(r++, [
      { type: 'str', value: 'Filtro aplicado', style: STYLE.TEXT },
      { type: 'str', value: filterDescription, style: STYLE.TEXT },
    ])
  );
  r++; // fila en blanco

  // Bloque 1: Totales generales
  rows.push(
    renderRow(r++, [
      { type: 'str', value: 'Indicador', style: STYLE.HEADER },
      { type: 'str', value: 'Monto ($ ARS)', style: STYLE.HEADER },
      { type: 'str', value: 'Movimientos', style: STYLE.HEADER },
    ])
  );
  rows.push(
    renderRow(r++, [
      { type: 'str', value: 'Ingresos Totales', style: STYLE.INCOME_TEXT },
      { type: 'num', value: totalIn, style: STYLE.INCOME_CURRENCY },
      { type: 'num', value: inCount, style: STYLE.INTEGER },
    ])
  );
  rows.push(
    renderRow(r++, [
      { type: 'str', value: 'Egresos Totales', style: STYLE.EXPENSE_TEXT },
      { type: 'num', value: totalOut, style: STYLE.EXPENSE_CURRENCY },
      { type: 'num', value: outCount, style: STYLE.INTEGER },
    ])
  );
  rows.push(
    renderRow(r++, [
      { type: 'str', value: 'Balance Neto', style: STYLE.TOTAL_LABEL },
      { type: 'num', value: totalIn - totalOut, style: STYLE.TOTAL_CURRENCY },
      { type: 'num', value: transactions.length, style: STYLE.TOTAL_LABEL },
    ])
  );
  r++; // fila en blanco

  // Bloque 2: Ingresos por método de pago
  rows.push(
    renderRow(r++, [
      { type: 'str', value: 'Ingresos por Método de Pago', style: STYLE.HEADER },
      { type: 'str', value: 'Monto ($ ARS)', style: STYLE.HEADER },
      { type: 'str', value: 'Participación', style: STYLE.HEADER },
    ])
  );
  for (const method of PAYMENT_METHODS) {
    const amount = byMethod.get(method) ?? 0;
    const share = totalIn > 0 ? amount / totalIn : 0;
    rows.push(
      renderRow(r++, [
        { type: 'str', value: method, style: STYLE.TEXT },
        { type: 'num', value: amount, style: STYLE.CURRENCY },
        { type: 'num', value: share, style: STYLE.PERCENT },
      ])
    );
  }
  r++; // fila en blanco

  // Bloque 3: Desglose por Rubro / Categoría
  rows.push(
    renderRow(r++, [
      { type: 'str', value: 'Rubro / Categoría', style: STYLE.HEADER },
      { type: 'str', value: 'Ingresos ($ ARS)', style: STYLE.HEADER },
      { type: 'str', value: 'Egresos ($ ARS)', style: STYLE.HEADER },
      { type: 'str', value: 'Neto ($ ARS)', style: STYLE.HEADER },
    ])
  );
  for (const cat of CATEGORIES) {
    const stats = byCategory.get(cat) ?? { income: 0, expense: 0 };
    rows.push(
      renderRow(r++, [
        { type: 'str', value: cat, style: STYLE.TEXT },
        { type: 'num', value: stats.income, style: STYLE.INCOME_CURRENCY },
        { type: 'num', value: stats.expense, style: STYLE.EXPENSE_CURRENCY },
        {
          type: 'num',
          value: stats.income - stats.expense,
          style: STYLE.CURRENCY,
        },
      ])
    );
  }

  // Bloque 4: Facturación por Profesional
  if (professionalBilling.length > 0) {
    r++; // fila en blanco
    rows.push(
      renderRow(r++, [
        { type: 'str', value: 'Facturación por Profesional', style: STYLE.HEADER },
        { type: 'str', value: 'Ingresos ($ ARS)', style: STYLE.HEADER },
        { type: 'str', value: 'Turnos', style: STYLE.HEADER },
        { type: 'str', value: 'Ticket Promedio', style: STYLE.HEADER },
        { type: 'str', value: 'Participación', style: STYLE.HEADER },
      ])
    );
    let profTotalIncome = 0;
    let profTotalApts = 0;
    for (const item of professionalBilling) {
      profTotalIncome += item.income;
      profTotalApts += item.appointmentsCount;
      rows.push(
        renderRow(r++, [
          { type: 'str', value: item.professional, style: STYLE.TEXT },
          {
            type: 'num',
            value: item.income,
            style: STYLE.INCOME_CURRENCY,
          },
          {
            type: 'num',
            value: item.appointmentsCount,
            style: STYLE.INTEGER,
          },
          {
            type: 'num',
            value: item.averageTicket,
            style: STYLE.CURRENCY,
          },
          {
            type: 'num',
            value: item.share,
            style: STYLE.PERCENT,
          },
        ])
      );
    }
    rows.push(
      renderRow(r++, [
        { type: 'str', value: 'TOTAL INGRESOS', style: STYLE.TOTAL_LABEL },
        {
          type: 'num',
          value: profTotalIncome,
          style: STYLE.TOTAL_CURRENCY,
        },
        {
          type: 'num',
          value: profTotalApts,
          style: STYLE.TOTAL_LABEL,
        },
        {
          type: 'num',
          value:
            profTotalApts > 0
              ? Math.round(profTotalIncome / profTotalApts)
              : 0,
          style: STYLE.TOTAL_CURRENCY,
        },
        {
          type: 'num',
          value: profTotalIncome > 0 ? 1 : 0,
          style: STYLE.PERCENT,
        },
      ])
    );
  }

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols>
    <col min="1" max="1" width="34" customWidth="1"/>
    <col min="2" max="2" width="20" customWidth="1"/>
    <col min="3" max="3" width="16" customWidth="1"/>
    <col min="4" max="4" width="20" customWidth="1"/>
    <col min="5" max="5" width="16" customWidth="1"/>
  </cols>
  <sheetData>${rows.join('')}</sheetData>
</worksheet>`;
}

export interface ExcelExportContext {
  filterDescription?: string;
  professionalByTxId?: ReadonlyMap<string, string>;
  professionalBilling?: ProfessionalBillingSummary[];
}

export function buildTransactionsExcelBytes(
  transactions: Transaction[],
  context: string | ExcelExportContext = 'Todos los movimientos'
): Uint8Array {
  const encoder = new TextEncoder();
  const resolved: ExcelExportContext =
    typeof context === 'string' ? { filterDescription: context } : context;
  const filterDescription =
    resolved.filterDescription ?? 'Todos los movimientos';
  const professionalByTxId =
    resolved.professionalByTxId ?? new Map<string, string>();
  const professionalBilling = resolved.professionalBilling ?? [];

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="Movimientos" sheetId="1" r:id="rId1"/>
    <sheet name="Resumen" sheetId="2" r:id="rId2"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const entries: ZipEntry[] = [
    { name: '[Content_Types].xml', data: encoder.encode(contentTypesXml) },
    { name: '_rels/.rels', data: encoder.encode(rootRelsXml) },
    { name: 'xl/workbook.xml', data: encoder.encode(workbookXml) },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data: encoder.encode(workbookRelsXml),
    },
    { name: 'xl/styles.xml', data: encoder.encode(buildStylesXml()) },
    {
      name: 'xl/worksheets/sheet1.xml',
      data: encoder.encode(
        buildMovementsSheetXml(transactions, professionalByTxId)
      ),
    },
    {
      name: 'xl/worksheets/sheet2.xml',
      data: encoder.encode(
        buildSummarySheetXml(
          transactions,
          filterDescription,
          professionalBilling
        )
      ),
    },
  ];

  return buildZipArchive(entries);
}

export function downloadTransactionsExcel(
  transactions: Transaction[],
  options?: {
    filename?: string;
    filterDescription?: string;
    professionalByTxId?: ReadonlyMap<string, string>;
    professionalBilling?: ProfessionalBillingSummary[];
  }
): void {
  const bytes = buildTransactionsExcelBytes(transactions, {
    filterDescription: options?.filterDescription ?? 'Todos los movimientos',
    professionalByTxId: options?.professionalByTxId,
    professionalBilling: options?.professionalBilling,
  });
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download =
    options?.filename ?? `${BRAND.name}_Caja_${getTodayISO()}.xlsx`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
