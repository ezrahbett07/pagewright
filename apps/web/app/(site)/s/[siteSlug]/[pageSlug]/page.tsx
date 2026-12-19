import { notFound } from 'next/navigation';
import { api } from '@/lib/api/server';
import { BlockView } from '@/components/blocks/BlockView';
import { PublicShell } from '../../../PublicShell';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ siteSlug: string; pageSlug: string }> };

export async function generateMetadata({ params }: Params) {
  const { siteSlug, pageSlug } = await params;
  try {
    const { document } = await api.loadPublicDocument(siteSlug, pageSlug);
    return {
      title: document.seo.title ?? document.title,
      description: document.seo.description,
    };
  } catch {
    return { title: 'Pagewright' };
  }
}

export default async function PublicPagePage({ params }: Params) {
  const { siteSlug, pageSlug } = await params;

  let document;
  try {
    ({ document } = await api.loadPublicDocument(siteSlug, pageSlug));
  } catch (error) {
    console.error('[public page] failed to load document', error);
    notFound();
  }

  const siteSettings = document.pageSettings as {
    globalColors?: Record<string, string>;
    globalTypography?: Record<string, string>;
  };

  return (
    <PublicShell siteSlug={siteSlug} pageTitle={document.title} siteSettings={siteSettings}>
      <div className="space-y-0">
        {document.sections.map((section) => {
          const settings = section.settings as {
            backgroundColor?: string;
            color?: string;
            paddingTop?: number;
            paddingBottom?: number;
            fullHeight?: boolean;
          };
          return (
            <section
              key={section.id}
              style={{
                backgroundColor: settings.backgroundColor,
                color: settings.color,
                minHeight: settings.fullHeight ? '100vh' : undefined,
                paddingTop: settings.paddingTop,
                paddingBottom: settings.paddingBottom,
              }}
            >
              <div className="mx-auto grid max-w-5xl grid-cols-12 gap-4 px-4">
                {section.columns.map((column) => (
                  <div
                    key={column.id}
                    style={{ gridColumn: `span ${column.span} / span ${column.span}` }}
                  >
                    <div className="space-y-3">
                      {column.blocks.map((block) => (
                        <BlockView key={block.id} block={block} viewport="desktop" />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </PublicShell>
  );
}