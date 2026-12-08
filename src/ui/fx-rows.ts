import type { CurrencyCode, DateStr, FxType } from '../domain/enums.js';
import type { FxBook } from '../domain/fx.js';
import type { SourceEvidence } from '../domain/source-evidence.js';

/**
 * 界面上用扁平的一行表示一条汇率：类型 + 生效日期 + 币种对 + 汇率。
 * 与 FxBook 之间可以无损互转：同一（类型, 日期, 有效期）的多行会合并成一本汇率簿的多个币种对。
 */
export interface FxRow {
  row_id: string;
  type: FxType;
  date: DateStr;
  valid_from?: DateStr;
  valid_to?: DateStr;
  from: CurrencyCode;
  to: CurrencyCode;
  rate: string;
  evidence?: SourceEvidence;
}

export function booksToRows(books: readonly FxBook[]): FxRow[] {
  const rows: FxRow[] = [];
  books.forEach((book) => {
    Object.entries(book.rates).forEach(([pair, rate], index) => {
      const [from, to] = pair.split('/');
      rows.push({
        row_id: `${book.id}-${index}`,
        type: book.type,
        date: book.date,
        ...(book.valid_from !== undefined ? { valid_from: book.valid_from } : {}),
        ...(book.valid_to !== undefined ? { valid_to: book.valid_to } : {}),
        from: from ?? '',
        to: to ?? '',
        rate,
        ...(book.evidence?.[pair] !== undefined ? { evidence: { ...book.evidence[pair] } } : {}),
      });
    });
  });
  return rows;
}

export function fxRowsIssues(rows: readonly FxRow[]): string[] {
  const issues: string[] = [];
  if (rows.some((r) => !r.from.trim() || !r.to.trim() || !r.rate.trim())) {
    issues.push('汇率行尚未填写完整，请补齐币种与汇率后再保存或导出；原行仍保留在当前界面与草稿中');
  }
  const keys = rows
    .filter((r) => r.from.trim() && r.to.trim())
    .map((r) => JSON.stringify([r.type, r.date, r.valid_from ?? '', r.valid_to ?? '', r.from.trim().toUpperCase(), r.to.trim().toUpperCase()]));
  if (new Set(keys).size !== keys.length) {
    issues.push('汇率行存在同适用期重复币种对，请核对并删去多余行，避免静默覆盖其中一条汇率');
  }
  return issues;
}

export function rowsToBooks(rows: readonly FxRow[]): FxBook[] {
  const grouped = new Map<string, FxBook>();
  const usedIds = new Set<string>();
  const uniqueId = (base: string): string => {
    let candidate = base;
    let suffix = 2;
    while (usedIds.has(candidate)) {
      candidate = `${base}-${suffix}`;
      suffix += 1;
    }
    usedIds.add(candidate);
    return candidate;
  };
  for (const row of rows) {
    if (row.from.trim() === '' || row.to.trim() === '' || row.rate.trim() === '') continue;
    const key = `${row.type}|${row.date}|${row.valid_from ?? ''}|${row.valid_to ?? ''}`;
    const book: FxBook =
      grouped.get(key) ?? {
        id: uniqueId(`fx-${key.replace(/[^A-Za-z0-9]/g, '-')}`),
        name: `${row.type} ${row.date}`,
        type: row.type,
        date: row.date,
        ...(row.valid_from !== undefined ? { valid_from: row.valid_from } : {}),
        ...(row.valid_to !== undefined ? { valid_to: row.valid_to } : {}),
        rates: {},
      };
    book.rates[`${row.from}/${row.to}`] = row.rate;
    if (row.evidence !== undefined) {
      book.evidence ??= {};
      book.evidence[`${row.from}/${row.to}`] = { ...row.evidence };
    } else if (book.evidence !== undefined) {
      delete book.evidence[`${row.from}/${row.to}`];
    }
    grouped.set(key, book);
  }
  return [...grouped.values()];
}
