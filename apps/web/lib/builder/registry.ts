// Block registry: one definition per block type (defaults + metadata + the
// declarative field schemas the property panel renders from).

export type FieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'select'
  | 'color'
  | 'checkbox'
  | 'url'
  | 'image';

export interface FieldSpec {
  name: string;
  label: string;
  type: FieldType;
  options?: { value: string; label: string }[];
  min?: number;
  max?: number;
  placeholder?: string;
  help?: string;
}

export interface BlockDefinition {
  type: string;
  label: string;
  description: string;
  category: 'content' | 'layout';
  defaultProps: () => Record<string, unknown>;
  defaultStyles?: () => Record<string, unknown>;
  propsFields: FieldSpec[];
  styleFields: FieldSpec[];
}

const alignmentField: FieldSpec = {
  name: 'textAlign',
  label: 'Alignment',
  type: 'select',
  options: [
    { value: 'left', label: 'Left' },
    { value: 'center', label: 'Center' },
    { value: 'right', label: 'Right' },
  ],
};

const baseStyleFields: FieldSpec[] = [
  alignmentField,
  { name: 'color', label: 'Text color', type: 'color' },
  { name: 'fontSize', label: 'Font size (px)', type: 'number', min: 8, max: 120 },
];

const definitions: BlockDefinition[] = [
  {
    type: 'headingBlock',
    label: 'Heading',
    description: 'Section or page heading (H1–H6)',
    category: 'content',
    defaultProps: () => ({ text: 'Heading', level: 2 }),
    defaultStyles: () => ({ textAlign: 'left' }),
    propsFields: [
      { name: 'text', label: 'Text', type: 'text' },
      {
        name: 'level',
        label: 'Level',
        type: 'select',
        options: [1, 2, 3, 4, 5, 6].map((n) => ({
          value: String(n),
          label: `H${n}`,
        })),
      },
    ],
    styleFields: [
      ...baseStyleFields,
      { name: 'fontWeight', label: 'Weight', type: 'select', options: [
        { value: '400', label: 'Regular' },
        { value: '600', label: 'Semibold' },
        { value: '700', label: 'Bold' },
      ] },
    ],
  },
  {
    type: 'textBlock',
    label: 'Text',
    description: 'Paragraph of rich text (HTML allowed)',
    category: 'content',
    defaultProps: () => ({ content: '<p>Start writing…</p>' }),
    defaultStyles: () => ({ textAlign: 'left' }),
    propsFields: [
      { name: 'content', label: 'Content', type: 'textarea', placeholder: '<p>Hello world</p>' },
    ],
    styleFields: baseStyleFields,
  },
  {
    type: 'buttonBlock',
    label: 'Button',
    description: 'Call-to-action button with link',
    category: 'content',
    defaultProps: () => ({ text: 'Click me', url: '#', variant: 'primary', size: 'md' }),
    propsFields: [
      { name: 'text', label: 'Label', type: 'text' },
      { name: 'url', label: 'Link', type: 'url' },
      {
        name: 'variant',
        label: 'Variant',
        type: 'select',
        options: [
          { value: 'primary', label: 'Primary' },
          { value: 'secondary', label: 'Secondary' },
          { value: 'outline', label: 'Outline' },
        ],
      },
      {
        name: 'size',
        label: 'Size',
        type: 'select',
        options: [
          { value: 'sm', label: 'Small' },
          { value: 'md', label: 'Medium' },
          { value: 'lg', label: 'Large' },
        ],
      },
    ],
    styleFields: [alignmentField],
  },
  {
    type: 'imageBlock',
    label: 'Image',
    description: 'Image from the media library or a URL',
    category: 'content',
    defaultProps: () => ({ src: '', alt: '', width: '100%', rounded: true }),
    propsFields: [
      { name: 'src', label: 'Image', type: 'image' },
      { name: 'alt', label: 'Alt text', type: 'text' },
      { name: 'width', label: 'Width', type: 'text', placeholder: '100% or 400px' },
      { name: 'rounded', label: 'Rounded corners', type: 'checkbox' },
    ],
    styleFields: [alignmentField],
  },
  {
    type: 'listBlock',
    label: 'List',
    description: 'Bulleted or numbered list',
    category: 'content',
    defaultProps: () => ({
      ordered: false,
      items: ['First item', 'Second item', 'Third item'],
    }),
    propsFields: [
      { name: 'ordered', label: 'Ordered (numbered)', type: 'checkbox' },
      { name: 'items', label: 'Items — one per line', type: 'textarea' },
    ],
    styleFields: [...baseStyleFields.slice(1)],
  },
  {
    type: 'spacerBlock',
    label: 'Spacer',
    description: 'Vertical space between blocks',
    category: 'layout',
    defaultProps: () => ({ height: 48 }),
    propsFields: [
      { name: 'height', label: 'Height (px)', type: 'number', min: 0, max: 600 },
    ],
    styleFields: [],
  },
  {
    type: 'dividerBlock',
    label: 'Divider',
    description: 'Horizontal rule between blocks',
    category: 'layout',
    defaultProps: () => ({ thickness: 1, color: '#E5E7EB', width: '100%' }),
    propsFields: [
      { name: 'thickness', label: 'Thickness (px)', type: 'number', min: 1, max: 20 },
      { name: 'color', label: 'Color', type: 'color' },
      { name: 'width', label: 'Width', type: 'text' },
    ],
    styleFields: [{ name: 'marginTop', label: 'Margin top (px)', type: 'number', min: 0, max: 200 }],
  },
  {
    type: 'htmlBlock',
    label: 'HTML',
    description: 'Raw HTML embed (use with care)',
    category: 'layout',
    defaultProps: () => ({ html: '<div>Custom HTML</div>' }),
    propsFields: [{ name: 'html', label: 'HTML', type: 'textarea' }],
    styleFields: [],
  },
];

const byType = new Map(definitions.map((d) => [d.type, d]));

export function getBlockDefinition(type: string): BlockDefinition | undefined {
  return byType.get(type);
}

export function listBlockDefinitions(): BlockDefinition[] {
  return definitions;
}

export function hasBlockType(type: string): boolean {
  return byType.has(type);
}