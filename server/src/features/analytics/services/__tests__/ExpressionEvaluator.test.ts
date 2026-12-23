import { evaluateExpression } from '../../domain/core/engine/ExpressionEvaluator';

describe('evaluateExpression', () => {
  it('respeita precedência e parênteses', () => {
    expect(evaluateExpression('a + b * 2', { a: 1, b: 3 })).toBe(7);
    expect(evaluateExpression('(a + b) * 2', { a: 1, b: 3 })).toBe(8);
  });

  it('divisão por zero dá 0, sem contaminar o resto da conta', () => {
    expect(evaluateExpression('a / b', { a: 10, b: 0 })).toBe(0);
    expect(evaluateExpression('5 + a / b', { a: 10, b: 0 })).toBe(5);
  });

  it('campo ausente ou não finito vale 0', () => {
    expect(evaluateExpression('a + faltando', { a: 4 })).toBe(4);
    expect(evaluateExpression('a + b', { a: 4, b: NaN })).toBe(4);
    expect(evaluateExpression('a + b', { a: 4, b: Infinity })).toBe(4);
  });

  it.each([
    ['a $ 1', /Invalid/],
    ['(a + 1', /Mismatched parentheses/],
    ['a + 1)', /Mismatched parentheses/],
    ['a +', /missing operands/],
    ['a 1', /not singular/],
  ])('expressão inválida %j lança', (expression, message) => {
    expect(() => evaluateExpression(expression, { a: 1 })).toThrow(message);
  });
});
