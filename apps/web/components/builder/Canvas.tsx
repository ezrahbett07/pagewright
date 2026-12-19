'use client';

// Canvas: renders the page tree (sections → columns → blocks) with selection
// outlines and drop targets. Drag-and-drop uses native HTML5 DnD:
//   - palette items: drag type "application/x-new-block" (blockType)
//   - existing blocks: drag type "application/x-block" (blockId)

import { useCallback } from 'react';
import { Trash2, Copy, Plus } from 'lucide-react';
import type { DeviceViewport } from '@pagewright/blocks';
import { useBuilderStore } from '@/lib/builder/store';
import { getBlockDefinition } from '@/lib/builder/registry';
import { BlockView } from '@/components/blocks/BlockView';
import { cn } from '@/lib/utils/cn';

const DEVICE_WIDTHS: Record<DeviceViewport, number> = {
  desktop: 1000,
  tablet: 768,
  phone: 390,
};

function BlockNode({ blockId, viewport }: { blockId: string; viewport: DeviceViewport }) {
  const selected = useBuilderStore((s) => s.selectedBlockId === blockId);
  const selectBlock = useBuilderStore((s) => s.selectBlock);
  const deleteBlock = useBuilderStore((s) => s.deleteBlock);
  const preview = useBuilderStore((s) => s.previewMode);
  const block = useBuilderStore((s) => {
    for (const section of s.sections) {
      for (const column of section.columns) {
        const found = column.blocks.find((b) => b.id === blockId);
        if (found) return found;
      }
    }
    return null;
  });

  if (!block) return null;
  const definition = getBlockDefinition(block.blockType);

  const handleDragStart = (event: React.DragEvent) => {
    if (preview) return;
    event.dataTransfer.setData('application/x-block', block.id);
    event.dataTransfer.effectAllowed = 'move';
  };

  return (
    <div
      draggable={!preview}
      onDragStart={handleDragStart}
      onClick={(event) => {
        if (preview) return;
        event.stopPropagation();
        selectBlock(block.id);
      }}
      data-testid={`block-${block.blockType}`}
      className={cn(
        'relative cursor-pointer rounded transition-shadow',
        selected && !preview && 'ring-2 ring-blue-500',
        !selected && !preview && 'hover:ring-1 hover:ring-blue-300'
      )}
    >
      {!preview && selected ? (
        <div className="absolute -top-6 right-0 z-10 flex gap-1 rounded bg-blue-600 px-1 py-0.5 text-white shadow">
          <span className="px-1 text-xs">{definition?.label ?? block.blockType}</span>
          <button
            type="button"
            title="Delete block"
            className="px-1 text-xs hover:text-red-200"
            onClick={(event) => {
              event.stopPropagation();
              deleteBlock(block.id);
            }}
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      ) : null}
      <BlockView block={block} viewport={viewport} />
    </div>
  );
}

function ColumnNode({ columnId }: { columnId: string }) {
  const column = useBuilderStore((s) => {
    for (const section of s.sections) {
      const found = section.columns.find((c) => c.id === columnId);
      if (found) return found;
    }
    return null;
  });
  const selectedColumnId = useBuilderStore((s) => s.selectedColumnId);
  const selectColumn = useBuilderStore((s) => s.selectColumn);
  const deleteColumn = useBuilderStore((s) => s.deleteColumn);
  const addBlock = useBuilderStore((s) => s.addBlock);
  const preview = useBuilderStore((s) => s.previewMode);
  const viewport = useBuilderStore((s) => s.viewport);

  const handleDrop = useCallback(
    (event: React.DragEvent) => {
      if (preview) return;
      event.preventDefault();
      event.stopPropagation();
      const newType = event.dataTransfer.getData('application/x-new-block');
      const blockId = event.dataTransfer.getData('application/x-block');
      if (newType) {
        addBlock(columnId, newType);
      } else if (blockId) {
        const store = useBuilderStore.getState();
        store.moveBlock(blockId, columnId);
      }
    },
    [addBlock, columnId, preview]
  );

  if (!column) return null;

  return (
    <div
      onClick={(event) => {
        if (preview) return;
        event.stopPropagation();
        selectColumn(columnId);
      }}
      onDragOver={(event) => {
        if (preview) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
      }}
      onDrop={handleDrop}
      data-testid={`column-${column.id}`}
      className={cn(
        'min-h-12 rounded transition-colors',
        selectedColumnId === columnId && !preview ? 'bg-blue-50/60 ring-1 ring-blue-300' : '',
        !preview && 'hover:bg-gray-50'
      )}
      style={{ gridColumn: `span ${column.span} / span ${column.span}` }}
    >
      {column.blocks.length === 0 ? (
        <div className="flex h-full min-h-16 items-center justify-center rounded border border-dashed border-gray-300 text-xs text-gray-400">
          {preview ? '' : 'Drop blocks here'}
        </div>
      ) : (
        <div className="space-y-3">
          {column.blocks.map((block) => (
            <BlockNode key={block.id} blockId={block.id} viewport={viewport} />
          ))}
        </div>
      )}
      {!preview && column.blocks.length > 0 ? (
        <div className="mt-2 flex justify-end gap-1">
          <button
            type="button"
            title="Add block"
            className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600"
            onClick={(event) => {
              event.stopPropagation();
              // Quick-add: spacer between content blocks.
              addBlock(columnId, 'textBlock');
            }}
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Delete column"
            className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-red-600"
            onClick={(event) => {
              event.stopPropagation();
              deleteColumn(columnId);
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}
    </div>
  );
}

function SectionNode({ sectionId }: { sectionId: string }) {
  const section = useBuilderStore((s) => s.sections.find((sec) => sec.id === sectionId) ?? null);
  const selected = useBuilderStore((s) => s.selectedSectionId === sectionId);
  const selectSection = useBuilderStore((s) => s.selectSection);
  const addSection = useBuilderStore((s) => s.addSection);
  const duplicateSection = useBuilderStore((s) => s.duplicateSection);
  const deleteSection = useBuilderStore((s) => s.deleteSection);
  const preview = useBuilderStore((s) => s.previewMode);

  if (!section) return null;
  const settings = section.settings as {
    backgroundColor?: string;
    color?: string;
    paddingTop?: number;
    paddingBottom?: number;
    fullHeight?: boolean;
    maxWidth?: string;
  };

  return (
    <section
      onClick={(event) => {
        if (preview) return;
        event.stopPropagation();
        selectSection(section.id);
      }}
      data-testid={`section-${section.sectionType}`}
      className={cn(
        'relative rounded transition-shadow',
        selected && !preview && 'ring-2 ring-blue-500',
        !selected && !preview && 'hover:ring-1 hover:ring-blue-300'
      )}
      style={{
        backgroundColor: settings.backgroundColor,
        color: settings.color,
        minHeight: settings.fullHeight ? 480 : undefined,
        paddingTop: settings.paddingTop,
        paddingBottom: settings.paddingBottom,
      }}
    >
      {!preview && selected ? (
        <div className="absolute -top-6 left-0 z-10 flex gap-1 rounded bg-blue-600 px-1 py-0.5 text-white shadow">
          <span className="px-1 text-xs">{section.sectionType}</span>
          <button
            type="button"
            title="Duplicate section"
            className="px-1 text-xs hover:text-blue-200"
            onClick={(event) => {
              event.stopPropagation();
              duplicateSection(section.id);
            }}
          >
            <Copy className="h-3 w-3" />
          </button>
          <button
            type="button"
            title="Delete section"
            className="px-1 text-xs hover:text-red-200"
            onClick={(event) => {
              event.stopPropagation();
              deleteSection(section.id);
            }}
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      ) : null}
      <div className="grid grid-cols-12 gap-4">
        {section.columns.map((column) => (
          <ColumnNode key={column.id} columnId={column.id} />
        ))}
      </div>
      {!preview ? (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            addSection(section.sectionType, section.id);
          }}
          className="absolute -bottom-3 left-1/2 hidden -translate-x-1/2 rounded-full border border-gray-300 bg-white p-1 text-gray-400 shadow-sm hover:text-blue-600 group-hover:block"
          title="Add section below"
        >
          <Plus className="h-3 w-3" />
        </button>
      ) : null}
    </section>
  );
}

export function Canvas() {
  const sections = useBuilderStore((s) => s.sections);
  const viewport = useBuilderStore((s) => s.viewport);
  const preview = useBuilderStore((s) => s.previewMode);
  const clearSelection = useBuilderStore((s) => s.clearSelection);
  const addSection = useBuilderStore((s) => s.addSection);

  return (
    <div className="flex justify-center p-6">
      <div
        className="w-full rounded-lg bg-white shadow-sm"
        style={{ maxWidth: DEVICE_WIDTHS[viewport] }}
        onClick={() => !preview && clearSelection()}
        data-testid="canvas"
      >
        <div className="space-y-4 p-2">
          {sections.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-16 text-gray-400">
              <p className="text-sm">This page is empty.</p>
              <button
                type="button"
                onClick={() => addSection('empty')}
                className="rounded-md border border-gray-300 px-3 py-1.5 text-sm text-gray-600 hover:border-blue-400 hover:text-blue-600"
              >
                Add your first section
              </button>
            </div>
          ) : (
            sections.map((section) => <SectionNode key={section.id} sectionId={section.id} />)
          )}
          {sections.length > 0 && !preview ? (
            <button
              type="button"
              onClick={() => addSection('empty')}
              className="w-full rounded-md border border-dashed border-gray-300 py-2 text-sm text-gray-500 hover:border-blue-400 hover:text-blue-600"
            >
              + Add section
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}