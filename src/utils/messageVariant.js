// 醫師訊息的呈現類型：一般／即時就醫提醒／知識庫無法回覆。
// 判斷只看後端回傳的 confidence，不改動訊息內容。
export function getMessageVariant(msg) {
  if (msg.confidence === 'safety') return 'safety';
  if (msg.confidence === 'unavailable') return 'unavailable';
  return 'standard';
}

export function getVariantLabel(variant) {
  if (variant === 'safety') return '即時就醫提醒';
  if (variant === 'unavailable') return '知識庫暫時無法回覆';
  return '';
}
