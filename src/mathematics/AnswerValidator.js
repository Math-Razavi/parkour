import { buildMathHint, parseMathExpression, toPersianDigits } from './PythagoreanEngine.js';

export class AnswerValidator {
  /**
   * Parse raw input text without judging correctness yet (used to activate the Jump button).
   * Supports integers, decimals, and radical forms (e.g. √13 or 2√2).
   * @param {string} rawInput
   */
  parseInput(rawInput) {
    return parseMathExpression(rawInput);
  }

  /**
   * Validate a raw or numeric answer against the active Pythagorean question.
   * @param {string|number} rawInput
   * @param {{ a: number, b: number, c: number, sumSq: number, isExactInteger: boolean, displayAnswer: string }} question
   */
  validate(rawInput, question) {
    const parsed =
      typeof rawInput === 'number'
        ? { valid: Number.isFinite(rawInput) && rawInput > 0, numericValue: rawInput, normalized: String(rawInput) }
        : this.parseInput(rawInput);

    if (!parsed.valid) {
      return {
        valid: false,
        isCorrect: false,
        numericValue: null,
        comparison: 'INVALID',
        feedbackTitle: 'ورودی نامعتبر',
        feedbackDetail: parsed.message || 'لطفاً یک عدد یا رادیکال معتبر وارد کنید.',
        hint: '',
      };
    }

    const guess = parsed.numericValue;
    // Exact integer/radical match OR accurate 2-decimal approximation (within 0.025)
    const tolerance = question.isExactInteger ? 1e-4 : 0.025;
    const isCorrect = Math.abs(guess - question.c) <= tolerance;

    if (isCorrect) {
      return {
        valid: true,
        isCorrect: true,
        numericValue: guess,
        comparison: 'EQUAL',
        feedbackTitle: 'آفرین! پاسخ درست است.',
        feedbackDetail: `${toPersianDigits(question.a)}² + ${toPersianDigits(question.b)}² = ${toPersianDigits(question.sumSq)} ← وتر دقیق: ${question.displayAnswer} متر!`,
        hint: '',
      };
    }

    const comparison = guess < question.c ? 'TOO_SHORT' : 'TOO_LONG';
    const guessLabel = parsed.normalized.includes('√')
      ? parsed.normalized.replace(/\d/g, (d) => toPersianDigits(d))
      : toPersianDigits(Number(guess.toFixed(2)));

    return {
      valid: true,
      isCorrect: false,
      numericValue: guess,
      comparison,
      feedbackTitle: 'پاسخ درست نیست! دوباره محاسبه کن.',
      feedbackDetail:
        comparison === 'TOO_SHORT'
          ? `پرش ${guessLabel} متری به لبه بعدی نمی‌رسد!`
          : `پرش ${guessLabel} متری از سکو رد می‌شود!`,
      hint: buildMathHint(question.a, question.b, question.c, guess),
    };
  }
}
