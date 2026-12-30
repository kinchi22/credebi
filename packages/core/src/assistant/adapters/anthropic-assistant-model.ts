import Anthropic, { APIConnectionTimeoutError, APIError, APIUserAbortError } from '@anthropic-ai/sdk';
import { domainError, err, modelAnswerSchema, ok } from '@repo/contracts';
import { describeError } from '../../logging/domain/describe-error';
import { type Logger } from '../../logging/ports/logger';
import { MODEL_TOOLS, modelRecords, SYSTEM_PROMPT } from '../domain/model-prompt';
import { type ModelRequest, type RefusedAnswer } from '../domain/model-request';
import { type AssistantModel } from '../ports/assistant-model';

export type AnthropicAssistantModelOptions = {
  readonly apiKey: string;
  readonly logger: Logger;
  readonly fetch?: typeof fetch;
  readonly timeoutMs?: number;
};

const API_URL = 'https://api.anthropic.com';
const MODEL = 'claude-haiku-5-5';
const MAX_TOKENS = 8000;
const TIMEOUT_MS = 20_000;
const RETRIES = 1;
const UNANSWERED = 'The model could not answer.';

export const ANTHROPIC_ASSISTANT = { model: MODEL, maxTokens: MAX_TOKENS, attempts: RETRIES + 1 } as const;

const SPENT_MESSAGE = /credit balance is too low|reached your specified (?:workspace )?API usage limits/iu;

type Failure = 'key_refused' | 'credit_spent' | 'rate_limited' | 'timeout' | 'provider_error';

function isSpent({ status, errorCode, message }: APIError): boolean {
  if (status === 402 || errorCode === 'enforced_spend_limit_reached') return true;
  return status === 400 && SPENT_MESSAGE.test(message);
}

const apiErrorOf = (error: unknown): APIError | undefined =>
  error instanceof APIError ? (error as APIError) : undefined;

function failureOf(error: unknown): Failure {
  if (error instanceof APIUserAbortError || error instanceof APIConnectionTimeoutError) return 'timeout';
  const answer = apiErrorOf(error);
  if (answer === undefined) return 'provider_error';
  if (answer.status === 401 || answer.status === 403) return 'key_refused';
  if (isSpent(answer)) return 'credit_spent';
  return answer.status === 429 ? 'rate_limited' : 'provider_error';
}

function outcomeOf(stopReason: string | null, matches: boolean): string {
  if (stopReason === 'max_tokens') return 'cut_off';
  if (stopReason === 'refusal') return 'refused';
  return matches ? 'answered' : 'schema_mismatch';
}

function contentOf({ content }: Anthropic.Message): readonly object[] {
  return content.flatMap((block): object[] => {
    if (block.type === 'text') return [{ type: block.type, text: block.text }];
    return block.type === 'tool_use' ? [{ type: block.type, name: block.name, input: block.input }] : [];
  });
}

export const anthropicRequestOf = (
  request: ModelRequest,
  refused: readonly RefusedAnswer[],
): Anthropic.MessageCreateParamsNonStreaming => ({
  model: MODEL,
  max_tokens: MAX_TOKENS,
  output_config: { effort: 'low' },
  system: SYSTEM_PROMPT,
  tools: MODEL_TOOLS.map((tool) => ({ ...tool })),
  messages: [{ role: 'user', content: modelRecords(request, refused).map((text) => ({ type: 'text', text })) }],
});

export function createAnthropicAssistantModel({
  apiKey,
  logger,
  fetch,
  timeoutMs = TIMEOUT_MS,
}: AnthropicAssistantModelOptions): AssistantModel {
  const client = new Anthropic({
    apiKey,
    authToken: null,
    baseURL: API_URL,
    maxRetries: RETRIES,
    timeout: timeoutMs,
    logLevel: 'off',
    ...(fetch === undefined ? {} : { fetch }),
  });

  const logFailure = (error: unknown, durationMs: number): void => {
    const outcome = failureOf(error);
    const answer = apiErrorOf(error);
    const fields = {
      model: MODEL,
      outcome,
      durationMs,
      errorName: error instanceof Error ? error.name : typeof error,
      errorCode: describeError(error).code,
      status: answer?.status,
      errorType: answer?.type ?? undefined,
    };
    if (outcome === 'key_refused' || outcome === 'credit_spent') {
      logger.error({ event: `assistant.${outcome}`, ...fields }, 'Claude refused the Assistant.');
    } else {
      logger.warn({ event: 'assistant.model_failed', ...fields }, 'Claude did not answer.');
    }
  };

  const logAnswer = (outcome: string, { usage }: Anthropic.Message, durationMs: number): void => {
    const fields = {
      model: MODEL,
      outcome,
      inputTokens: usage.input_tokens,
      outputTokens: usage.output_tokens,
      durationMs,
    };
    if (outcome === 'answered') {
      logger.info({ event: 'assistant.model_called', ...fields }, 'Claude answered.');
    } else {
      logger.warn({ event: 'assistant.model_failed', ...fields }, 'Claude gave no usable answer.');
    }
  };

  return {
    answer: async (request, refused, signal) => {
      const startedAt = performance.now();
      const elapsed = (): number => Math.round(performance.now() - startedAt);
      try {
        const message = await client.messages.create(
          anthropicRequestOf(request, refused),
          { signal },
        );
        const answer = { stop_reason: message.stop_reason, content: contentOf(message) };
        logAnswer(outcomeOf(message.stop_reason, modelAnswerSchema.safeParse(answer).success), message, elapsed());
        return ok(answer);
      } catch (error) {
        logFailure(error, elapsed());
        return err(domainError('DEPENDENCY_UNAVAILABLE', UNANSWERED));
      }
    },
  };
}
