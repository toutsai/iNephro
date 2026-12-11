// 醫師字幕：把朗讀文字切成短句，依目前朗讀到的字元位置取出那一句。
const HARD_BREAKS = '。！？!?\n';
const SOFT_BREAKS = '，,、；;：:';

export function splitCaptionSegments(text, maxLen = 42) {
  if (!text) return [];
  const segments = [];
  let start = 0;
  let lastSoft = -1;

  const push = (end) => {
    if (end > start) segments.push({ start, end, text: text.slice(start, end) });
    start = end;
    lastSoft = -1;
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const length = i - start + 1;
    if (HARD_BREAKS.includes(ch)) {
      push(i + 1);
    } else if (SOFT_BREAKS.includes(ch)) {
      if (length >= maxLen) push(i + 1);
      else lastSoft = i;
    } else if (length >= maxLen * 1.5) {
      // 很長又沒有標點：退回上一個頓號／逗號，沒有就硬切
      push(lastSoft >= start ? lastSoft + 1 : i + 1);
    }
  }
  push(text.length);
  return segments;
}

function cleanCaption(segmentText) {
  return segmentText.replace(/^[\s#>*-]+/, '').trim();
}

export function captionAt(text, index, maxLen = 42) {
  const segments = splitCaptionSegments(text, maxLen).filter(seg => cleanCaption(seg.text));
  if (segments.length === 0) return '';
  const position = Math.max(0, Math.min(Number.isFinite(index) ? index : 0, text.length - 1));
  const current = segments.find(seg => position < seg.end) || segments[segments.length - 1];
  return cleanCaption(current.text);
}
