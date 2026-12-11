#!/usr/bin/env node
// scripts/smoke-responses.mjs - Responses API 遷移煙霧測試（獨立腳本，不經 Edge runtime）
//
// 用法（需要真實 key，請勿在 CI 跑）：
//   OPENAI_API_KEY=sk-... VECTOR_STORE_ID=vs_... node scripts/smoke-responses.mjs "問題"
//   （無參數時用預設問題「腎臟病患者可以吃香蕉嗎？」）
//
// 重現 api/chat.js 的 callResponsesAPI 呼叫（同 model、同 instructions、
// file_search 掛 VECTOR_STORE_ID），問一題後印出回覆前 200 字、引用數量與耗時。
//
// 注意：紅旗攔截在 handler 層（api/chat.js），由單元測試覆蓋，本腳本不測。

import OpenAI from 'openai';
import { INSTRUCTIONS } from '../api/_shared/instructions.js';

const apiKey = process.env.OPENAI_API_KEY;
const vectorStoreId = process.env.VECTOR_STORE_ID;

if (!apiKey) {
  console.error('❌ 缺少環境變數 OPENAI_API_KEY');
  process.exit(1);
}
if (!vectorStoreId || !vectorStoreId.startsWith('vs_')) {
  console.error('❌ 缺少環境變數 VECTOR_STORE_ID（值應形如 vs_...）');
  process.exit(1);
}

const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';
const question = process.argv[2]?.trim() || '腎臟病患者可以吃香蕉嗎？';

const client = new OpenAI({ apiKey });

console.log(`模型: ${model}`);
console.log(`Vector store: ${vectorStoreId}`);
console.log(`問題: ${question}`);
console.log('呼叫 Responses API...');

const startedAt = Date.now();
const response = await client.responses.create({
  model,
  instructions: INSTRUCTIONS,
  input: question,
  tools: [{ type: 'file_search', vector_store_ids: [vectorStoreId] }],
});
const elapsedMs = Date.now() - startedAt;

if (response.status && response.status !== 'completed') {
  console.error(`❌ response.status = ${response.status}`, response.error?.message || '');
  process.exit(1);
}

const messageItem = (response.output || []).find(item => item.type === 'message');
const textContent = messageItem?.content?.find(part => part.type === 'output_text');

if (!textContent?.text) {
  console.error('❌ 回應中找不到 output_text');
  console.error(JSON.stringify(response.output, null, 2).slice(0, 2000));
  process.exit(1);
}

const annotations = textContent.annotations || [];
const deduped = new Set(annotations.map(a => `${a.file_id}:${a.index}`));

console.log('--- 回覆前 200 字 ---');
console.log(textContent.text.slice(0, 200));
console.log('---------------------');
console.log(`annotations 數量: ${annotations.length}（去重後 ${deduped.size}）`);
console.log(`耗時: ${elapsedMs} ms`);
console.log(`confidence 將為: ${deduped.size > 0 ? 'high' : 'medium'}`);
