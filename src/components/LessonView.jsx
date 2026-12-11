import React, { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import Icon from './Icon';
import { parseMessage } from '../utils/parseMessage';
import { getMessageVariant, getVariantLabel } from '../utils/messageVariant';

// 講解頁：重點整理直接排在內容區，醫師在旁邊（上方）逐段講解。沒有彈窗、沒有遮罩。
function LessonView({ topic, step, playing, done, onGoTo, onClose, detail, onSpeakDetail, onAsk, isSending }) {
  const [detailOpen, setDetailOpen] = useState(false);

  const ready = detail?.status === 'ready';
  const parsed = ready ? parseMessage(detail.reply) : { content: '', suggestions: [] };
  const variant = ready ? getMessageVariant(detail) : 'standard';
  const variantLabel = getVariantLabel(variant);
  // 就醫提醒／服務不可用的訊息不收合，直接顯示
  const showDetail = ready && (detailOpen || variant !== 'standard');

  return (
    <div className="page lesson">
      <button type="button" className="back-link" onClick={onClose}>
        <Icon name="back" />
        <span>回衛教主題</span>
      </button>

      <div className="page-head">
        {topic.label && <span className="tag">{topic.label}</span>}
        <h1>{topic.title}</h1>
        <p className="lead">{topic.subtitle}</p>
      </div>

      <section className="section" aria-labelledby="lesson-steps">
        <h2 id="lesson-steps">重點整理</h2>
        <ol className="step-list">
          {topic.steps.map((item, index) => {
            const isCurrent = index === step && !done;
            const isDone = done || index < step;
            return (
              <li key={item.title}>
                <button
                  type="button"
                  className={`step-card ${isCurrent ? 'is-current' : ''}`}
                  aria-current={isCurrent ? 'step' : undefined}
                  onClick={() => onGoTo(index)}
                >
                  <span className={`step-number ${isDone && !isCurrent ? 'is-done' : ''}`}>{index + 1}</span>
                  <span className="step-body">
                    <span className="step-title-row">
                      <span className="step-title">{item.title}</span>
                      {isCurrent && <span className="badge">{playing ? '講解中' : '已暫停'}</span>}
                      {isDone && !isCurrent && <span className="step-done">已講解</span>}
                    </span>
                    <span className="step-text">{item.text}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </section>

      <section className="section" aria-labelledby="lesson-detail">
        <h2 id="lesson-detail">完整文字說明</h2>
        {!ready && (
          <p className="detail-loading">
            正在查詢知識庫...
            <span className="thinking-animation">
              <span className="dot"></span>
              <span className="dot"></span>
              <span className="dot"></span>
            </span>
          </p>
        )}
        {ready && variant === 'standard' && (
          <button
            type="button"
            className="outline-button"
            aria-expanded={detailOpen}
            aria-controls="lesson-detail-body"
            onClick={() => setDetailOpen(open => !open)}
          >
            <span>{detailOpen ? '收合完整文字說明' : '展開完整文字說明'}</span>
            <Icon name="chevron" className={detailOpen ? 'is-flipped' : ''} />
          </button>
        )}
        {showDetail && (
          <div id="lesson-detail-body" className={`message doctor detail-body ${variant !== 'standard' ? `message-${variant}` : ''}`}>
            <div className="markdown-content">
              {variantLabel && <div className="message-status-label">{variantLabel}</div>}
              <ReactMarkdown>{parsed.content}</ReactMarkdown>
            </div>
            <button type="button" className="outline-button" onClick={onSpeakDetail}>
              <Icon name="play" />
              <span>請醫師唸完整說明</span>
            </button>
          </div>
        )}
      </section>

      {ready && variant === 'standard' && parsed.suggestions.length > 0 && (
        <section className="section" aria-labelledby="lesson-next">
          <h2 id="lesson-next">接著問</h2>
          <div className="chip-row">
            {parsed.suggestions.map((question, index) => (
              <button key={index} type="button" className="chip" onClick={() => onAsk(question)} disabled={isSending}>
                {question}
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default LessonView;
