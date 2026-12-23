import strings from '../data/text.it.json';

export type TextKey = keyof typeof strings;

export function text(key: TextKey, values: Record<string, string | number> = {}): string {
  return strings[key].replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ''));
}
