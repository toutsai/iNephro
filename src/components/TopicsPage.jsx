import React from 'react';
import { KEYWORD_POOL } from '../constants/topics';
import TopicCards from './TopicCards';

// 衛教主題：精選主題（醫師逐段講解）＋ 全部關鍵字（直接問醫師）
function TopicsPage({ onOpenTopic, onAskKeyword, isSending }) {
  return (
    <div className="page topics">
      <div className="page-head">
        <h1>衛教主題</h1>
        <p className="lead">精選主題由醫師逐段講解；其他主題點一下就會幫您問醫師。</p>
      </div>

      <section className="section" aria-labelledby="topics-featured">
        <h2 id="topics-featured">精選主題</h2>
        <TopicCards onOpenTopic={onOpenTopic} disabled={isSending} />
      </section>

      <section className="section" aria-labelledby="topics-all">
        <h2 id="topics-all">全部主題</h2>
        <div className="chip-row">
          {KEYWORD_POOL.map(keyword => (
            <button
              key={keyword}
              type="button"
              className="chip"
              onClick={() => onAskKeyword(keyword)}
              disabled={isSending}
            >
              {keyword}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

export default TopicsPage;
