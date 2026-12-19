'use client';

// Media picker overlay for image fields. Lists the site's library and uploads
// new files; the selected URL is written into the block's src prop.

import { useEffect, useState } from 'react';
import { X, Upload } from 'lucide-react';
import { apiBrowser, mediaUrl, type MediaItem } from '@/lib/api/browser';
import { Button } from '@/components/ui/button';

export function MediaPicker({
  siteId,
  onSelect,
  onClose,
}: {
  siteId: string;
  onSelect: (url: string) => void;
  onClose: () => void;
}) {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiBrowser
      .listMedia(siteId)
      .then((data) => {
        if (!cancelled) setItems(data.media);
      })
      .catch(() => !cancelled && setError('Failed to load media'))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [siteId]);

  async function upload(file: File) {
    try {
      const { media } = await apiBrowser.uploadMedia(siteId, file);
      setItems((prev) => [media, ...prev]);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4">
      <div className="max-h-[80vh] w-full max-w-2xl overflow-hidden rounded-lg bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
          <h2 className="text-sm font-semibold">Media library</h2>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-gray-200 px-4 py-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-gray-300 px-3 py-1.5 text-sm hover:border-blue-400">
            <Upload className="h-4 w-4" />
            Upload image
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void upload(file);
              }}
            />
          </label>
          {error ? <p className="mt-2 text-xs text-red-600">{error}</p> : null}
        </div>

        <div className="max-h-96 overflow-y-auto p-4">
          {loading ? (
            <p className="text-sm text-gray-400">Loading…</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-gray-400">No media yet — upload your first image.</p>
          ) : (
            <div className="grid grid-cols-4 gap-3">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelect(mediaUrl(item.url));
                    onClose();
                  }}
                  className="group overflow-hidden rounded border border-gray-200 hover:border-blue-400"
                  title={item.originalName}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={mediaUrl(item.url)}
                    alt={item.alt ?? ''}
                    className="h-24 w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end border-t border-gray-200 px-4 py-2">
          <Button size="sm" variant="ghost" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  );
}