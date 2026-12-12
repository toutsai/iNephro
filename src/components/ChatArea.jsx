import React, { useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import { parseMessage } from '../utils/parseMessage';
import { getMessageVariant, getVariantLabel } from '../utils/messageVariant';

// 對話串（提問列在 AskBar）。
function ChatArea({
  messages,
  onAsk,
  isDoctorSpeaking,
  revealedIndex = -1,
  currentSpeechText = '',
  isSending = false,
  ktvEnabled = true,
}) {
  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, revealedIndex]);

  // 判斷是否為最後一則醫師訊息（用於 KTV 字幕）
  const lastDoctorIdx = (() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'doctor' && !messages[i].isThinking) return i;
    }
    return -1;
  })();

  return (
    <div className="chat-thread">
      {messages.map((msg, index) => {
        const { content, suggestions } = parseMessage(msg.text);
        const variant = getMessageVariant(msg);
        const variantLabel = getVariantLabel(variant);
        const suppressSuggestions = variant !== 'standard';

        // KTV 字幕：最後一則醫師訊息 + 正在唸這則訊息時，逐字顯示
        const isKTV = ktvEnabled && isDoctorSpeaking && index === lastDoctorIdx && revealedIndex >= 0 && currentSpeechText;
        let displayContent = content;
        if (isKTV && revealedIndex < currentSpeechText.length) {
          // 取已顯示的部分文字（保留 markdown 格式）
          displayContent = currentSpeechText.substring(0, revealedIndex);
        }

        return (
          <div key={index} className={`message-wrapper ${msg.role}`}>
            {msg.image && (
              <div className="message-image-container">
                <img
                  src={msg.image}
                  alt="衛教圖"
                  className="chat-image"
                  onError={(e) => {
                    e.target.style.display = 'none';
                    e.target.parentElement.style.display = 'none';
                  }}
                />
              </div>
            )}
            <div className={`message ${msg.role} ${isKTV ? 'ktv-active' : ''} ${variant !== 'standard' ? `message-${variant}` : ''}`}>
              <div className="markdown-content">
                {variantLabel && !msg.isThinking && (
                  <div className="message-status-label">{variantLabel}</div>
                )}
                {msg.isThinking ? (
                  <>
                    {content.replace(/^🔍\s*/, '')}
                    <span className="thinking-animation">
                      <span className="dot"></span>
                      <span className="dot"></span>
                      <span className="dot"></span>
                    </span>
                  </>
                ) : (
                  <ReactMarkdown>{displayContent}</ReactMarkdown>
                )}
                {isKTV && <span className="ktv-cursor" aria-hidden="true">|</span>}
              </div>
            </div>
            {msg.role === 'doctor' && suggestions.length > 0 && !isKTV && !suppressSuggestions && (
              <div className="suggestion-chips">
                {suggestions.map((s, i) => (
                  <button key={i} type="button" className="chip" onClick={() => onAsk(s)} disabled={isSending}>{s}</button>
                ))}
              </div>
            )}
          </div>
        );
      })}
      <div ref={messagesEndRef} />
    </div>
  );
}

export default ChatArea;
