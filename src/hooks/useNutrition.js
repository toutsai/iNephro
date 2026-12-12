import { useState } from 'react';

export const NUTRITION_FALLBACK_ERROR = '查詢失敗，請稍後再試';

// 畫面上只顯示中文錯誤訊息。
// 後端給的中文提示（例如「查詢關鍵字過長」）照原文顯示；
// 伺服器錯誤或英文訊息（例如 Internal server error）一律改用中文提示。
export function getNutritionErrorMessage(status, data) {
  const message = data?.error;
  const isChinese = typeof message === 'string' && /[\u4e00-\u9fff]/.test(message);
  return status < 500 && isChinese ? message : NUTRITION_FALLBACK_ERROR;
}

export function useNutrition() {
  const [nutritionQuery, setNutritionQuery] = useState('');
  const [nutritionResults, setNutritionResults] = useState(null);
  const [isSearchingNutrition, setIsSearchingNutrition] = useState(false);
  const [showNutritionModal, setShowNutritionModal] = useState(false);

  const handleNutritionSearch = async (query = null) => {
    const searchQuery = query || nutritionQuery;
    if (!searchQuery.trim()) return;

    setIsSearchingNutrition(true);
    setNutritionResults(null);

    try {
      const response = await fetch(`/api/nutrition?q=${encodeURIComponent(searchQuery)}`);
      // 回應不是 JSON（例如被擋下時的錯誤頁）也當成查詢失敗
      const data = await response.json().catch(() => null);

      if (!response.ok || !data) {
        setNutritionResults({ error: getNutritionErrorMessage(response.status, data) });
        return;
      }

      setNutritionResults(data);
    } catch (error) {
      // 連不上伺服器：瀏覽器給的是英文訊息（例如 Failed to fetch），一律改用中文提示
      console.error('營養查詢錯誤:', error);
      setNutritionResults({ error: NUTRITION_FALLBACK_ERROR });
    } finally {
      setIsSearchingNutrition(false);
    }
  };

  return {
    nutritionQuery,
    setNutritionQuery,
    nutritionResults,
    isSearchingNutrition,
    showNutritionModal,
    setShowNutritionModal,
    handleNutritionSearch,
  };
}
