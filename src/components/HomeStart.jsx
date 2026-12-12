import React from 'react';
import Icon from './Icon';
import TopicCards from './TopicCards';

// 問醫師首頁（尚無對話時）：明確的起點。askBar 由 App 傳入（桌機顯示在標題下方）。
function HomeStart({ askBar, randomTopics, onRefreshTopics, onOpenTopic, onAskKeyword, isSending }) {
  return (
    <div className="page home">
      <div className="page-head">
        <h1>今天想了解什麼？</h1>
        <p className="lead">請點選主題，或直接問我腎臟相關問題。</p>
      </div>

      {askBar}

      <section className="section" aria-labelledby="home-topics">
        <h2 id="home-topics">精選主題</h2>
        <TopicCards onOpenTopic={onOpenTopic} disabled={isSending} />
      </section>

      <section className="section" aria-labelledby="home-hot">
        <div className="section-head">
          <h2 id="home-hot">大家常問</h2>
          <button type="button" className="text-button" onClick={onRefreshTopics}>
            <Icon name="refresh" />
            <span>換一組</span>
          </button>
        </div>
        <div className="chip-row">
          {randomTopics.map(keyword => (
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

export default HomeStart;
