import React from 'react';
import { FONT_LEVELS } from '../utils/fontSize';

// 設定：字體大小三段、深色模式、清除對話。桌機在導覽列左下，手機由標題列按鈕展開。
function SettingsPanel({ idPrefix = 'settings', fontLevel, onFontLevelChange, darkMode, onToggleDarkMode, onClearMessages }) {
  const labelId = `${idPrefix}-font-label`;
  return (
    <div className="settings-panel">
      <div className="settings-group">
        <span id={labelId} className="settings-label">字體大小</span>
        <div className="segmented" role="group" aria-labelledby={labelId}>
          {FONT_LEVELS.map(level => (
            <button
              key={level.id}
              type="button"
              className={`segmented-item ${fontLevel === level.id ? 'is-selected' : ''}`}
              aria-pressed={fontLevel === level.id}
              onClick={() => onFontLevelChange(level.id)}
            >
              {level.label}
            </button>
          ))}
        </div>
      </div>
      <button type="button" className="settings-button" aria-pressed={darkMode} onClick={onToggleDarkMode}>
        <span>深色模式</span>
        <span className="settings-state">{darkMode ? '已開啟' : '已關閉'}</span>
      </button>
      <button type="button" className="settings-button" onClick={onClearMessages}>
        清除對話記錄
      </button>
    </div>
  );
}

export default SettingsPanel;
