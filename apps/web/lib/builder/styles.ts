// Style helpers shared by block renderers and the public (published) renderer.

import type { CSSProperties } from 'react';
import {
  resolveForViewport,
  type BlockRecord,
  type DeviceViewport,
} from '@pagewright/blocks';

const PX_KEYS = new Set([
  'fontSize',
  'marginTop',
  'marginBottom',
  'marginLeft',
  'marginRight',
  'paddingTop',
  'paddingBottom',
  'paddingLeft',
  'paddingRight',
  'borderRadius',
  'borderWidth',
  'width',
  'height',
  'maxWidth',
]);

/** Converts a block style record into React CSS (numbers → px for known keys). */
export function styleToCss(
  styles: Record<string, unknown> | undefined
): CSSProperties {
  if (!styles) return {};
  const css: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(styles)) {
    if (value === undefined || value === null) continue;
    css[key] = typeof value === 'number' && PX_KEYS.has(key) ? `${value}px` : value;
  }
  return css as CSSProperties;
}

function overrideFor(block: BlockRecord, viewport: DeviceViewport) {
  if (viewport === 'desktop') return undefined;
  return block.responsive?.[viewport];
}

/** Resolves a block's base styles for a viewport, merged with overrides. */
export function resolvedBlockStyles(
  block: BlockRecord,
  viewport: DeviceViewport
): CSSProperties {
  const merged = resolveForViewport(block.styles, overrideFor(block, viewport)?.styles);
  return styleToCss(merged);
}

/** Resolves block props for a viewport (some blocks override props per device). */
export function resolvedBlockProps<T extends Record<string, unknown>>(
  block: BlockRecord,
  viewport: DeviceViewport
): T {
  const merged = resolveForViewport(block.props, overrideFor(block, viewport)?.props);
  return merged as T;
}