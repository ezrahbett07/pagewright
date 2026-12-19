import { notFound } from 'next/navigation';
import Link from 'next/link';
import { requireUserId } from '@/lib/auth/session';
import { api } from '@/lib/api/server';
import { BuilderShell } from '@/components/builder/BuilderShell';

export default async function BuilderPage({
  params,
}: {
  params: Promise<{ siteId: string; pageId: string }>;
}) {
  await requireUserId();
  const { siteId, pageId } = await params;

  let site;
  let document;
  try {
    const [siteResult, documentResult] = await Promise.all([
      api.getSite(siteId),
      api.loadDocument(pageId),
    ]);
    site = siteResult.site;
    document = documentResult.document;
  } catch {
    notFound();
  }

  if (document.siteId !== siteId) notFound();

  return (
    <div className="flex h-[calc(100vh-3rem)] flex-col">
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-gray-200 bg-white px-3 text-sm">
        <Link href={`/dashboard/sites/${siteId}/pages`} className="text-gray-500 hover:text-gray-800">
          ← Pages
        </Link>
        <span className="text-gray-300">/</span>
        <span className="font-medium">{site.name}</span>
        <span className="text-gray-300">/</span>
        <span className="font-medium">{document.title}</span>
        <span
          className={`ml-2 rounded px-1.5 py-0.5 text-xs ${
            document.status === 'PUBLISHED'
              ? 'bg-green-100 text-green-700'
              : 'bg-gray-100 text-gray-600'
          }`}
        >
          {document.status.toLowerCase()}
        </span>
      </div>
      <BuilderShell document={document} />
    </div>
  );
}