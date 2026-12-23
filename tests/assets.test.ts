import { readdirSync, readFileSync, statSync } from 'node:fs';
import { expect, test } from 'vitest';

const maps = readdirSync('public/maps');
const credits = readFileSync('CREDITS.md', 'utf8');

test('every map file is credited', () => {
  expect(maps.filter((file) => !credits.includes(file))).toEqual([]);
});

test('every bundled font is credited', () => {
  const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8')) as { dependencies: object };
  const fonts = Object.keys(dependencies).filter((d) => d.startsWith('@fontsource/'));
  const plain = credits.toLowerCase().replaceAll(' ', '-');
  expect(fonts.filter((f) => !plain.includes(f.split('/')[1]!))).toEqual([]);
});

test('map files stay under 50 MB each and 150 MB in total', () => {
  const sizes = maps.map((file) => statSync(`public/maps/${file}`).size / 1e6);
  expect(Math.max(...sizes)).toBeLessThan(50);
  expect(sizes.reduce((a, b) => a + b, 0)).toBeLessThan(150);
});
