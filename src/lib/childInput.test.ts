import { describe, expect, it, vi } from 'vitest';
import { childInput } from './api';

vi.mock('./backend', () => ({ backend: {} }));

const form = (age: string) => {
  const f = new FormData();
  f.set('name', ' Amma ');
  f.set('age', age);
  f.set('primaryLanguage', 'kn');
  f.set('secondLanguage', '');
  return f;
};

describe('childInput age', () => {
  it.each([['1', 1], ['6', 6], ['82', 82], ['149', 149]])('keeps %s', (raw, age) => {
    expect(childInput(form(raw)).age).toBe(age);
  });
  it.each(['', '0', '-3', '150', '200', '7.5', 'abc'])('stores no age for "%s"', (raw) => {
    expect(childInput(form(raw)).age).toBeNull();
  });
  it('trims the name', () => {
    expect(childInput(form('80')).name).toBe('Amma');
  });
});