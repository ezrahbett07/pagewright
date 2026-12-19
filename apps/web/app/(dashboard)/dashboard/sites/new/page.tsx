import { createSite } from '../../sites/sites-actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function NewSitePage() {
  return (
    <div className="mx-auto max-w-lg space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">New site</h1>
        <p className="text-sm text-gray-500">
          Sites hold your pages, media, and settings.
        </p>
      </div>

      <form action={createSite} className="space-y-4">
        <div className="space-y-1">
          <label htmlFor="name" className="text-sm font-medium">
            Site name
          </label>
          <Input id="name" name="name" required maxLength={80} placeholder="My First Site" />
        </div>
        <div className="space-y-1">
          <label htmlFor="slug" className="text-sm font-medium">
            Slug <span className="text-gray-400">(optional — auto-generated)</span>
          </label>
          <Input id="slug" name="slug" maxLength={80} placeholder="my-first-site" />
        </div>
        <div className="space-y-1">
          <label htmlFor="description" className="text-sm font-medium">
            Description <span className="text-gray-400">(optional)</span>
          </label>
          <Input id="description" name="description" maxLength={280} />
        </div>
        <Button type="submit">Create site</Button>
      </form>
    </div>
  );
}