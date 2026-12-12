import { describe, expect, it, vi, afterEach } from 'vitest';
import chatHandler, { getVectorStoreId, getCacheTtlSeconds } from '../../api/chat.js';
import nutritionHandler from '../../api/nutrition.js';
import ttsGoogleHandler from '../../api/tts-google.js';

const responsesMock = vi.hoisted(() => ({
  reply: '這是知識庫測試回覆。',
  // 官方範例的引用會重複：兩筆相同 file_id+index，去重後 sources 應只剩 1 筆
  annotations: [
    { type: 'file_citation', file_id: 'file_test', filename: 'ckd-guide.pdf', index: 42 },
    { type: 'file_citation', file_id: 'file_test', filename: 'ckd-guide.pdf', index: 42 },
  ],
  status: 'completed',
  error: null,
  hang: false,
  lastParams: null,
}));

vi.mock('openai', () => ({
  default: vi.fn(function OpenAI() {
    return {
      responses: {
        create: vi.fn((params, options = {}) => new Promise((resolve, reject) => {
          responsesMock.lastParams = params;
          const abort = () => reject(new Error('Request was aborted.'));
          if (options.signal?.aborted) {
            abort();
            return;
          }
          if (responsesMock.hang) {
            options.signal?.addEventListener('abort', abort);
            return;
          }
          resolve({
            id: 'resp_test',
            status: responsesMock.status,
            error: responsesMock.error,
            output: [
              { type: 'file_search_call', id: 'fs_test', status: 'completed' },
              {
                type: 'message',
                role: 'assistant',
                content: [{
                  type: 'output_text',
                  text: responsesMock.reply,
                  annotations: responsesMock.annotations,
                }],
              },
            ],
          });
        })),
      },
    };
  }),
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  responsesMock.reply = '這是知識庫測試回覆。';
  responsesMock.annotations = [
    { type: 'file_citation', file_id: 'file_test', filename: 'ckd-guide.pdf', index: 42 },
    { type: 'file_citation', file_id: 'file_test', filename: 'ckd-guide.pdf', index: 42 },
  ];
  responsesMock.status = 'completed';
  responsesMock.error = null;
  responsesMock.hang = false;
  responsesMock.lastParams = null;
});

describe('chat API safety guards', () => {
  it('reads the vector store id from VECTOR_STORE_ID', () => {
    vi.stubEnv('VECTOR_STORE_ID', 'vs_test');

    expect(getVectorStoreId()).toBe('vs_test');
  });

  it('returns 503 when no vector store is configured', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'sk-test');

    const response = await chatHandler(new Request('https://i-nephro.vercel.app/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', origin: 'https://i-nephro.vercel.app' },
      body: JSON.stringify({ question: '腎臟病可以吃什麼水果？' }),
    }));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.error).toBe('Knowledge base unavailable');
    expect(body.reply).toContain('知識庫服務暫時無法回覆');
  });

  it('returns 503 when the configured id is not a vector store id', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'sk-test');
    vi.stubEnv('VECTOR_STORE_ID', 'asst_legacy');

    const response = await chatHandler(new Request('https://i-nephro.vercel.app/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', origin: 'https://i-nephro.vercel.app' },
      body: JSON.stringify({ question: '腎臟病可以吃什麼水果？' }),
    }));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.error).toBe('Knowledge base unavailable');
    expect(body.reply).toContain('知識庫服務暫時無法回覆');
  });

  it('keeps hot nephrology topics cached longer than one-off questions', () => {
    expect(getCacheTtlSeconds('請說明慢性腎臟病(CKD)的五個分期是什麼？')).toBe(30 * 24 * 60 * 60);
    expect(getCacheTtlSeconds('今天早餐可以吃什麼？')).toBe(24 * 60 * 60);
  });

  it('blocks red-flag symptoms before calling external services', async () => {
    const response = await chatHandler(new Request('https://inephro.vercel.app/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', origin: 'https://inephro.vercel.app' },
      body: JSON.stringify({ question: '我現在胸痛又冒冷汗，該怎麼辦？' }),
    }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get('X-Safety-Guard')).toBe('red-flag');
    expect(body.fromCache).toBe(false);
    expect(body.reply).toContain('急診');
    expect(body.reply).toContain('119');
  });

  it('allows the production hyphenated origin', async () => {
    const response = await chatHandler(new Request('https://i-nephro.vercel.app/api/chat', {
      method: 'OPTIONS',
      headers: { origin: 'https://i-nephro.vercel.app' },
    }));

    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('https://i-nephro.vercel.app');
  });

  it('rejects unsupported methods', async () => {
    const response = await chatHandler(new Request('https://inephro.vercel.app/api/chat', {
      method: 'DELETE',
      headers: { origin: 'https://inephro.vercel.app' },
    }));

    expect(response.status).toBe(405);
    expect(response.headers.get('Allow')).toBe('POST, OPTIONS');
  });

  it('rejects overlong questions', async () => {
    const response = await chatHandler(new Request('https://inephro.vercel.app/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', origin: 'https://inephro.vercel.app' },
      body: JSON.stringify({ question: 'a'.repeat(801) }),
    }));

    expect(response.status).toBe(400);
  });

  it('does not allow arbitrary vercel preview origins by default', async () => {
    const response = await chatHandler(new Request('https://inephro.vercel.app/api/chat', {
      method: 'OPTIONS',
      headers: { origin: 'https://random-project.vercel.app' },
    }));

    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('');
  });

  it('fails open when the rate limit backend is unavailable', async () => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://redis.example.com');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'token');
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new Error('Redis unavailable');
    }));

    const response = await chatHandler(new Request('https://i-nephro.vercel.app/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        origin: 'https://i-nephro.vercel.app',
        'x-forwarded-for': '203.0.113.10',
      },
      body: JSON.stringify({ question: '腎臟病可以吃什麼水果？' }),
    }));
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.error).toBe('Knowledge base unavailable');
    expect(body.reply).toContain('知識庫服務暫時無法回覆');
  });

  it('returns a displayable message when the rate limit is exceeded', async () => {
    vi.stubEnv('UPSTASH_REDIS_REST_URL', 'https://redis.example.com');
    vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', 'token');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ result: 21 }))));

    const response = await chatHandler(new Request('https://i-nephro.vercel.app/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        origin: 'https://i-nephro.vercel.app',
        'x-forwarded-for': '203.0.113.10',
      },
      body: JSON.stringify({ question: '腎臟病可以吃什麼水果？' }),
    }));
    const body = await response.json();

    expect(response.status).toBe(429);
    expect(body.reply).toContain('請求過於頻繁');
    expect(body.confidence).toBe('unavailable');
  });
});

describe('chat API smoke coverage', () => {
  const postChat = (question) => chatHandler(new Request('https://i-nephro.vercel.app/api/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      origin: 'https://i-nephro.vercel.app',
      'x-forwarded-for': '203.0.113.20',
    },
    body: JSON.stringify({ question }),
  }));

  it.each([
    ['general question', '什麼是蛋白尿？'],
    ['AKI topic', '請簡單介紹急性腎損傷(AKI)的定義與常見原因。'],
    ['CKD topic', '請說明慢性腎臟病(CKD)的五個分期是什麼？'],
    ['hemodialysis topic', '請詳細介紹血液透析（洗腎）的原理、流程、注意事項與照護重點。'],
    ['peritoneal dialysis topic', '請說明腹膜透析的原理、優缺點、操作方式與居家照護注意事項。'],
  ])('returns a knowledge-base response for %s', async (_caseName, question) => {
    vi.stubEnv('OPENAI_API_KEY', 'sk-test');
    vi.stubEnv('VECTOR_STORE_ID', 'vs_test');

    const response = await postChat(question);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.reply).toContain('此回答基於專業知識庫');
    expect(body.reply).toContain('這是知識庫測試回覆');
    expect(body.confidence).toBe('high');
    expect(body.sources).toHaveLength(1);
    expect(response.headers.get('Server-Timing')).toContain('total_ms');
  });

  it('returns 503 when the Responses API reports a non-completed status', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'sk-test');
    vi.stubEnv('VECTOR_STORE_ID', 'vs_test');
    responsesMock.status = 'failed';

    const response = await postChat('腎臟病可以吃楊桃嗎？');
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.error).toBe('Knowledge base unavailable');
    expect(body.reply).toContain('知識庫服務暫時無法回覆');
  });

  it('returns medium confidence without the knowledge-base prefix when there are no citations', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'sk-test');
    vi.stubEnv('VECTOR_STORE_ID', 'vs_test');
    responsesMock.annotations = [];

    const response = await postChat('腎臟病飲食要注意什麼調味料？');
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.confidence).toBe('medium');
    expect(body.sources).toHaveLength(0);
    expect(body.reply).toBe('這是知識庫測試回覆。');
    expect(body.reply).not.toContain('✓');
  });

  it('sends model, instructions and the vector store to the Responses API', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'sk-test');
    vi.stubEnv('VECTOR_STORE_ID', 'vs_test');

    const response = await postChat('腎臟病患者的水分攝取建議？');

    expect(response.status).toBe(200);
    const params = responsesMock.lastParams;
    expect(params.model).toBe('gpt-4o-mini');
    expect(typeof params.instructions).toBe('string');
    expect(params.instructions.length).toBeGreaterThan(0);
    expect(params.tools).toHaveLength(1);
    expect(params.tools[0].type).toBe('file_search');
    expect(params.tools[0].vector_store_ids).toEqual(['vs_test']);
  });

  it('keeps red-flag questions on the safety path', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'sk-test');
    vi.stubEnv('VECTOR_STORE_ID', 'vs_test');

    const response = await postChat('我胸痛喘不過氣');
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get('X-Safety-Guard')).toBe('red-flag');
    expect(body.confidence).toBe('safety');
    expect(body.reply).toContain('急診');
    expect(body.reply).toContain('119');
  });

  it('answers hyperkalemia questions from the knowledge base instead of the red-flag shortcut', async () => {
    // 2026-12-12 使用者決定：血鉀依 KDIGO 2024 分級處理，「高血鉀」不再一律攔截
    vi.stubEnv('OPENAI_API_KEY', 'sk-test');
    vi.stubEnv('VECTOR_STORE_ID', 'vs_test');

    const response = await postChat('高血鉀有什麼症狀？需要注意什麼？');
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get('X-Safety-Guard')).toBeNull();
    expect(body.confidence).not.toBe('safety');
    expect(responsesMock.lastParams.tools[0].type).toBe('file_search');
  });

  it('still routes potassium questions with red-flag symptoms to the safety path', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'sk-test');
    vi.stubEnv('VECTOR_STORE_ID', 'vs_test');

    const response = await postChat('高血鉀而且心悸怎麼辦？');

    expect(response.headers.get('X-Safety-Guard')).toBe('red-flag');
  });

  it('returns JSON before the platform times out when the Responses API is too slow', async () => {
    vi.useFakeTimers();
    vi.stubEnv('OPENAI_API_KEY', 'sk-test');
    vi.stubEnv('VECTOR_STORE_ID', 'vs_test');
    responsesMock.hang = true;

    const responsePromise = postChat('請說明慢性腎臟病(CKD)的五個分期是什麼？');
    await vi.advanceTimersByTimeAsync(19_000);

    const response = await responsePromise;
    const body = await response.json();

    expect(response.status).toBe(503);
    expect(body.error).toBe('Knowledge base unavailable');
    expect(body.reply).toContain('知識庫服務暫時無法回覆');
    expect(response.headers.get('Server-Timing')).toContain('api_call_ms');
  });
});

describe('TTS API guards', () => {
  it('rejects overlong text', async () => {
    const response = await ttsGoogleHandler(new Request('https://inephro.vercel.app/api/tts-google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', origin: 'https://inephro.vercel.app' },
      body: JSON.stringify({ text: 'a'.repeat(1201) }),
    }));

    expect(response.status).toBe(400);
  });
});

describe('nutrition API guards', () => {
  it('rejects unsupported methods', async () => {
    const response = await nutritionHandler(new Request('https://inephro.vercel.app/api/nutrition?q=香蕉', {
      method: 'POST',
      headers: { origin: 'https://inephro.vercel.app' },
    }));

    expect(response.status).toBe(405);
    expect(response.headers.get('Allow')).toBe('GET, OPTIONS');
  });

  it('caps limit parameter', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      foods: Array.from({ length: 30 }, (_, index) => ({
        name: `香蕉${index}`,
        category: '水果',
        potassium: 100,
        phosphorus: 10,
        sodium: 5,
      })),
      source: 'test',
      note: 'test',
    }), { status: 200 })));

    const response = await nutritionHandler(new Request('https://inephro.vercel.app/api/nutrition?q=香蕉&limit=9999', {
      method: 'GET',
      headers: { origin: 'https://inephro.vercel.app' },
    }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.results).toHaveLength(20);
  });
});
