import { describe, expect, it } from 'vitest';
import {
  createColumn,
  createEmptyDocument,
  createSection,
  createBlock,
  normalizeSortOrders,
  slugify,
  validateDocument,
} from '@pagewright/blocks';

describe('slugify', () => {
  it('produces clean slugs', () => {
    expect(slugify('My First Site!')).toBe('my-first-site');
    expect(slugify('  Hello   World  ')).toBe('hello-world');
    expect(slugify('///')).toBe('');
  });
});

describe('createColumn', () => {
  it('starts a fresh section with a full-width column', () => {
    const { column } = createColumn([], 12);
    expect(column.span).toBe(12);
    expect(column.gridRow).toBe(1);
    expect(column.gridCol).toBe(1);
  });

  it('wraps to the next row when the current row is full', () => {
    const first = createColumn([], 6).column;
    const second = createColumn([first], 6).column;
    const third = createColumn([first, second], 6).column;

    expect(first.gridRow).toBe(1);
    expect(second.gridRow).toBe(1);
    expect(second.gridCol).toBe(7);
    expect(third.gridRow).toBe(2);
    expect(third.gridCol).toBe(1);
  });

  it('clamps spans to the 12-column grid', () => {
    expect(createColumn([], 99).column.span).toBe(12);
    expect(createColumn([], 0).column.span).toBe(1);
  });
});

describe('document validation', () => {
  it('accepts a well-formed document', () => {
    const section = createSection();
    section.columns[0].blocks.push(createBlock('headingBlock', { text: 'Hi' }));
    const doc = createEmptyDocument('site-1');
    doc.title = 'Home';
    doc.slug = 'home';
    doc.sections = [section];

    expect(validateDocument(doc)).toEqual({ ok: true, errors: [] });
  });

  it('rejects missing titles and bad block props', () => {
    expect(validateDocument({ title: 'x', slug: 'y' }).ok).toBe(false);
    expect(validateDocument(null).ok).toBe(false);

    const doc = createEmptyDocument('site-1');
    doc.title = 'Home';
    doc.slug = 'home';
    doc.sections = [createSection()];
    doc.sections[0].columns[0].span = 20;
    const result = validateDocument(doc);
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toContain('span must be 1-12');
  });
});

describe('normalizeSortOrders', () => {
  it('reindexes sections, columns, and blocks', () => {
    const sectionA = createSection();
    const sectionB = createSection();
    const blocks = [createBlock('textBlock', {}), createBlock('spacerBlock', {})];
    sectionB.columns[0].blocks = blocks;

    const [a, b] = normalizeSortOrders([sectionB, sectionA]);
    // sectionB (now first) carries the two blocks.
    expect(a.sortOrder).toBe(0);
    expect(b.sortOrder).toBe(1);
    expect(a.columns[0].blocks.map((block) => block.sortOrder)).toEqual([0, 1]);
  });
});