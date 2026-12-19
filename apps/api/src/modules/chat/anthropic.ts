/**
 * Anthropic client wrapper.
 *
 * The client is injectable so tests (and key-less local runs) can substitute a
 * mock without touching the real SDK.
 */
import Anthropic from '@anthropic-ai/sdk';
import type { ApiConfig } from '../../config';

export const DEFAULT_MODEL = 'claude-sonnet-4-5-20250929';

export interface ChatStreamEvent {
  type: 'text' | 'tool_use' | 'message_stop';
  text?: string;
  toolName?: string;
  toolInput?: unknown;
  toolUseId?: string;
}

export interface ChatTurnResult {
  text: string;
  toolCalls: { name: string; input: unknown; result: unknown }[];
  stopReason: string | null;
}

export interface ChatClient {
  streamTurn(params: {
    system: string;
    messages: unknown[];
    tools: unknown[];
    onEvent: (event: ChatStreamEvent) => void;
  }): Promise<ChatTurnResult>;
}

export function createAnthropicClient(config: ApiConfig): ChatClient | null {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;

  const client = new Anthropic({ apiKey });
  const model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;

  return {
    async streamTurn({ system, messages, tools, onEvent }) {
      const toolCalls: ChatTurnResult['toolCalls'] = [];
      let text = '';
      let stopReason: string | null = null;

      const stream = client.messages.stream({
        model,
        max_tokens: 4096,
        system,
        messages: messages as Anthropic.MessageParam[],
        tools: tools as Anthropic.Tool[],
      });

      stream.on('text', (delta) => {
        text += delta;
        onEvent({ type: 'text', text: delta });
      });

      const final = await stream.finalMessage();

      for (const block of final.content) {
        if (block.type === 'tool_use') {
          onEvent({
            type: 'tool_use',
            toolName: block.name,
            toolInput: block.input,
            toolUseId: block.id,
          });
          toolCalls.push({ name: block.name, input: block.input, result: null });
        }
      }

      stopReason = final.stop_reason ?? null;
      onEvent({ type: 'message_stop' });
      return { text, toolCalls, stopReason };
    },
  };
}

/** Deterministic mock for tests and key-less local runs. */
export function createMockClient(reply = 'Mock assistant reply.'): ChatClient {
  const client: ChatClient & { __mock: true } = {
    __mock: true,
    async streamTurn({ onEvent }) {
      const chunks = reply.match(/.{1,12}(\s|$)/g) ?? [reply];
      for (const chunk of chunks) {
        onEvent({ type: 'text', text: chunk });
      }
      onEvent({ type: 'message_stop' });
      return { text: reply, toolCalls: [], stopReason: 'end_turn' };
    },
  };
  return client;
}