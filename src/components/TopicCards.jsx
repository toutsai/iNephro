import React from 'react';
import { TOPIC_DATA, PRESENTER_TOPICS } from '../constants/topics';

// 精選主題卡（點下去進入講解頁）
function TopicCards({ onOpenTopic, disabled = false }) {
  return (
    <ul className="topic-grid">
      {Object.keys(TOPIC_DATA).map(key => {
        const presenter = PRESENTER_TOPICS[key];
        return (
          <li key={key}>
            <button type="button" className="topic-card" onClick={() => onOpenTopic(key)} disabled={disabled}>
              {presenter?.label && <span className="topic-card-tag">{presenter.label}</span>}
              <span className="topic-card-title">{TOPIC_DATA[key].title}</span>
              {presenter?.subtitle && <span className="topic-card-sub">{presenter.subtitle}</span>}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export default TopicCards;
