'use client';

// Left rail: block palette grouped by category. Items are draggable onto
// canvas columns; a plain click adds to the currently selected column
// (or the last column on the page).

import { useMemo } from 'react';
import { useBuilderStore } from '@/lib/builder/store';
import { listBlockDefinitions } from '@/lib/builder/registry';

export function BlockPalette() {
  const addBlock = useBuilderStore((s) => s.addBlock);
  const preview = useBuilderStore((s) => s.previewMode);
  const sections = useBuilderStore((s) => s.sections);

  const groups = useMemo(() => {
    const definitions = listBlockDefinitions();
    return {
      content: definitions.filter((d) => d.category === 'content'),
      layout: definitions.filter((d) => d.category === 'layout'),
    };
  }, []);

  const targetColumnId = (): string | null => {
    const state = useBuilderStore.getState();
    if (state.selectedColumnId) {
      const exists = state.sections.some((s) =>
        s.columns.some((c) => c.id === state.selectedColumnId)
      );
      if (exists) return state.selectedColumnId;
    }
    const lastSection = state.sections[state.sections.length - 1];
    const lastColumn = lastSection?.columns[lastSection.columns.length - 1];
    return lastColumn?.id ?? null;
  };

  const addToSelection = (blockType: string) => {
    const columnId = targetColumnId();
    if (!columnId) {
      // No page structure yet — create a section first, then add.
      const state = useBuilderStore.getState();
      state.addSection('empty');
      const created = useBuilderStore.getState();
      const last = created.sections[created.sections.length - 1];
      const column = last?.columns[last.columns.length - 1];
      if (column) addBlock(column.id, blockType);
      return;
    }
    addBlock(columnId, blockType);
  };

  const renderItem = (definition: (typeof groups.content)[number]) => (
    <button
      key={definition.type}
      type="button"
      disabled={preview || sections.length === 0}
      draggable={!preview && sections.length > 0}
      onDragStart={(event) => {
        event.dataTransfer.setData('application/x-new-block', definition.type);
        event.dataTransfer.effectAllowed = 'copy';
      }}
      onClick={() => addToSelection(definition.type)}
      title={definition.description}
      className="flex w-full items-center rounded-md border border-gray-200 bg-white px-2 py-1.5 text-left text-sm text-gray-700 shadow-sm hover:border-blue-300 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
      data-testid={`palette-${definition.type}`}
    >
      {definition.label}
    </button>
  );

  return (
    <aside className="w-56 shrink-0 overflow-y-auto border-r border-gray-200 bg-gray-50 p-3">
      <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
        Blocks
      </h2>
      <div className="space-y-1">
        <p className="px-1 pt-1 text-[11px] font-medium uppercase text-gray-400">Content</p>
        {groups.content.map(renderItem)}
        <p className="px-1 pt-2 text-[11px] font-medium uppercase text-gray-400">Layout</p>
        {groups.layout.map(renderItem)}
      </div>
      {sections.length === 0 ? (
        <p className="mt-3 px-1 text-xs text-gray-400">
          Add a section to the canvas to start placing blocks.
        </p>
      ) : null}
    </aside>
  );
}