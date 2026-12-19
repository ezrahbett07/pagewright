// Block renderers: one small component per block type. These render both in
// the builder canvas and on published pages (previewMode just drops chrome).

import type { ReactElement } from 'react';
import type { BlockRecord, DeviceViewport } from '@pagewright/blocks';
import { mediaUrl } from '@/lib/api/browser';
import { resolvedBlockProps, resolvedBlockStyles } from '@/lib/builder/styles';

interface BlockViewProps {
  block: BlockRecord;
  viewport?: DeviceViewport;
}

function resolveProps<T extends Record<string, unknown>>(
  block: BlockRecord,
  viewport: DeviceViewport
): T {
  return resolvedBlockProps<T>(block, viewport);
}

export function HeadingBlockView({ block, viewport = 'desktop' }: BlockViewProps) {
  const props = resolveProps<{ text?: string; level?: number | string }>(block, viewport);
  const styles = resolvedBlockStyles(block, viewport);
  const level = Math.min(6, Math.max(1, Number(props.level) || 2));
  const Tag = (`h${level}` as unknown) as 'h2';
  return (
    <Tag style={{ margin: 0, ...styles }}>
      {String(props.text ?? '')}
    </Tag>
  );
}

export function TextBlockView({ block, viewport = 'desktop' }: BlockViewProps) {
  const props = resolveProps<{ content?: string }>(block, viewport);
  const styles = resolvedBlockStyles(block, viewport);
  const html = String(props.content ?? '');
  if (/<[a-z][\s\S]*>/i.test(html)) {
    return <div style={styles} dangerouslySetInnerHTML={{ __html: html }} />;
  }
  return <p style={styles}>{html}</p>;
}

export function ButtonBlockView({ block, viewport = 'desktop' }: BlockViewProps) {
  const props = resolveProps<{
    text?: string;
    url?: string;
    variant?: string;
    size?: string;
  }>(block, viewport);
  const styles = resolvedBlockStyles(block, viewport);

  const sizeClass =
    props.size === 'lg'
      ? 'px-6 py-3 text-base'
      : props.size === 'sm'
        ? 'px-3 py-1.5 text-sm'
        : 'px-4 py-2 text-sm';
  const variantClass =
    props.variant === 'outline'
      ? 'border border-current text-blue-600'
      : props.variant === 'secondary'
        ? 'bg-gray-800 text-white'
        : 'bg-blue-600 text-white';

  return (
    <div style={styles}>
      <a
        href={props.url || '#'}
        className={`inline-block rounded-md font-medium no-underline ${variantClass} ${sizeClass}`}
      >
        {String(props.text ?? '')}
      </a>
    </div>
  );
}

export function ImageBlockView({ block, viewport = 'desktop' }: BlockViewProps) {
  const props = resolveProps<{
    src?: string;
    alt?: string;
    width?: string;
    rounded?: boolean;
  }>(block, viewport);
  const styles = resolvedBlockStyles(block, viewport);

  if (!props.src) {
    return (
      <div
        style={{ ...styles, border: '1px dashed #d1d5db', padding: 24, textAlign: 'center' }}
        className="text-sm text-gray-400"
      >
        No image selected
      </div>
    );
  }

  const width = typeof props.width === 'number' ? `${props.width}px` : props.width || '100%';
  return (
    // images.unoptimized is set in next.config (local storage / arbitrary URLs)
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={mediaUrl(props.src)}
      alt={props.alt ?? ''}
      style={{ ...styles, width, maxWidth: '100%', height: 'auto' }}
      className={props.rounded ? 'rounded-lg' : undefined}
    />
  );
}

export function ListBlockView({ block, viewport = 'desktop' }: BlockViewProps) {
  const props = resolveProps<{ ordered?: boolean; items?: string[] | string }>(
    block,
    viewport
  );
  const styles = resolvedBlockStyles(block, viewport);
  const raw = props.items;
  const items = Array.isArray(raw)
    ? raw
    : String(raw ?? '')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);

  const Tag = (props.ordered ? 'ol' : 'ul') as 'ul';
  return (
    <Tag style={{ margin: 0, paddingLeft: '1.5em', ...styles }}>
      {items.map((item, index) => (
        <li key={index}>{item}</li>
      ))}
    </Tag>
  );
}

export function SpacerBlockView({ block, viewport = 'desktop' }: BlockViewProps) {
  const props = resolveProps<{ height?: number }>(block, viewport);
  return <div style={{ height: Number(props.height) || 0 }} aria-hidden />;
}

export function DividerBlockView({ block, viewport = 'desktop' }: BlockViewProps) {
  const props = resolveProps<{ thickness?: number; color?: string; width?: string }>(
    block,
    viewport
  );
  const styles = resolvedBlockStyles(block, viewport);
  const width = typeof props.width === 'number' ? `${props.width}px` : props.width || '100%';
  return (
    <hr
      style={{
        border: 0,
        borderTop: `${Number(props.thickness) || 1}px solid ${props.color || '#E5E7EB'}`,
        width,
        margin: '0',
        ...styles,
      }}
    />
  );
}

export function HtmlBlockView({ block, viewport = 'desktop' }: BlockViewProps) {
  const props = resolveProps<{ html?: string }>(block, viewport);
  const styles = resolvedBlockStyles(block, viewport);
  return <div style={styles} dangerouslySetInnerHTML={{ __html: String(props.html ?? '') }} />;
}

const RENDERERS: Record<string, (props: BlockViewProps) => ReactElement> = {
  headingBlock: HeadingBlockView,
  textBlock: TextBlockView,
  buttonBlock: ButtonBlockView,
  imageBlock: ImageBlockView,
  listBlock: ListBlockView,
  spacerBlock: SpacerBlockView,
  dividerBlock: DividerBlockView,
  htmlBlock: HtmlBlockView,
};

export function BlockView({ block, viewport }: BlockViewProps) {
  const Renderer = RENDERERS[block.blockType];
  if (!Renderer) {
    return (
      <div className="rounded border border-red-300 bg-red-50 p-2 text-sm text-red-700">
        Unknown block type: {block.blockType}
      </div>
    );
  }
  return <Renderer block={block} viewport={viewport} />;
}

export function hasRenderer(blockType: string): boolean {
  return blockType in RENDERERS;
}