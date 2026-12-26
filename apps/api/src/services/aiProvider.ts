import { env } from '../config/env';

export interface AiCompletionResult {
  text: string;
  provider: 'gemini' | 'groq' | 'deterministic';
  model: string;
  latencyMs: number;
  usedFallback: boolean;
}

export interface AiProviderClient {
  generateText(params: {
    systemPrompt: string;
    userPrompt: string;
    maxTokens?: number;
    temperature?: number;
    timeoutMs?: number;
    task: string;
  }): Promise<AiCompletionResult | null>;
}

let aiFailureCount = 0;
let lastAiFailureAt: string | null = null;

export function getAiDiagnostics() {
  const active = resolveProvider();
  return {
    configuredMode: env.AI_PROVIDER,
    activeProvider: active ?? 'deterministic-fallback',
    geminiConfigured: Boolean(env.GEMINI_API_KEY),
    groqConfigured: Boolean(env.GROQ_API_KEY),
    model:
      active === 'gemini'
        ? env.GEMINI_MODEL
        : active === 'groq'
        ? env.GROQ_MODEL
        : 'rule-based',
    failureCount: aiFailureCount,
    lastFailureAt: lastAiFailureAt,
  };
}

function resolveProvider(): 'gemini' | 'groq' | null {
  if (env.AI_PROVIDER === 'fallback') return null;
  if (env.AI_PROVIDER === 'gemini') {
    return env.GEMINI_API_KEY ? 'gemini' : null;
  }
  if (env.AI_PROVIDER === 'groq') {
    return env.GROQ_API_KEY ? 'groq' : null;
  }
  // auto
  if (env.GEMINI_API_KEY) return 'gemini';
  if (env.GROQ_API_KEY) return 'groq';
  return null;
}

export function createAiProviderClient(
  fetchImpl: typeof fetch = globalThis.fetch
): AiProviderClient {
  return {
    async generateText({
      systemPrompt,
      userPrompt,
      maxTokens = 160,
      temperature = 0.4,
      timeoutMs = 4000,
      task,
    }): Promise<AiCompletionResult | null> {
      const provider = resolveProvider();
      if (!provider) {
        return null;
      }

      const start = Date.now();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);

      try {
        if (provider === 'gemini') {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
            env.GEMINI_MODEL
          )}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY!)}`;

          const res = await fetchImpl(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
              generationConfig: {
                temperature,
                maxOutputTokens: maxTokens,
              },
            }),
          });

          if (!res.ok) {
            throw new Error(`Gemini API HTTP ${res.status}`);
          }

          const data = (await res.json()) as {
            candidates?: Array<{
              content?: { parts?: Array<{ text?: string }> };
            }>;
          };
          const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
          if (!text) {
            throw new Error('Empty Gemini response');
          }

          const latencyMs = Date.now() - start;
          console.log(
            JSON.stringify({
              level: 'info',
              component: 'ai-usage',
              task,
              provider: 'gemini',
              model: env.GEMINI_MODEL,
              latencyMs,
            })
          );

          return {
            text,
            provider: 'gemini',
            model: env.GEMINI_MODEL,
            latencyMs,
            usedFallback: false,
          };
        }

        // Groq (OpenAI-compatible)
        const res = await fetchImpl('https://api.groq.com/openai/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${env.GROQ_API_KEY!}`,
          },
          signal: controller.signal,
          body: JSON.stringify({
            model: env.GROQ_MODEL,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt },
            ],
            temperature,
            max_tokens: maxTokens,
          }),
        });

        if (!res.ok) {
          throw new Error(`Groq API HTTP ${res.status}`);
        }

        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = data.choices?.[0]?.message?.content?.trim();
        if (!text) {
          throw new Error('Empty Groq response');
        }

        const latencyMs = Date.now() - start;
        console.log(
          JSON.stringify({
            level: 'info',
            component: 'ai-usage',
            task,
            provider: 'groq',
            model: env.GROQ_MODEL,
            latencyMs,
          })
        );

        return {
          text,
          provider: 'groq',
          model: env.GROQ_MODEL,
          latencyMs,
          usedFallback: false,
        };
      } catch (err) {
        aiFailureCount += 1;
        lastAiFailureAt = new Date().toISOString();
        console.error(
          JSON.stringify({
            level: 'warn',
            component: 'ai-usage',
            task,
            provider,
            msg: 'AI provider call failed; falling back to deterministic logic',
            error: err instanceof Error ? err.message : String(err),
          })
        );
        return null;
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

export const defaultAiProvider = createAiProviderClient();
