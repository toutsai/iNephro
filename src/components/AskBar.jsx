import React from 'react';
import Icon from './Icon';

// 提問列：語音鈕＋輸入框＋送出。首頁、對話、講解頁共用。
function AskBar({
  id = 'ask-input',
  className = '',
  input,
  setInput,
  onSend,
  onVoiceInput,
  isRecording = false,
  isSending = false,
}) {
  const placeholder = isSending
    ? '正在查詢知識庫...'
    : (isRecording ? '聆聽中...' : '用講ㄟ也會通，打字輸入也可以');

  return (
    <form
      className={`askbar ${className}`.trim()}
      onSubmit={(e) => { e.preventDefault(); onSend(); }}
    >
      <button
        type="button"
        className={`askbar-mic ${isRecording ? 'recording' : ''}`}
        onClick={onVoiceInput}
        disabled={isSending}
        aria-pressed={isRecording}
        aria-label={isRecording ? '停止語音輸入' : '語音輸入'}
      >
        <Icon name="mic" />
      </button>
      <label className="sr-only" htmlFor={id}>輸入您的問題</label>
      <input
        id={id}
        className="askbar-input"
        type="text"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          // 注音／倉頡選字中按 Enter 只是確認選字，不送出
          if (e.key === 'Enter' && (e.nativeEvent.isComposing || e.keyCode === 229)) e.preventDefault();
        }}
        placeholder={placeholder}
        readOnly={isSending}
        aria-busy={isSending}
        autoComplete="off"
        enterKeyHint="send"
      />
      <button type="submit" className="askbar-send" disabled={isSending}>
        <span className="askbar-send-label">{isSending ? '查詢中' : '送出'}</span>
        <Icon name="send" />
      </button>
    </form>
  );
}

export default AskBar;
