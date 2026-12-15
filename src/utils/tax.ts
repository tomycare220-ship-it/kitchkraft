/**
 * GST and Tax Calculations for Commercial Kitchen Equipment (Indian Tax Compliance)
 */

export interface TaxItem {
  id: string;
  name: string;
  hsnCode?: string;
  quantity: number;
  unitPrice: number; // in INR
  gstRate: number; // e.g. 18 for 18%
  discountPercent?: number;
}

export interface TaxCalculationResult {
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalGst: number;
  grossAmount: number;
  roundOff: number;
  netPayable: number;
  amountInWords: string;
}

/**
 * Calculates GST based on place of supply and items
 * Default company state is "Gujarat" or intra-state
 */
export function calculateTax(
  items: TaxItem[],
  options: {
    isInterState?: boolean;
    shippingCharge?: number;
    shippingGstRate?: number;
    overallDiscountAmount?: number;
  } = {}
): TaxCalculationResult {
  const {
    isInterState = false,
    shippingCharge = 0,
    shippingGstRate = 18,
    overallDiscountAmount = 0,
  } = options;

  let totalTaxable = 0;
  let totalCgst = 0;
  let totalSgst = 0;
  let totalIgst = 0;

  for (const item of items) {
    const rawTotal = item.quantity * item.unitPrice;
    const discount = item.discountPercent ? (rawTotal * item.discountPercent) / 100 : 0;
    const itemTaxable = Math.max(0, rawTotal - discount);
    totalTaxable += itemTaxable;

    const rate = Number(item.gstRate) || 18;
    const gstVal = (itemTaxable * rate) / 100;

    if (isInterState) {
      totalIgst += gstVal;
    } else {
      totalCgst += gstVal / 2;
      totalSgst += gstVal / 2;
    }
  }

  // Account for overall discount if provided
  if (overallDiscountAmount > 0 && totalTaxable > 0) {
    const discountRatio = Math.max(0, (totalTaxable - overallDiscountAmount) / totalTaxable);
    totalTaxable = Math.max(0, totalTaxable - overallDiscountAmount);
    totalCgst *= discountRatio;
    totalSgst *= discountRatio;
    totalIgst *= discountRatio;
  }

  // Add shipping GST if shipping charge exists
  if (shippingCharge > 0) {
    totalTaxable += shippingCharge;
    const shippingGst = (shippingCharge * shippingGstRate) / 100;
    if (isInterState) {
      totalIgst += shippingGst;
    } else {
      totalCgst += shippingGst / 2;
      totalSgst += shippingGst / 2;
    }
  }

  const totalGst = totalCgst + totalSgst + totalIgst;
  const gross = totalTaxable + totalGst;
  const rounded = Math.round(gross);
  const roundOff = Number((rounded - gross).toFixed(2));

  return {
    taxableAmount: Number(totalTaxable.toFixed(2)),
    cgstAmount: Number(totalCgst.toFixed(2)),
    sgstAmount: Number(totalSgst.toFixed(2)),
    igstAmount: Number(totalIgst.toFixed(2)),
    totalGst: Number(totalGst.toFixed(2)),
    grossAmount: Number(gross.toFixed(2)),
    roundOff,
    netPayable: rounded,
    amountInWords: convertNumberToWordsINR(rounded),
  };
}

/**
 * Converts a numeric amount to Indian Rupee Words
 * e.g. 125400 -> "Rupees One Lakh Twenty Five Thousand Four Hundred Only"
 */
export function convertNumberToWordsINR(amount: number): string {
  if (!amount || amount === 0) return 'Rupees Zero Only';

  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen'
  ];
  const tens = [
    '', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'
  ];

  function convertTwoDigits(n: number): string {
    if (n < 20) return ones[n];
    const digitTen = Math.floor(n / 10);
    const digitOne = n % 10;
    return `${tens[digitTen]} ${ones[digitOne]}`.trim();
  }

  function convertThreeDigits(n: number): string {
    const hundred = Math.floor(n / 100);
    const rest = n % 100;
    let res = '';
    if (hundred > 0) {
      res += `${ones[hundred]} Hundred `;
    }
    if (rest > 0) {
      res += convertTwoDigits(rest);
    }
    return res.trim();
  }

  let num = Math.floor(Math.abs(amount));
  let result = '';

  const crore = Math.floor(num / 10000000);
  num %= 10000000;
  const lakh = Math.floor(num / 100000);
  num %= 100000;
  const thousand = Math.floor(num / 1000);
  num %= 1000;
  const hundredAndBelow = num;

  if (crore > 0) {
    result += `${convertTwoDigits(crore)} Crore `;
  }
  if (lakh > 0) {
    result += `${convertTwoDigits(lakh)} Lakh `;
  }
  if (thousand > 0) {
    result += `${convertTwoDigits(thousand)} Thousand `;
  }
  if (hundredAndBelow > 0) {
    result += convertThreeDigits(hundredAndBelow);
  }

  return `Rupees ${result.trim()} Only`;
}
