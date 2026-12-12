// 字體大小三段式：標準／大／特大。設在 <html> 的 font-size，樣式以 rem 為主。
export const FONT_LEVELS = [
  { id: 'standard', label: '標準', px: 17 },
  { id: 'large', label: '大', px: 20 },
  { id: 'xlarge', label: '特大', px: 23 },
];

export const FONT_LEVEL_KEY = 'inephro_fontlevel';
export const LEGACY_FONT_SIZE_KEY = 'inephro_fontsize';

export function getFontLevel(id) {
  return FONT_LEVELS.find(level => level.id === id) || FONT_LEVELS[0];
}

// 舊版存的是 12–22 的 px 值：換成「不小於原設定」的最小一級。
export function levelFromLegacyPx(px) {
  const value = Number(px);
  if (!Number.isFinite(value)) return FONT_LEVELS[0].id;
  const match = FONT_LEVELS.find(level => level.px >= value);
  return (match || FONT_LEVELS[FONT_LEVELS.length - 1]).id;
}

export function loadFontLevel(storage) {
  try {
    const saved = storage?.getItem(FONT_LEVEL_KEY);
    if (saved && FONT_LEVELS.some(level => level.id === saved)) return saved;
    const legacy = storage?.getItem(LEGACY_FONT_SIZE_KEY);
    if (legacy) return levelFromLegacyPx(parseInt(legacy, 10));
  } catch {
    // storage 不可用時用預設值
  }
  return FONT_LEVELS[0].id;
}
