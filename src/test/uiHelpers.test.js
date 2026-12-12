import { describe, it, expect } from 'vitest';
import { FONT_LEVELS, getFontLevel, levelFromLegacyPx, loadFontLevel } from '../utils/fontSize';
import { splitCaptionSegments, captionAt } from '../utils/caption';

function fakeStorage(entries) {
  return { getItem: (key) => (key in entries ? entries[key] : null) };
}

describe('fontSize', () => {
  it('標準級距不小於舊版預設 15px', () => {
    expect(FONT_LEVELS[0].px).toBeGreaterThanOrEqual(15);
  });

  it('舊的 px 設定換成不小於原值的級距', () => {
    for (let px = 12; px <= 22; px++) {
      expect(getFontLevel(levelFromLegacyPx(px)).px).toBeGreaterThanOrEqual(px);
    }
    expect(levelFromLegacyPx(15)).toBe('standard');
    expect(levelFromLegacyPx(18)).toBe('large');
    expect(levelFromLegacyPx(22)).toBe('xlarge');
  });

  it('無效值回到標準', () => {
    expect(levelFromLegacyPx('abc')).toBe('standard');
    expect(getFontLevel('nope').id).toBe('standard');
  });

  it('優先讀新 key，其次遷移舊 key', () => {
    expect(loadFontLevel(fakeStorage({ inephro_fontlevel: 'large', inephro_fontsize: '22' }))).toBe('large');
    expect(loadFontLevel(fakeStorage({ inephro_fontsize: '22' }))).toBe('xlarge');
    expect(loadFontLevel(fakeStorage({}))).toBe('standard');
    expect(loadFontLevel(fakeStorage({ inephro_fontlevel: 'huge' }))).toBe('standard');
  });

  it('storage 丟例外時不當掉', () => {
    const broken = { getItem: () => { throw new Error('blocked'); } };
    expect(loadFontLevel(broken)).toBe('standard');
  });
});

describe('caption', () => {
  const text = '腎功能在短時間內下降。常以肌酸酐上升或尿量減少辨識！需要就醫嗎？';

  it('依句號、驚嘆號、問號切句，且不漏字', () => {
    const segments = splitCaptionSegments(text);
    expect(segments.map(s => s.text)).toEqual([
      '腎功能在短時間內下降。',
      '常以肌酸酐上升或尿量減少辨識！',
      '需要就醫嗎？',
    ]);
    expect(segments.map(s => s.text).join('')).toBe(text);
  });

  it('取出朗讀位置所在的那一句', () => {
    expect(captionAt(text, 0)).toBe('腎功能在短時間內下降。');
    expect(captionAt(text, 12)).toBe('常以肌酸酐上升或尿量減少辨識！');
    expect(captionAt(text, 9999)).toBe('需要就醫嗎？');
    expect(captionAt(text, -5)).toBe('腎功能在短時間內下降。');
  });

  it('長句在逗號處分段，沒有標點時硬切', () => {
    const long = '血壓、血糖、蛋白尿、血脂與體重管理都會影響腎功能下降速度，規律追蹤、低鈉飲食、避免自行服用止痛藥與草藥很重要，請與您的醫療團隊討論';
    const segments = splitCaptionSegments(long, 20);
    expect(segments.length).toBeGreaterThan(1);
    expect(segments.map(s => s.text).join('')).toBe(long);
    const noPunct = '一'.repeat(100);
    expect(splitCaptionSegments(noPunct, 20).every(s => s.text.length <= 30)).toBe(true);
  });

  it('去掉行首的 markdown 記號並略過空白段', () => {
    expect(captionAt('## 定義\n- 腎功能下降。', 0)).toBe('定義');
    expect(captionAt('\n\n腎功能下降。', 0)).toBe('腎功能下降。');
    expect(captionAt('', 3)).toBe('');
    expect(captionAt(null, 3)).toBe('');
  });
});
