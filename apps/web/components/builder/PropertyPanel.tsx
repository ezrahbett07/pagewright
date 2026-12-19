'use client';

// Right rail: contextual editor for the current selection (block → column →
// section). Content fields come from the registry's declarative schemas;
// edits target the active viewport (desktop = base, tablet/phone = overrides).

import { useState } from 'react';
import { useBuilderStore } from '@/lib/builder/store';
import { getBlockDefinition, type FieldSpec } from '@/lib/builder/registry';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { MediaPicker } from './MediaPicker';

function isResponsiveViewport(viewport: string) {
  return viewport === 'tablet' || viewport === 'phone';
}

function FieldControl({
  spec,
  value,
  onChange,
  siteId,
  onOpenPicker,
}: {
  spec: FieldSpec;
  value: unknown;
  onChange: (value: unknown) => void;
  siteId?: string;
  onOpenPicker?: () => void;
}) {
  const common = {
    id: `field-${spec.name}`,
    'data-testid': `field-${spec.name}`,
  };

  switch (spec.type) {
    case 'textarea':
      return (
        <Textarea
          {...common}
          value={value === undefined || value === null ? '' : toText(value)}
          placeholder={spec.placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      );
    case 'number':
      return (
        <Input
          {...common}
          type="number"
          min={spec.min}
          max={spec.max}
          value={value === undefined || value === null ? '' : String(value)}
          onChange={(event) => onChange(event.target.value === '' ? '' : Number(event.target.value))}
        />
      );
    case 'checkbox':
      return (
        <label className="flex items-center gap-2 text-sm">
          <input
            {...common}
            type="checkbox"
            checked={Boolean(value)}
            onChange={(event) => onChange(event.target.checked)}
          />
          {spec.label}
        </label>
      );
    case 'select':
      return (
        <select
          {...common}
          value={value === undefined || value === null ? '' : String(value)}
          onChange={(event) => onChange(event.target.value)}
          className="h-9 w-full rounded-md border border-gray-300 bg-white px-2 text-sm"
        >
          {(spec.options ?? []).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      );
    case 'color':
      return (
        <div className="flex items-center gap-2">
          <input
            {...common}
            type="color"
            value={typeof value === 'string' && value.startsWith('#') ? value : '#000000'}
            onChange={(event) => onChange(event.target.value)}
            className="h-8 w-12 rounded border border-gray-300"
          />
          <Input
            value={value === undefined || value === null ? '' : String(value)}
            onChange={(event) => onChange(event.target.value)}
            className="w-full"
          />
        </div>
      );
    case 'image':
      return (
        <div className="space-y-1">
          <div className="flex gap-2">
            <Input
              {...common}
              value={value === undefined || value === null ? '' : String(value)}
              placeholder="/media/example.png or https://…"
              onChange={(event) => onChange(event.target.value)}
            />
            {siteId && onOpenPicker ? (
              <Button size="sm" variant="outline" onClick={onOpenPicker}>
                Library
              </Button>
            ) : null}
          </div>
          {typeof value === 'string' && value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt="" className="h-16 rounded border border-gray-200 object-cover" />
          ) : null}
        </div>
      );
    default:
      return (
        <Input
          {...common}
          value={value === undefined || value === null ? '' : String(value)}
          placeholder={spec.placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      );
  }
}

function toText(value: unknown): string {
  if (Array.isArray(value)) return value.join('\n');
  return String(value);
}

/** listBlock stores items as an array; the field edits it as newline text. */
function normalizeFieldValue(spec: FieldSpec, value: unknown) {
  if (spec.name === 'items' && typeof value === 'string') {
    return value
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
  }
  return value;
}

function FieldRow({
  spec,
  value,
  onChange,
  overridden,
  siteId,
  onOpenPicker,
}: {
  spec: FieldSpec;
  value: unknown;
  onChange: (value: unknown) => void;
  overridden?: boolean;
  siteId?: string;
  onOpenPicker?: () => void;
}) {
  return (
    <div className="space-y-1">
      <label htmlFor={`field-${spec.name}`} className="flex items-center gap-2 text-xs font-medium text-gray-600">
        {spec.label}
        {overridden ? (
          <span className="rounded bg-amber-100 px-1 text-[10px] font-semibold text-amber-700">
            override
          </span>
        ) : null}
      </label>
      <FieldControl spec={spec} value={value} onChange={onChange} siteId={siteId} onOpenPicker={onOpenPicker} />
      {spec.help ? <p className="text-[11px] text-gray-400">{spec.help}</p> : null}
    </div>
  );
}

function BlockEditor({ blockId }: { blockId: string }) {
  const block = useBuilderStore((s) => {
    for (const section of s.sections) {
      for (const column of section.columns) {
        const found = column.blocks.find((b) => b.id === blockId);
        if (found) return found;
      }
    }
    return null;
  });
  const viewport = useBuilderStore((s) => s.viewport);
  const updateBlock = useBuilderStore((s) => s.updateBlock);
  const duplicateBlock = useBuilderStore((s) => s.duplicateBlock);
  const deleteBlock = useBuilderStore((s) => s.deleteBlock);
  const siteId = useBuilderStore((s) => s.siteId);
  const [pickerOpen, setPickerOpen] = useState(false);

  if (!block) return <p className="text-sm text-gray-500">Block not found.</p>;
  const definition = getBlockDefinition(block.blockType);

  const writeProps = (name: string, value: unknown) => {
    if (viewport === 'desktop') {
      updateBlock(block.id, { props: { [name]: value } });
    } else {
      const existing = block.responsive?.[viewport] ?? {};
      updateBlock(block.id, {
        responsive: {
          ...block.responsive,
          [viewport]: { ...existing, props: { ...existing.props, [name]: value } },
        },
      });
    }
  };

  const writeStyles = (name: string, value: unknown) => {
    if (viewport === 'desktop') {
      updateBlock(block.id, { styles: { [name]: value } });
    } else {
      const existing = block.responsive?.[viewport] ?? {};
      updateBlock(block.id, {
        responsive: {
          ...block.responsive,
          [viewport]: { ...existing, styles: { ...existing.styles, [name]: value } },
        },
      });
    }
  };

  if (!definition) {
    return <p className="text-sm text-gray-500">Unknown block: {block.blockType}</p>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{definition.label}</h3>
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" onClick={() => duplicateBlock(block.id)}>
            Duplicate
          </Button>
          <Button size="sm" variant="ghost" onClick={() => deleteBlock(block.id)}>
            Delete
          </Button>
        </div>
      </div>

      <Tabs defaultValue="content">
        <TabsList>
          <TabsTrigger value="content">Content</TabsTrigger>
          <TabsTrigger value="style">Style</TabsTrigger>
        </TabsList>

        {pickerOpen ? (
          <MediaPicker
            siteId={siteId}
            onSelect={(url) => writeProps('src', url)}
            onClose={() => setPickerOpen(false)}
          />
        ) : null}

        <TabsContent value="content" className="space-y-3">
          {definition.propsFields.map((spec) => {
            const overrideRecord =
              viewport !== 'desktop' ? (block.responsive?.[viewport]?.props ?? {}) : {};
            const rawValue =
              spec.name in overrideRecord ? overrideRecord[spec.name] : block.props?.[spec.name];
            return (
              <FieldRow
                key={spec.name}
                spec={spec}
                value={spec.name === 'items' ? toText(rawValue) : rawValue}
                overridden={spec.name in overrideRecord}
                siteId={siteId}
                onOpenPicker={spec.type === 'image' ? () => setPickerOpen(true) : undefined}
                onChange={(value) => writeProps(spec.name, normalizeFieldValue(spec, value))}
              />
            );
          })}
        </TabsContent>

        <TabsContent value="style" className="space-y-3">
          {definition.styleFields.length === 0 ? (
            <p className="text-xs text-gray-400">This block has no style options.</p>
          ) : (
            definition.styleFields.map((spec) => {
              const overrideRecord =
                viewport !== 'desktop' ? (block.responsive?.[viewport]?.styles ?? {}) : {};
              const rawValue =
                spec.name in overrideRecord ? overrideRecord[spec.name] : block.styles?.[spec.name];
              return (
                <FieldRow
                  key={spec.name}
                  spec={spec}
                  value={rawValue}
                  overridden={spec.name in overrideRecord}
                  onChange={(value) => writeStyles(spec.name, value)}
                />
              );
            })
          )}
          {isResponsiveViewport(viewport) ? (
            <p className="text-[11px] text-gray-400">
              Editing {viewport} overrides. Fields without an override inherit desktop values.
            </p>
          ) : null}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function ColumnEditor({ columnId }: { columnId: string }) {
  const column = useBuilderStore((s) => {
    for (const section of s.sections) {
      const found = section.columns.find((c) => c.id === columnId);
      if (found) return found;
    }
    return null;
  });
  const resizeColumn = useBuilderStore((s) => s.resizeColumn);
  const deleteColumn = useBuilderStore((s) => s.deleteColumn);

  if (!column) return null;

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold">Column</h3>
      <FieldRow
        spec={{ name: 'span', label: `Width (${column.span}/12)`, type: 'number', min: 1, max: 12 }}
        value={column.span}
        onChange={(value) => resizeColumn(column.id, Number(value))}
      />
      <Button size="sm" variant="destructive" onClick={() => deleteColumn(column.id)}>
        Delete column
      </Button>
    </div>
  );
}

function SectionEditor({ sectionId }: { sectionId: string }) {
  const section = useBuilderStore((s) => s.sections.find((sec) => sec.id === sectionId) ?? null);
  const updateSectionSettings = useBuilderStore((s) => s.updateSectionSettings);
  const addColumn = useBuilderStore((s) => s.addColumn);
  const addSection = useBuilderStore((s) => s.addSection);
  const deleteSection = useBuilderStore((s) => s.deleteSection);

  if (!section) return null;
  const settings = section.settings as {
    backgroundColor?: string;
    color?: string;
    paddingTop?: number;
    paddingBottom?: number;
    fullHeight?: boolean;
  };

  const set = (patch: Record<string, unknown>) => updateSectionSettings(section.id, patch);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Section ({section.sectionType})</h3>
        <Button size="sm" variant="ghost" onClick={() => deleteSection(section.id)}>
          Delete
        </Button>
      </div>

      <FieldRow
        spec={{ name: 'backgroundColor', label: 'Background', type: 'color' }}
        value={settings.backgroundColor ?? ''}
        onChange={(value) => set({ backgroundColor: value })}
      />
      <FieldRow
        spec={{ name: 'color', label: 'Text color', type: 'color' }}
        value={settings.color ?? ''}
        onChange={(value) => set({ color: value })}
      />
      <FieldRow
        spec={{ name: 'paddingTop', label: 'Padding top (px)', type: 'number', min: 0, max: 300 }}
        value={settings.paddingTop ?? 0}
        onChange={(value) => set({ paddingTop: Number(value) })}
      />
      <FieldRow
        spec={{ name: 'paddingBottom', label: 'Padding bottom (px)', type: 'number', min: 0, max: 300 }}
        value={settings.paddingBottom ?? 0}
        onChange={(value) => set({ paddingBottom: Number(value) })}
      />
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={Boolean(settings.fullHeight)}
          onChange={(event) => set({ fullHeight: event.target.checked })}
        />
        Full height section
      </label>

      <div className="flex gap-2 pt-2">
        <Button size="sm" variant="outline" onClick={() => addColumn(section.id)}>
          Add column
        </Button>
        <Button size="sm" variant="outline" onClick={() => addSection('empty', section.id)}>
          Add section below
        </Button>
      </div>
    </div>
  );
}

export function PropertyPanel() {
  const selectedBlockId = useBuilderStore((s) => s.selectedBlockId);
  const selectedColumnId = useBuilderStore((s) => s.selectedColumnId);
  const selectedSectionId = useBuilderStore((s) => s.selectedSectionId);

  return (
    <aside className="w-72 shrink-0 overflow-y-auto border-l border-gray-200 bg-white p-4">
      {selectedBlockId ? (
        <BlockEditor blockId={selectedBlockId} />
      ) : selectedColumnId ? (
        <ColumnEditor columnId={selectedColumnId} />
      ) : selectedSectionId ? (
        <SectionEditor sectionId={selectedSectionId} />
      ) : (
        <div className="text-sm text-gray-400">
          <p>Select a block, column, or section on the canvas to edit it.</p>
        </div>
      )}
    </aside>
  );
}