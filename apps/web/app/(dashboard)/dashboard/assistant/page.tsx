import { requireUserId } from '@/lib/auth/session';
import { api } from '@/lib/api/server';
import { AssistantClient } from './AssistantClient';

export const dynamic = 'force-dynamic';

export default async function AssistantPage() {
  await requireUserId();
  const { conversations } = await api.listConversations();

  // Load the first conversation server-side so the client never has to fetch
  // initial state inside an effect.
  let activeId: string | null = null;
  let initialMessages: Awaited<ReturnType<typeof api.getConversation>>['conversation']['messages'] = [];

  if (conversations.length > 0) {
    try {
      const { conversation } = await api.getConversation(conversations[0].id);
      activeId = conversation.id;
      initialMessages = conversation.messages;
    } catch {
      // conversation vanished between calls — start empty
    }
  }

  return (
    <AssistantClient
      initialConversations={conversations}
      initialActiveId={activeId}
      initialMessages={initialMessages}
    />
  );
}