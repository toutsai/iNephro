import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NUTRITION_FALLBACK_ERROR, getNutritionErrorMessage, useNutrition } from '../hooks/useNutrition';

const jsonResponse = (status, body) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body,
});

async function search(fetchImpl) {
  vi.stubGlobal('fetch', vi.fn(fetchImpl));
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const { result } = renderHook(() => useNutrition());
  await act(async () => { await result.current.handleNutritionSearch('香蕉'); });
  return result.current;
}

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('getNutritionErrorMessage', () => {
  it('伺服器錯誤的英文訊息改用中文提示', () => {
    expect(getNutritionErrorMessage(500, { error: 'Internal server error' })).toBe(NUTRITION_FALLBACK_ERROR);
  });

  it('後端的中文提示照原文顯示', () => {
    expect(getNutritionErrorMessage(400, { error: '查詢關鍵字過長' })).toBe('查詢關鍵字過長');
  });

  it('4xx 但訊息是英文或沒有訊息時也用中文提示', () => {
    expect(getNutritionErrorMessage(405, { error: 'Method not allowed' })).toBe(NUTRITION_FALLBACK_ERROR);
    expect(getNutritionErrorMessage(401, null)).toBe(NUTRITION_FALLBACK_ERROR);
  });
});

describe('useNutrition 錯誤訊息', () => {
  it('查詢成功時回傳結果', async () => {
    const data = { query: '香蕉', count: 1, results: [{ name: '香蕉' }] };
    const state = await search(async () => jsonResponse(200, data));
    expect(state.nutritionResults).toEqual(data);
    expect(state.isSearchingNutrition).toBe(false);
  });

  it('伺服器回 500 Internal server error 時顯示中文', async () => {
    const state = await search(async () => jsonResponse(500, { error: 'Internal server error' }));
    expect(state.nutritionResults).toEqual({ error: NUTRITION_FALLBACK_ERROR });
    expect(state.isSearchingNutrition).toBe(false);
  });

  it('回應不是 JSON（被擋下的錯誤頁）時顯示中文', async () => {
    const state = await search(async () => ({ ok: false, status: 401, json: async () => { throw new SyntaxError('Unexpected token <'); } }));
    expect(state.nutritionResults).toEqual({ error: NUTRITION_FALLBACK_ERROR });
  });

  it('連不上伺服器（Failed to fetch）時顯示中文', async () => {
    const state = await search(async () => { throw new TypeError('Failed to fetch'); });
    expect(state.nutritionResults).toEqual({ error: NUTRITION_FALLBACK_ERROR });
    expect(state.isSearchingNutrition).toBe(false);
  });
});
