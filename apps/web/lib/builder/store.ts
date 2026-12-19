// Builder store: the single source of truth for the editing session.
// Sections/columns/blocks stay in one tree; every mutation goes through
// commit() so undo/redo works uniformly.

import { create } from 'zustand';
import {
  createBlock,
  createColumn,
  createEmptyDocument,
  createSection,
  normalizeSortOrders,
  type BlockRecord,
  type ColumnRecord,
  type DeviceViewport,
  type PageDocument,
  type PageSeo,
  type SectionRecord,
} from '@pagewright/blocks';
import { getBlockDefinition } from './registry';

const HISTORY_LIMIT = 50;

interface Snapshot {
  title: string;
  slug: string;
  isHome: boolean;
  seo: PageSeo;
  pageSettings: Record<string, unknown>;
  sections: SectionRecord[];
}

export interface BuilderState extends Snapshot {
  siteId: string;
  pageId: string;
  status: PageDocument['status'];

  // Selection
  selectedSectionId: string | null;
  selectedColumnId: string | null;
  selectedBlockId: string | null;

  // UI
  viewport: DeviceViewport;
  previewMode: boolean;
  dirty: boolean;
  saving: boolean;
  saveError: string | null;
  lastSavedAt: string | null;

  // History
  past: Snapshot[];
  future: Snapshot[];

  // Lifecycle
  load: (document: PageDocument) => void;
  reset: () => void;

  // Meta
  setTitle: (title: string) => void;
  setSlug: (slug: string) => void;
  setSeo: (seo: Partial<PageSeo>) => void;
  updatePageSettings: (patch: Record<string, unknown>) => void;

  // Sections
  addSection: (sectionType?: string, afterSectionId?: string) => void;
  updateSectionSettings: (sectionId: string, patch: Record<string, unknown>) => void;
  duplicateSection: (sectionId: string) => void;
  deleteSection: (sectionId: string) => void;

  // Columns
  addColumn: (sectionId: string, span?: number) => void;
  resizeColumn: (columnId: string, span: number) => void;
  deleteColumn: (columnId: string) => void;

  // Blocks
  addBlock: (columnId: string, blockType: string) => void;
  updateBlock: (
    blockId: string,
    patch: {
      props?: Record<string, unknown>;
      styles?: Record<string, unknown>;
      responsive?: BlockRecord['responsive'];
    }
  ) => void;
  duplicateBlock: (blockId: string) => void;
  deleteBlock: (blockId: string) => void;
  moveBlock: (blockId: string, targetColumnId: string, toIndex?: number) => void;

  // Selection
  selectSection: (id: string | null) => void;
  selectColumn: (columnId: string | null) => void;
  selectBlock: (id: string | null) => void;
  clearSelection: () => void;

  // History
  undo: () => void;
  redo: () => void;

  // UI
  setViewport: (viewport: DeviceViewport) => void;
  togglePreview: () => void;
  markSaving: () => void;
  markSaved: (isoTimestamp: string) => void;
  markSaveError: (message: string) => void;

  // Serialization
  getDocument: () => PageDocument;
}

function snapshot(state: BuilderState): Snapshot {
  return {
    title: state.title,
    slug: state.slug,
    isHome: state.isHome,
    seo: state.seo,
    pageSettings: state.pageSettings,
    sections: state.sections,
  };
}

/** Applies a mutation, pushing the pre-mutation state onto the undo stack. */
function commit(state: BuilderState, next: Partial<BuilderState>): Partial<BuilderState> {
  const past = [...state.past, snapshot(state)].slice(-HISTORY_LIMIT);
  return { ...next, past, future: [], dirty: true };
}

// ── Tree helpers ──

function mapSections(
  sections: SectionRecord[],
  fn: (section: SectionRecord) => SectionRecord
): SectionRecord[] {
  return sections.map(fn);
}

function mapColumns(
  section: SectionRecord,
  fn: (column: ColumnRecord) => ColumnRecord
): SectionRecord {
  return { ...section, columns: section.columns.map(fn) };
}

function findBlockLocation(
  sections: SectionRecord[],
  blockId: string
): { sectionId: string; columnId: string } | null {
  for (const section of sections) {
    for (const column of section.columns) {
      if (column.blocks.some((b) => b.id === blockId)) {
        return { sectionId: section.id, columnId: column.id };
      }
    }
  }
  return null;
}

function withSortMaintained(sections: SectionRecord[]): SectionRecord[] {
  return normalizeSortOrders(sections);
}

// ── Store ──

export const useBuilderStore = create<BuilderState>((set, get) => ({
  siteId: '',
  pageId: '',
  title: '',
  slug: '',
  isHome: false,
  seo: {},
  pageSettings: {},
  status: 'DRAFT',
  sections: [],

  selectedSectionId: null,
  selectedColumnId: null,
  selectedBlockId: null,

  viewport: 'desktop',
  previewMode: false,
  dirty: false,
  saving: false,
  saveError: null,
  lastSavedAt: null,

  past: [],
  future: [],

  load: (document) =>
    set({
      siteId: document.siteId,
      pageId: document.id,
      title: document.title,
      slug: document.slug,
      isHome: document.isHome,
      seo: document.seo,
      pageSettings: document.pageSettings,
      status: document.status,
      sections: withSortMaintained(document.sections),
      selectedSectionId: null,
      selectedColumnId: null,
      selectedBlockId: null,
      dirty: false,
      saveError: null,
      past: [],
      future: [],
    }),

  reset: () =>
    set({
      siteId: '',
      pageId: '',
      title: '',
      slug: '',
      isHome: false,
      seo: {},
      pageSettings: {},
      status: 'DRAFT',
      sections: [],
      selectedSectionId: null,
      selectedColumnId: null,
      selectedBlockId: null,
      dirty: false,
      saving: false,
      saveError: null,
      lastSavedAt: null,
      past: [],
      future: [],
    }),

  setTitle: (title) => set((state) => commit(state, { ...state, title })),
  setSlug: (slug) => set((state) => commit(state, { ...state, slug })),
  setSeo: (seo) =>
    set((state) => commit(state, { ...state, seo: { ...state.seo, ...seo } })),
  updatePageSettings: (patch) =>
    set((state) =>
      commit(state, { ...state, pageSettings: { ...state.pageSettings, ...patch } })
    ),

  addSection: (sectionType = 'empty', afterSectionId) =>
    set((state) => {
      const section = createSection(sectionType);
      const sections = [...state.sections];
      if (afterSectionId) {
        const index = sections.findIndex((s) => s.id === afterSectionId);
        if (index >= 0) sections.splice(index + 1, 0, section);
        else sections.push(section);
      } else {
        sections.push(section);
      }
      return commit(state, { ...state, sections: withSortMaintained(sections) });
    }),

  updateSectionSettings: (sectionId, patch) =>
    set((state) => ({
      ...commit(state, {
        ...state,
        sections: mapSections(state.sections, (section) =>
          section.id === sectionId
            ? { ...section, settings: { ...section.settings, ...patch } }
            : section
        ),
      }),
      selectedSectionId: sectionId,
    })),

  duplicateSection: (sectionId) =>
    set((state) => {
      const index = state.sections.findIndex((s) => s.id === sectionId);
      if (index < 0) return state;
      const original = state.sections[index];
      const copy: SectionRecord = {
        ...original,
        id: createSection(original.sectionType).id,
        columns: original.columns.map((column) => ({
          ...column,
          id: createColumn([]).column.id,
          blocks: column.blocks.map((block) => ({
            ...block,
            id: createBlock(block.blockType, block.props).id,
          })),
        })),
      };
      const sections = [...state.sections];
      sections.splice(index + 1, 0, copy);
      return commit(state, { ...state, sections: withSortMaintained(sections) });
    }),

  deleteSection: (sectionId) =>
    set((state) => {
      const { selectedSectionId, selectedColumnId, selectedBlockId } = state;
      return commit(state, {
        ...state,
        sections: withSortMaintained(
          state.sections.filter((section) => section.id !== sectionId)
        ),
        selectedSectionId:
          selectedSectionId === sectionId ? null : selectedSectionId,
        selectedColumnId:
          selectedSectionId === sectionId ? null : selectedColumnId,
        selectedBlockId: selectedSectionId === sectionId ? null : selectedBlockId,
      });
    }),

  addColumn: (sectionId, span = 12) =>
    set((state) => ({
      ...commit(state, {
        ...state,
        sections: mapSections(state.sections, (section) => {
          if (section.id !== sectionId) return section;
          const { column } = createColumn(section.columns, span);
          return { ...section, columns: [...section.columns, column] };
        }),
      }),
      selectedSectionId: sectionId,
    })),

  resizeColumn: (columnId, span) =>
    set((state) => ({
      ...commit(state, {
        ...state,
        sections: mapSections(state.sections, (section) =>
          mapColumns(section, (column) =>
            column.id === columnId
              ? { ...column, span: Math.max(1, Math.min(12, Math.round(span))) }
              : column
          )
        ),
      }),
      selectedColumnId: columnId,
    })),

  deleteColumn: (columnId) =>
    set((state) => {
      const location = state.sections.some((s) =>
        s.columns.some((c) => c.id === columnId)
      );
      if (!location) return state;
      return commit(state, {
        ...state,
        sections: mapSections(state.sections, (section) => ({
          ...section,
          columns: section.columns.filter((column) => column.id !== columnId),
        })),
        selectedColumnId: state.selectedColumnId === columnId ? null : state.selectedColumnId,
        selectedBlockId:
          state.selectedColumnId === columnId ? null : state.selectedBlockId,
      });
    }),

  addBlock: (columnId, blockType) =>
    set((state) => {
      const definition = getBlockDefinition(blockType);
      if (!definition) {
        throw new Error(`Unknown block type: ${blockType}`);
      }
      const block = createBlock(
        blockType,
        definition.defaultProps(),
        definition.defaultStyles?.()
      );
      return commit(state, {
        ...state,
        sections: mapSections(state.sections, (section) =>
          mapColumns(section, (column) =>
            column.id === columnId
              ? { ...column, blocks: [...column.blocks, block] }
              : column
          )
        ),
        selectedBlockId: block.id,
        selectedColumnId: columnId,
      });
    }),

  updateBlock: (blockId, patch) =>
    set((state) => {
      const location = findBlockLocation(state.sections, blockId);
      if (!location) return state;
      return commit(state, {
        ...state,
        sections: mapSections(state.sections, (section) =>
          mapColumns(section, (column) => ({
            ...column,
            blocks: column.blocks.map((block) =>
              block.id === blockId
                ? {
                    ...block,
                    props: patch.props ? { ...block.props, ...patch.props } : block.props,
                    styles: patch.styles
                      ? { ...block.styles, ...patch.styles }
                      : block.styles,
                    responsive:
                      patch.responsive !== undefined
                        ? patch.responsive
                        : block.responsive,
                  }
                : block
            )
          }))
        ),
      });
    }),

  duplicateBlock: (blockId) =>
    set((state) => {
      const location = findBlockLocation(state.sections, blockId);
      if (!location) return state;

      // Find the source block first so the copy's id is known before mapping.
      const sourceColumn = state.sections
        .find((section) => section.id === location.sectionId)
        ?.columns.find((column) => column.id === location.columnId);
      const sourceBlock = sourceColumn?.blocks.find((block) => block.id === blockId);
      if (!sourceBlock) return state;

      const copy: BlockRecord = {
        ...sourceBlock,
        id: createBlock(sourceBlock.blockType, sourceBlock.props).id,
      };

      const sections = mapSections(state.sections, (section) =>
        mapColumns(section, (column) => {
          if (column.id !== location.columnId) return column;
          const index = column.blocks.findIndex((b) => b.id === blockId);
          if (index < 0) return column;
          const blocks = [...column.blocks];
          blocks.splice(index + 1, 0, copy);
          return { ...column, blocks };
        })
      );

      return commit(state, {
        ...state,
        sections,
        selectedBlockId: copy.id,
      });
    }),

  deleteBlock: (blockId) =>
    set((state) => {
      const location = findBlockLocation(state.sections, blockId);
      if (!location) return state;
      return commit(state, {
        ...state,
        sections: mapSections(state.sections, (section) =>
          mapColumns(section, (column) => ({
            ...column,
            blocks: column.blocks.filter((block) => block.id !== blockId),
          }))
        ),
        selectedBlockId: state.selectedBlockId === blockId ? null : state.selectedBlockId,
      });
    }),

  moveBlock: (blockId, targetColumnId, toIndex) =>
    set((state) => {
      const location = findBlockLocation(state.sections, blockId);
      if (!location) return state;

      let moved: BlockRecord | undefined;
      const detached = mapSections(state.sections, (section) =>
        mapColumns(section, (column) => {
          if (column.id !== location.columnId) return column;
          moved = column.blocks.find((b) => b.id === blockId);
          return {
            ...column,
            blocks: column.blocks.filter((block) => block.id !== blockId),
          };
        })
      );
      if (!moved) return state;

      const finalBlock: BlockRecord = moved;
      const sections = mapSections(detached, (section) =>
        mapColumns(section, (column) => {
          if (column.id !== targetColumnId) return column;
          const blocks = [...column.blocks];
          const index =
            toIndex === undefined ? blocks.length : Math.max(0, Math.min(toIndex, blocks.length));
          blocks.splice(index, 0, finalBlock);
          return { ...column, blocks };
        })
      );

      return commit(state, {
        ...state,
        sections: withSortMaintained(sections),
        selectedBlockId: blockId,
        selectedColumnId: targetColumnId,
      });
    }),

  selectSection: (id) =>
    set({
      selectedSectionId: id,
      selectedColumnId: null,
      selectedBlockId: null,
    }),

  selectColumn: (columnId) =>
    set({
      selectedColumnId: columnId,
      selectedBlockId: null,
    }),

  selectBlock: (id) => set({ selectedBlockId: id }),

  clearSelection: () =>
    set({ selectedSectionId: null, selectedColumnId: null, selectedBlockId: null }),

  undo: () =>
    set((state) => {
      const previous = state.past[state.past.length - 1];
      if (!previous) return state;
      const past = state.past.slice(0, -1);
      const future = [snapshot(state), ...state.future].slice(0, HISTORY_LIMIT);
      return { ...previous, past, future, dirty: true };
    }),

  redo: () =>
    set((state) => {
      const next = state.future[0];
      if (!next) return state;
      const future = state.future.slice(1);
      const past = [...state.past, snapshot(state)].slice(-HISTORY_LIMIT);
      return { ...next, past, future, dirty: true };
    }),

  setViewport: (viewport) => set({ viewport }),
  togglePreview: () => set((state) => ({ previewMode: !state.previewMode })),
  markSaving: () => set({ saving: true, saveError: null }),
  markSaved: (isoTimestamp) =>
    set({ saving: false, dirty: false, lastSavedAt: isoTimestamp, saveError: null }),
  markSaveError: (message) => set({ saving: false, saveError: message }),

  getDocument: () => {
    const state = get();
    return {
      id: state.pageId,
      siteId: state.siteId,
      title: state.title,
      slug: state.slug,
      status: state.status,
      isHome: state.isHome,
      seo: state.seo,
      pageSettings: state.pageSettings,
      sections: withSortMaintained(state.sections),
    };
  },
}));

/** Convenience selector hook for the builder's derived presence flags. */
export function useCanUndoRedo() {
  const canUndo = useBuilderStore((state) => state.past.length > 0);
  const canRedo = useBuilderStore((state) => state.future.length > 0);
  return { canUndo, canRedo };
}