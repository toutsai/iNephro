import { useState, useEffect } from 'react';

const INITIAL_MESSAGE = {
  role: 'doctor',
  text: '您好！請點選下方主題，或直接問我腎臟相關問題。\n\n⚠️ 本系統為衛教輔助工具，非醫療診斷服務。所有資訊僅供參考，請遵循您的主治醫師建議。',
};

const NON_CACHEABLE_CONFIDENCE = new Set(['safety', 'unavailable']);
const KNOWLEDGE_UNAVAILABLE_MESSAGE = '目前知識庫服務暫時無法回覆，請稍後再試。若有急迫症狀，請立即聯絡主治醫師、前往急診，或撥打 119。';
const RATE_LIMIT_MESSAGE = '請求過於頻繁，請稍後再試。若有急迫症狀，請立即聯絡主治醫師、前往急診，或撥打 119。';

export function getChatErrorMessage(error) {
  if (error?.message === 'TIMEOUT') {
    return '⏱️ 系統處理時間過長，請稍後再試。您也可以嘗試簡化問題內容。';
  }

  if (error?.message?.includes('HTTP 429') || error?.message?.includes('請求過於頻繁') || error?.status === 429) {
    return RATE_LIMIT_MESSAGE;
  }

  if (error?.message?.includes('network') || error?.message?.includes('fetch')) {
    return '網路連線錯誤，請檢查您的網路連線。';
  }

  return KNOWLEDGE_UNAVAILABLE_MESSAGE;
}

const CACHE_KEY_PREFIX = 'inephro_cache_';
const CACHE_EXPIRY = 24 * 60 * 60 * 1000; // 24小時過期

const getCacheKey = (prompt) => CACHE_KEY_PREFIX + btoa(encodeURIComponent(prompt));

// 取得回答：localStorage 快取 → 雲端 Edge Function（快取 + AI）。
// 成功回傳 { reply, confidence }；失敗丟出錯誤（由呼叫端轉成安全訊息）。不動對話訊息、不朗讀。
async function fetchAnswer(userPrompt) {
  // === 第一層快取：localStorage（最快，0ms）===
  const cacheKey = getCacheKey(userPrompt);
  try {
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
      const { reply, timestamp, confidence } = JSON.parse(cached);
      const age = Date.now() - timestamp;

      if (NON_CACHEABLE_CONFIDENCE.has(confidence)) {
        localStorage.removeItem(cacheKey);
      } else if (age < CACHE_EXPIRY) {
        console.log('⚡ localStorage 快取命中（0ms）');
        return { reply, confidence };
      } else {
        localStorage.removeItem(cacheKey);
      }
    }
  } catch (e) {
    console.warn('讀取 localStorage 快取失敗:', e);
  }

  // === 第二層：雲端 Edge Function（快取 + AI）===
  console.log('🌐 調用 Edge Function（雲端快取 + AI）');
  const startTime = Date.now();

  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      question: userPrompt
    })
  });

  if (!response.ok) {
    // 檢查回應是否為 JSON 格式
    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      const errorData = await response.json();
      if (errorData.reply) {
        // 後端給的安全／不可用訊息：照原文顯示，不進快取
        return {
          reply: errorData.reply,
          confidence: errorData.confidence || 'unavailable',
        };
      }
      throw new Error(`HTTP ${response.status}: ${errorData.error || 'Request failed'}`);
    }
    // HTML 錯誤頁面（如 504 Gateway Timeout）
    if (response.status === 504) {
      throw new Error('TIMEOUT');
    }
    throw new Error(`HTTP ${response.status}`);
  }

  const data = await response.json();
  const responseTime = Date.now() - startTime;

  if (data.fromCache) {
    console.log(`✅ 雲端快取命中！(${responseTime}ms, 快取年齡: ${data.cacheAge}秒)`);
  } else {
    console.log(`✅ API 調用成功 (${responseTime}ms)`);
  }

  const { reply, confidence } = data;

  // 安全警示與服務不可用訊息不進本機快取，避免錯誤情境被重播。
  if (typeof reply === 'string' && reply && !NON_CACHEABLE_CONFIDENCE.has(confidence)) {
    try {
      localStorage.setItem(cacheKey, JSON.stringify({
        reply,
        confidence,
        timestamp: Date.now()
      }));
    } catch (e) {
      console.warn('localStorage 存儲失敗:', e);
    }
  }

  return { reply, confidence };
}

// 給「講解頁的完整文字說明」用：只取回答，不加入對話、不朗讀。失敗時回安全訊息。
export async function requestAnswer(userPrompt) {
  try {
    return await fetchAnswer(userPrompt);
  } catch (error) {
    console.error('AI 呼叫錯誤:', error);
    return { reply: getChatErrorMessage(error), confidence: 'unavailable' };
  }
}

export function useChat(speak, onSendCallback) {
  const [messages, setMessages] = useState(() => {
    try {
      const saved = sessionStorage.getItem('inephro_messages');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.filter(msg => !msg.isThinking);
        }
      }
    } catch (e) {
      console.warn('讀取對話記錄失敗:', e);
    }
    return [INITIAL_MESSAGE];
  });
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);

  // 對話持久化：儲存到 sessionStorage
  useEffect(() => {
    try {
      const toSave = messages.filter(msg => !msg.isThinking);
      sessionStorage.setItem('inephro_messages', JSON.stringify(toSave));
    } catch (e) {
      console.warn('儲存對話記錄失敗:', e);
    }
  }, [messages]);

  const callAI = async (userPrompt) => {
    setIsSending(true);

    // 移除思考提示（在實際回應前）
    const removeThinkingMessage = () => {
      setMessages(prev => prev.filter(msg => !msg.isThinking));
    };

    try {
      const { reply, confidence } = await fetchAnswer(userPrompt);
      removeThinkingMessage();
      setMessages(prev => [...prev, { role: 'doctor', text: reply, confidence }]);
      speak(reply);
    } catch (error) {
      console.error('AI 呼叫錯誤:', error);
      removeThinkingMessage();

      const errorMessage = getChatErrorMessage(error);

      setMessages(prev => [...prev, {
        role: 'doctor',
        text: errorMessage,
        confidence: 'unavailable',
      }]);
      speak(errorMessage);
    } finally {
      setIsSending(false);
    }
  };

  const handleSend = (text = null) => {
    if (isSending) return;

    const question = text || input;
    if (!question.trim()) return;

    setMessages(prev => [...prev, { role: 'patient', text: question }]);
    setInput('');
    if (onSendCallback) onSendCallback();

    // 顯示「思考中」訊息
    setMessages(prev => [...prev, { role: 'doctor', text: '🔍 正在查詢知識庫...', isThinking: true }]);

    // 直接調用 AI，在 callAI 內部會移除思考提示
    callAI(question);
  };

  const clearMessages = () => {
    setMessages([INITIAL_MESSAGE]);
    sessionStorage.removeItem('inephro_messages');
  };

  return {
    messages,
    setMessages,
    input,
    setInput,
    callAI,
    handleSend,
    clearMessages,
    isSending,
  };
}
