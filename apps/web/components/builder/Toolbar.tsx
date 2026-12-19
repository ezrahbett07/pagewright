'use client';

// Toolbar: viewport switcher, undo/redo, save state, preview toggle.

import { Monitor, Tablet, Smartphone, Undo2, Redo2, Save, Eye, Pencil } from 'lucide-react';
import { useBuilderStore, useCanUndoRedo } from '@/lib/builder/store';
import type { DeviceViewport } from '@pagewright/blocks';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils/cn';

const VIEWPORTS: { value: DeviceViewport; label: string; icon: typeof Monitor }[] = [
  { value: 'desktop', label: 'Desktop', icon: Monitor },
  { value: 'tablet', label: 'Tablet', icon: Tablet },
  { value: 'phone', label: 'Phone', icon: Smartphone },
];

export function Toolbar({
  onSave,
  onExitPreview,
}: {
  onSave: () => void;
  onExitPreview: () => void;
}) {
  const viewport = useBuilderStore((s) => s.viewport);
  const setViewport = useBuilderStore((s) => s.setViewport);
  const undo = useBuilderStore((s) => s.undo);
  const redo = useBuilderStore((s) => s.redo);
  const togglePreview = useBuilderStore((s) => s.togglePreview);
  const preview = useBuilderStore((s) => s.previewMode);
  const dirty = useBuilderStore((s) => s.dirty);
  const saving = useBuilderStore((s) => s.saving);
  const saveError = useBuilderStore((s) => s.saveError);
  const lastSavedAt = useBuilderStore((s) => s.lastSavedAt);
  const { canUndo, canRedo } = useCanUndoRedo();
  const title = useBuilderStore((s) => s.title);

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-gray-200 bg-white px-3">
      <span className="truncate text-sm font-medium text-gray-700" data-testid="toolbar-title">
        {title || 'Untitled'}
      </span>

      <span className="text-xs text-gray-400" data-testid="save-state">
        {saving
          ? 'Saving…'
          : saveError
            ? `Error: ${saveError}`
            : dirty
              ? 'Unsaved changes'
              : lastSavedAt
                ? `Saved ${new Date(lastSavedAt).toLocaleTimeString()}`
                : ''}
      </span>

      <div className="ml-auto flex items-center gap-2">
        <div className="flex rounded-md border border-gray-200 p-0.5">
          {VIEWPORTS.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              title={label}
              data-testid={`viewport-${value}`}
              onClick={() => setViewport(value)}
              className={cn(
                'rounded px-2 py-1 text-gray-500 hover:text-gray-800',
                viewport === value && 'bg-gray-100 text-gray-900'
              )}
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}
        </div>

        <Button
          size="icon"
          variant="ghost"
          title="Undo (Ctrl+Z)"
          disabled={!canUndo || preview}
          onClick={undo}
          data-testid="undo"
        >
          <Undo2 className="h-4 w-4" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          title="Redo (Ctrl+Shift+Z)"
          disabled={!canRedo || preview}
          onClick={redo}
          data-testid="redo"
        >
          <Redo2 className="h-4 w-4" />
        </Button>

        {preview ? (
          <Button size="sm" variant="outline" className="gap-2" onClick={onExitPreview}>
            <Pencil className="h-4 w-4" />
            Edit
          </Button>
        ) : (
          <Button size="sm" className="gap-2" onClick={onSave} data-testid="save">
            <Save className="h-4 w-4" />
            Save
          </Button>
        )}

        <Button
          size="icon"
          variant="ghost"
          title="Preview"
          onClick={togglePreview}
          data-testid="preview-toggle"
        >
          <Eye className="h-4 w-4" />
        </Button>
      </div>
    </header>
  );
}