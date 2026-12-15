/**
 * Sequential document numbering with financial year format for Indian ERP & GST Billing
 * Format: PREFIX/YYYY-YY/SEQUENCE (e.g. KK/2026-27/0001)
 */

export function getCurrentFinancialYear(date: Date = new Date()): string {
  const month = date.getMonth(); // 0 is January, 2 is March, 3 is April
  const fullYear = date.getFullYear();

  if (month >= 3) {
    // April to December: current year to next year
    const nextYearShort = String((fullYear + 1) % 100).padStart(2, '0');
    return `${fullYear}-${nextYearShort}`;
  } else {
    // January to March: prev year to current year
    const prevYear = fullYear - 1;
    const currentYearShort = String(fullYear % 100).padStart(2, '0');
    return `${prevYear}-${currentYearShort}`;
  }
}

export function formatDocumentNumber(
  prefix: string,
  sequence: number,
  financialYear: string = getCurrentFinancialYear(),
  padding: number = 4
): string {
  const seqStr = String(sequence).padStart(padding, '0');
  return `${prefix}/${financialYear}/${seqStr}`;
}

export function parseDocumentSequence(docNumber: string): number | null {
  const parts = docNumber.split('/');
  if (parts.length >= 3) {
    const seq = parseInt(parts[parts.length - 1], 10);
    return isNaN(seq) ? null : seq;
  }
  return null;
}
