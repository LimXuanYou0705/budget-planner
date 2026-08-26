import { evalExpr, applyKey, parseMoney, monthKey, monthStartTs, monthEndTs } from '../format';

describe('evalExpr (calculator → integer sen)', () => {
  test('plain numbers and decimals', () => {
    expect(evalExpr('12')).toBe(1200);
    expect(evalExpr('12.5')).toBe(1250);
    expect(evalExpr('0.05')).toBe(5);
  });
  test('operator precedence: × ÷ before + −', () => {
    expect(evalExpr('2+3×4')).toBe(1400);
    expect(evalExpr('10−4÷2')).toBe(800);
  });
  test('a trailing operator is ignored while typing', () => {
    expect(evalExpr('5+')).toBe(500);
  });
  test('zero, negative and invalid results are rejected', () => {
    expect(evalExpr('0')).toBeNull();
    expect(evalExpr('3−5')).toBeNull();
    expect(evalExpr('1÷0')).toBeNull();
    expect(evalExpr('abc')).toBeNull();
    expect(evalExpr('')).toBeNull();
  });
});

describe('applyKey (keypad editing)', () => {
  test('typing digits replaces the leading zero', () => {
    expect(applyKey('0', '7')).toBe('7');
    expect(applyKey('7', '5')).toBe('75');
  });
  test('at most two decimal places per number', () => {
    expect(applyKey('1.25', '9')).toBe('1.25');
    expect(applyKey('1.2', '9')).toBe('1.29');
  });
  test('one decimal point per number, and a leading dot becomes 0.', () => {
    expect(applyKey('1.5', '.')).toBe('1.5');
    expect(applyKey('0', '.')).toBe('0.');
    expect(applyKey('2+', '.')).toBe('2+0.');
  });
  test('operators: no leading operator, trailing operator is swapped', () => {
    expect(applyKey('0', '+')).toBe('0');
    expect(applyKey('5+', '×')).toBe('5×');
  });
  test('delete, clear and equals', () => {
    expect(applyKey('75', 'del')).toBe('7');
    expect(applyKey('7', 'del')).toBe('0');
    expect(applyKey('99', 'C')).toBe('0');
    expect(applyKey('2×3', '=')).toBe('6');
  });
});

describe('money parsing', () => {
  test('parseMoney handles thousands separators and rejects nonsense', () => {
    expect(parseMoney('1,234.50')).toBe(123450);
    expect(parseMoney('-5')).toBeNull();
    expect(parseMoney('')).toBeNull();
  });
});

describe('month helpers', () => {
  test('monthKey is year*12 + month index', () => {
    expect(monthKey(new Date(2026, 7, 26).getTime())).toBe(2026 * 12 + 7);
  });
  test('monthStartTs / monthEndTs bracket the whole month', () => {
    const aug = 2026 * 12 + 7;
    expect(new Date(monthStartTs(aug)).toDateString()).toBe(new Date(2026, 7, 1).toDateString());
    expect(new Date(monthEndTs(aug)).getDate()).toBe(31);
    expect(monthKey(monthEndTs(aug))).toBe(aug);
    expect(monthKey(monthEndTs(aug) + 1)).toBe(aug + 1);
  });
});
