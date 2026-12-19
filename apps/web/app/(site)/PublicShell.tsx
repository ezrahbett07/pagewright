import Link from 'next/link';

interface PublicShellProps {
  siteSlug: string;
  pageTitle: string;
  siteSettings: {
    globalColors?: Record<string, string>;
    globalTypography?: Record<string, string>;
  };
  children: React.ReactNode;
}

// NOTE: the root layout already owns <html>/<body> — this must render a
// subtree only (nested html tags crash the React render).
export function PublicShell({
  siteSlug,
  pageTitle,
  siteSettings,
  children,
}: PublicShellProps) {
  const colors = siteSettings.globalColors ?? {};
  const typography = siteSettings.globalTypography ?? {};

  return (
    <div
      style={{
        minHeight: '100vh',
        background: colors.background ?? '#ffffff',
        color: colors.text ?? '#111827',
        fontFamily: typography.bodyFont ?? 'Inter, system-ui, sans-serif',
      }}
    >
      {children}
      <footer
        style={{
          borderTop: `1px solid ${colors.border ?? '#E5E7EB'}`,
          marginTop: 48,
          padding: '16px 20px',
          fontSize: 13,
          color: colors.muted ?? '#6B7280',
        }}
      >
        {pageTitle} · built with{' '}
        <Link href="/" style={{ color: colors.primary ?? '#3B82F6' }}>
          Pagewright
        </Link>{' '}
        <span style={{ opacity: 0.6 }}>({siteSlug})</span>
      </footer>
    </div>
  );
}