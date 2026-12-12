import type { FaqItem } from '../types';

export function filterFaqItems(items: readonly FaqItem[], rawQuery: string): FaqItem[] {
  const tokens = rawQuery
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  if (tokens.length === 0) {
    return [...items];
  }

  return items.filter((item) => {
    const haystack = `${item.question}\n${item.answer}`.toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
}
