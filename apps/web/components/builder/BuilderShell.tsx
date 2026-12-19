'use client';

// BuilderShell: wires the store to the API, handles keyboard shortcuts and
// autosave, and composes the toolbar / palette / canvas / property panel.

import { useCallback, useEffect } from 'react';
import type { PageDocument } from '@pagewright/blocks';
import { useBuilderStore } from '@/lib/builder/store';
import { apiBrowser } from '@/lib/api/browser';
import { Toolbar } from './Toolbar';
import { BlockPalette } from './BlockPalette';
import { Canvas } from './Canvas';
import { PropertyPanel } from './PropertyPanel';

const AUTOSAVE_MS = 5000;

export function BuilderShell({ document }: { document: PageDocument }) {
  const load = useBuilderStore((s) => s.load);
  const dirty = useBuilderStore((s) => s.dirty);
  const preview = useBuilderStore((s) => s.previewMode);
  const togglePreview = useBuilderStore((s) => s.togglePreview);
  const markSaving = useBuilderStore((s) => s.markSaving);
  const markSaved = useBuilderStore((s) => s.markSaved);
  const markSaveError = useBuilderStore((s) => s.markSaveError);
  const undo = useBuilderStore((s) => s.undo);
  const redo = useBuilderStore((s) => s.redo);
  const loadedPageId = useBuilderStore((s) => s.pageId);

  // Load once per document (skip when the same page is already loaded).
  useEffect(() => {
    if (loadedPageId !== document.id) {
      load(document);
    }
  }, [document, load, loadedPageId]);

  const save = useCallback(async () => {
    const state = useBuilderStore.getState();
    if (!state.pageId) return;
    markSaving();
    try {
      const { savedAt } = await apiBrowser.saveDocument(state.pageId, state.getDocument());
      markSaved(savedAt);
    } catch (error) {
      markSaveError(error instanceof Error ? error.message : 'Save failed');
    }
  }, [markSaving, markSaved, markSaveError]);

  // Autosave: debounce dirty state.
  useEffect(() => {
    if (!dirty || preview) return;
    const timer = setTimeout(() => {
      void save();
    }, AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [dirty, preview, save]);

  // Keyboard shortcuts.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      const mod = event.metaKey || event.ctrlKey;
      if (mod && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      } else if (mod && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void save();
      } else if (event.key === 'Escape' && preview) {
        togglePreview();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo, save, preview, togglePreview]);

  return (
    <div className="flex h-[calc(100vh-3rem)] flex-col">
      <Toolbar onSave={save} onExitPreview={togglePreview} />
      <div className="flex min-h-0 flex-1">
        {preview ? null : <BlockPalette />}
        <div className="min-h-0 flex-1 overflow-y-auto bg-gray-100">
          <Canvas />
        </div>
        {preview ? null : <PropertyPanel />}
      </div>
    </div>
  );
}