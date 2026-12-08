const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

const DIGIT_MAP = {
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
  '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
};

/**
 * Convert ASCII digits in a number or string to Persian numerals.
 * @param {number|string} value
 * @returns {string}
 */
export function toPersianDigits(value) {
  return String(value).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]);
}

/**
 * Normalize Persian, Arabic-Indic, and English digits and radical symbols.
 * @param {string} raw
 * @returns {string}
 */
export function normalizeMathInput(raw) {
  if (raw == null) return '';
  return String(raw)
    .trim()
    .replace(/[۰-۹٠-٩]/g, (ch) => DIGIT_MAP[ch] ?? ch)
    .replace(/[٫،/]/g, '.')
    .replace(/sqrt\s*\(?\s*/gi, '√')
    .replace(/\)/g, '')
    .replace(/\s+/g, '');
}

/**
 * Keep backward-compatible helper name.
 */
export function normalizeDigits(raw) {
  return normalizeMathInput(raw);
}

/**
 * Parse a mathematical input string supporting integers, decimals, √n, and k√n.
 * @param {string} raw
 * @returns {{ valid: boolean, numericValue: number | null, normalized: string, reason?: string, message?: string }}
 */
export function parseMathExpression(raw) {
  const normalized = normalizeMathInput(raw);
  if (!normalized) {
    return {
      valid: false,
      numericValue: null,
      normalized,
      reason: 'EMPTY',
      message: 'لطفاً طول پرش را وارد کنید.',
    };
  }

  // Case 1: Plain positive number (e.g. "5" or "3.61")
  if (/^\d+(\.\d+)?$/.test(normalized)) {
    const val = Number(normalized);
    if (!Number.isFinite(val) || val <= 0) {
      return {
        valid: false,
        numericValue: null,
        normalized,
        reason: 'NON_POSITIVE',
        message: 'طول پرش باید بزرگ‌تر از صفر باشد.',
      };
    }
    return { valid: true, numericValue: val, normalized };
  }

  // Case 2: Radical expression "√n" or "k√n" (e.g. "√13", "2√5")
  const radMatch = normalized.match(/^(\d+(?:\.\d+)?)?√(\d+(?:\.\d+)?)$/);
  if (radMatch) {
    const coeff = radMatch[1] ? Number(radMatch[1]) : 1;
    const radicand = Number(radMatch[2]);
    if (!Number.isFinite(coeff) || !Number.isFinite(radicand) || coeff <= 0 || radicand <= 0) {
      return {
        valid: false,
        numericValue: null,
        normalized,
        reason: 'NON_POSITIVE',
        message: 'عدد زیر رادیکال باید بزرگ‌تر از صفر باشد.',
      };
    }
    const val = coeff * Math.sqrt(radicand);
    return { valid: true, numericValue: val, normalized };
  }

  if (normalized.includes('√')) {
    return {
      valid: false,
      numericValue: null,
      normalized,
      reason: 'INCOMPLETE_RADICAL',
      message: 'عدد زیر رادیکال را هم وارد کنید (مثلاً √۱۳).',
    };
  }

  return {
    valid: false,
    numericValue: null,
    normalized,
    reason: 'INVALID_FORMAT',
    message: 'فرمت معتبر نیست. عدد یا رادیکال (مثل ۵ یا √۱۳) وارد کنید.',
  };
}

/**
 * Format exact hypotenuse for display (integer if perfect square, else √(a²+b²)).
 * @param {number} a
 * @param {number} b
 * @returns {{ c: number, sumSq: number, isExactInteger: boolean, displayText: string }}
 */
export function calculateExactHypotenuse(a, b) {
  const sumSq = a * a + b * b;
  const intRoot = Math.round(Math.sqrt(sumSq));
  const isExactInteger = intRoot * intRoot === sumSq;
  const c = isExactInteger ? intRoot : Math.sqrt(sumSq);
  const displayText = isExactInteger ? toPersianDigits(intRoot) : `√${toPersianDigits(sumSq)}`;
  return { c, sumSq, isExactInteger, displayText };
}

export function calculateHypotenuse(a, b) {
  return calculateExactHypotenuse(a, b).c;
}

export function isValidPythagoreanTriple(a, b, c) {
  return (
    Number.isInteger(a) &&
    Number.isInteger(b) &&
    Number.isInteger(c) &&
    a > 0 &&
    b > 0 &&
    c > 0 &&
    a * a + b * b === c * c
  );
}

/**
 * Build a pedagogical Persian hint without giving away the final answer on retry.
 * @param {number} a
 * @param {number} b
 * @param {number} c
 * @param {number} guess
 * @returns {string}
 */
export function buildMathHint(a, b, c, guess) {
  const aSq = a * a;
  const bSq = b * b;
  const sumSq = aSq + bSq;

  const directionNote =
    guess < c
      ? 'عدد واردشده کوچک‌تر از وتر است (پرش کوتاه بود!).'
      : 'عدد واردشده بزرگ‌تر از وتر است (پرش بیش از حد بلند بود!).';

  const intRoot = Math.round(Math.sqrt(sumSq));
  const isExact = intRoot * intRoot === sumSq;

  const tip = isExact
    ? `حالا جذر ${toPersianDigits(sumSq)} را حساب کن!`
    : `اگر جذر کامل ندارد، با دکمه √ بنویس: √ و سپس ${toPersianDigits(sumSq)}!`;

  return `${directionNote} راهنمایی: ${toPersianDigits(a)}² + ${toPersianDigits(b)}² = ${toPersianDigits(aSq)} + ${toPersianDigits(bSq)} = ${toPersianDigits(sumSq)} ؛ ${tip}`;
}
