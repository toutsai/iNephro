import React from 'react';
import Icon from './Icon';
import NutritionResult from './NutritionResult';

// 飲食查詢（內嵌頁，取代原本的彈窗與手機面板）
function NutritionPage({ nutritionQuery, setNutritionQuery, nutritionResults, isSearchingNutrition, onSearch }) {
  return (
    <div className="page nutrition-page">
      <div className="page-head">
        <h1>飲食查詢</h1>
        <p className="lead">查詢食物的鈉、鉀、磷、鈣、鎂含量。源自食藥署食品營養成分資料庫。</p>
      </div>

      <form className="search-form" onSubmit={(e) => { e.preventDefault(); onSearch(); }}>
        <label className="field-label" htmlFor="nutrition-query">食物名稱</label>
        <div className="search-row">
          <input
            id="nutrition-query"
            type="text"
            className="text-input"
            placeholder="輸入食物名稱 (例：香蕉、芭樂)"
            value={nutritionQuery}
            onChange={(e) => setNutritionQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.nativeEvent.isComposing || e.keyCode === 229)) e.preventDefault();
            }}
            autoComplete="off"
            enterKeyHint="search"
          />
          <button type="submit" className="solid-button" disabled={isSearchingNutrition} aria-busy={isSearchingNutrition}>
            <Icon name="search" />
            <span>{isSearchingNutrition ? '查詢中' : '查詢'}</span>
          </button>
        </div>
      </form>

      <div aria-live="polite">
        {nutritionResults && !nutritionResults.error && nutritionResults.count > 0 && (
          <p className="result-count">「{nutritionResults.query}」查詢結果（{nutritionResults.count} 筆）</p>
        )}
        <NutritionResult nutritionResults={nutritionResults} />
      </div>
    </div>
  );
}

export default NutritionPage;
