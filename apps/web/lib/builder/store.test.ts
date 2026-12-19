import { describe, expect, it, beforeEach } from 'vitest';
import { useBuilderStore } from './store';
import type { PageDocument } from '@pagewright/blocks';

function makeDocument(): PageDocument {
  return {
    id: 'page-1',
    siteId: 'site-1',
    title: 'Home',
    slug: 'home',
    status: 'DRAFT',
    isHome: true,
    seo: {},
    pageSettings: {},
    sections: [
      {
        id: 'section-1',
        sectionType: 'hero',
        sortOrder: 0,
        settings: {},
        columns: [
          {
            id: 'column-1',
            gridRow: 1,
            gridCol: 1,
            span: 12,
            sortOrder: 0,
            settings: {},
            blocks: [],
          },
        ],
      },
    ],
  };
}

describe('builder store', () => {
  beforeEach(() => {
    useBuilderStore.getState().reset();
    useBuilderStore.getState().load(makeDocument());
  });

  it('loads a document into editable state', () => {
    const state = useBuilderStore.getState();
    expect(state.title).toBe('Home');
    expect(state.sections).toHaveLength(1);
    expect(state.dirty).toBe(false);
  });

  it('adds a block from the registry with defaults', () => {
    useBuilderStore.getState().addBlock('column-1', 'headingBlock');

    const state = useBuilderStore.getState();
    const blocks = state.sections[0].columns[0].blocks;
    expect(blocks).toHaveLength(1);
    expect(blocks[0].blockType).toBe('headingBlock');
    expect(blocks[0].props.text).toBe('Heading');
    expect(state.selectedBlockId).toBe(blocks[0].id);
    expect(state.dirty).toBe(true);
  });

  it('undoes and redoes a block addition', () => {
    const store = useBuilderStore.getState();
    store.addBlock('column-1', 'textBlock');
    expect(useBuilderStore.getState().sections[0].columns[0].blocks).toHaveLength(1);

    useBuilderStore.getState().undo();
    expect(useBuilderStore.getState().sections[0].columns[0].blocks).toHaveLength(0);

    useBuilderStore.getState().redo();
    expect(useBuilderStore.getState().sections[0].columns[0].blocks).toHaveLength(1);
  });

  it('moves a block between columns and re-indexes', () => {
    const store = useBuilderStore.getState();
    store.addColumn('section-1', 6);
    store.addBlock('column-1', 'headingBlock');

    const blockId = useBuilderStore.getState().selectedBlockId!;
    const columns = useBuilderStore.getState().sections[0].columns;
    const secondColumnId = columns[1].id;

    useBuilderStore.getState().moveBlock(blockId, secondColumnId);

    const state = useBuilderStore.getState();
    const [first, second] = state.sections[0].columns;
    expect(first.blocks).toHaveLength(0);
    expect(second.blocks).toHaveLength(1);
    expect(second.blocks[0].id).toBe(blockId);
  });

  it('serializes back into a page document', () => {
    useBuilderStore.getState().addBlock('column-1', 'spacerBlock');
    const document = useBuilderStore.getState().getDocument();

    expect(document.id).toBe('page-1');
    expect(document.sections[0].columns[0].blocks).toHaveLength(1);
    expect(document.sections[0].sortOrder).toBe(0);
  });

  it('tracks responsive overrides written via the store contract', () => {
    // The property panel writes base props for desktop and responsive[tablet|phone]
    // overrides for the other viewports; verify the store keeps them separate.
    const store = useBuilderStore.getState();
    store.addBlock('column-1', 'headingBlock');
    const blockId = useBuilderStore.getState().selectedBlockId!;

    useBuilderStore.getState().updateBlock(blockId, {
      responsive: { tablet: { props: { text: 'Tablet heading' } } },
    });

    const block = useBuilderStore.getState().sections[0].columns[0].blocks[0];
    expect(block.props.text).toBe('Heading');
    expect(block.responsive?.tablet?.props?.text).toBe('Tablet heading');
  });
});