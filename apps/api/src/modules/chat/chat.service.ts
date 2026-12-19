/**
 * Assistant service: conversation persistence + the tool-use agent loop.
 *
 * Loop: user message -> Claude with tools -> if tool_use, execute and feed the
 * result back -> repeat (bounded) -> persist the final assistant message.
 */
import type { PrismaClient } from '@prisma/client';
import { badRequest, notFound } from '../../core/errors';
import { executeTool, TOOL_DEFINITIONS } from './tools';
import {
  createAnthropicClient,
  createMockClient,
  type ChatClient,
  type ChatStreamEvent,
} from './anthropic';

const MAX_TOOL_ROUNDS = 6;
const HISTORY_LIMIT = 20;

export class ChatService {
  private client: ChatClient;

  constructor(
    private readonly prisma: PrismaClient,
    client?: ChatClient
  ) {
    this.client = client ?? createAnthropicClient({} as never) ?? createMockClient();
  }

  /** Health probe: true when a real Anthropic client is configured. */
  isLive(): boolean {
    return !(this.client as unknown as { __mock?: boolean }).__mock;
  }

  /** Advertised model id (or null in mock mode). */
  model(): string | null {
    return this.isLive() ? (process.env.ANTHROPIC_MODEL ?? null) : null;
  }

  async listConversations(userId: string) {
    return this.prisma.conversation.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        title: true,
        siteId: true,
        updatedAt: true,
        _count: { select: { messages: true } },
      },
    });
  }

  async createConversation(userId: string, siteId?: string) {
    if (siteId) {
      const site = await this.prisma.site.findFirst({
        where: { id: siteId, userId },
        select: { id: true },
      });
      if (!site) throw notFound('Site not found');
    }
    return this.prisma.conversation.create({
      data: { userId, siteId: siteId ?? null },
      select: { id: true, title: true, siteId: true, createdAt: true },
    });
  }

  async getConversation(userId: string, conversationId: string) {
    const conversation = await this.prisma.conversation.findFirst({
      where: { id: conversationId, userId },
      select: {
        id: true,
        title: true,
        siteId: true,
        createdAt: true,
        messages: {
          orderBy: { createdAt: 'asc' },
          select: { id: true, role: true, content: true, toolCalls: true, createdAt: true },
        },
      },
    });
    if (!conversation) throw notFound('Conversation not found');
    return conversation;
  }

  async deleteConversation(userId: string, conversationId: string) {
    const conversation = await this.prisma.conversation.findFirst({
      where: { id: conversationId, userId },
      select: { id: true },
    });
    if (!conversation) throw notFound('Conversation not found');
    await this.prisma.conversation.delete({ where: { id: conversation.id } });
    return { success: true };
  }

  /** Send a user message and stream the assistant reply over `onEvent`. */
  async sendMessage(
    userId: string,
    conversationId: string,
    content: string,
    onEvent: (event: ChatStreamEvent) => void
  ) {
    if (!content?.trim()) throw badRequest('message content is required');

    const conversation = await this.prisma.conversation.findFirst({
      where: { id: conversationId, userId },
      select: { id: true, siteId: true, title: true },
    });
    if (!conversation) throw notFound('Conversation not found');

    await this.prisma.message.create({
      data: { conversationId, role: 'user', content },
    });

    const history = await this.prisma.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'desc' },
      take: HISTORY_LIMIT,
      select: { role: true, content: true },
    });
    history.reverse();

    const system = await this.buildSystemPrompt(userId, conversation.siteId);

    const messages: unknown[] = history.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    const toolLog: { name: string; input: unknown; result: unknown }[] = [];
    let finalText = '';

    for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
      const turn = await this.client.streamTurn({
        system,
        messages,
        tools: TOOL_DEFINITIONS as unknown as unknown[],
        onEvent,
      });

      finalText = turn.text;

      if (turn.stopReason !== 'tool_use' || turn.toolCalls.length === 0) break;

      // Feed tool results back. Anthropic expects the assistant turn (with its
      // tool_use blocks) followed by a user turn of tool_result blocks.
      messages.push({ role: 'assistant', content: turn.text || ' ' });
      const toolResults: unknown[] = [];
      for (const call of turn.toolCalls) {
        let result: unknown;
        try {
          result = await executeTool({ prisma: this.prisma, userId }, call.name, call.input);
        } catch (error) {
          result = {
            error: error instanceof Error ? error.message : 'tool execution failed',
          };
        }
        toolLog.push({ name: call.name, input: call.input, result });
        toolResults.push({
          type: 'tool_result',
          tool_use_id: (call as { id?: string }).id ?? call.name,
          content: JSON.stringify(result).slice(0, 8000),
        });
      }
      messages.push({ role: 'user', content: toolResults });
    }

    const assistant = await this.prisma.message.create({
      data: {
        conversationId,
        role: 'assistant',
        content: finalText,
        toolCalls: toolLog.length ? (toolLog as object) : undefined,
      },
      select: { id: true, content: true },
    });

    // first user message names the conversation
    if (conversation.title === 'New chat') {
      await this.prisma.conversation.update({
        where: { id: conversationId },
        data: { title: content.trim().slice(0, 60) },
      });
    }

    onEvent({ type: 'message_stop' });
    return assistant;
  }

  private async buildSystemPrompt(userId: string, siteId: string | null): Promise<string> {
    const sites = await this.prisma.site.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        slug: true,
        _count: { select: { pages: true } },
      },
    });

    const siteLines = sites
      .map((s) => `- ${s.name} (slug: ${s.slug}, id: ${s.id}, ${s._count.pages} pages)`)
      .join('\n');

    return [
      'You are the Pagewright assistant, embedded in a visual website builder.',
      'You help the user understand and edit their sites and pages using the',
      'provided tools. Rules:',
      '- Only reference data returned by your tools; never invent ids or slugs.',
      '- Before creating or publishing anything, briefly confirm the plan.',
      '- Keep replies concise and concrete; prefer bullet points over prose.',
      siteId
        ? `This conversation is scoped to site id ${siteId}; prefer it for lookups.`
        : 'Ask which site the user means when their request is ambiguous.',
      '',
      'The user\'s sites:',
      siteLines || '(no sites yet)',
    ].join('\n');
  }
}