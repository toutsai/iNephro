import React, { useState } from 'react';
import { calculateEGFR, getCKDStage } from '../utils/egfrCalculator';

export default function EGFRCalculator({ onClose }) {
  const [creatinine, setCreatinine] = useState('');
  const [age, setAge] = useState('');
  const [sex, setSex] = useState('male');
  const [result, setResult] = useState(null);

  const handleCalculate = () => {
    const cr = parseFloat(creatinine);
    const a = parseInt(age, 10);
    if (isNaN(cr) || isNaN(a) || cr <= 0 || a <= 0) {
      setResult({ error: '請輸入有效的數值' });
      return;
    }
    const egfr = calculateEGFR(cr, a, sex);
    const stage = getCKDStage(egfr);
    setResult({ egfr, stage });
  };

  const handleReset = () => {
    setCreatinine('');
    setAge('');
    setSex('male');
    setResult(null);
  };

  return (
    <div className="egfr-card">
      <div className="egfr-head">
        <h2 className="egfr-title">eGFR 計算器</h2>
        {onClose && (
          <button type="button" className="egfr-close" onClick={onClose} aria-label="關閉計算器">✕</button>
        )}
      </div>
      <p className="egfr-formula">CKD-EPI 2021 公式（無種族校正）</p>

      <div className="field">
        <label className="field-label" htmlFor="egfr-creatinine">血清肌酸酐 (mg/dL)</label>
        <input id="egfr-creatinine" className="text-input" type="number" inputMode="decimal" step="0.01" min="0.1" max="30" value={creatinine}
          onChange={(e) => setCreatinine(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleCalculate()}
          placeholder="例：1.2"
        />
      </div>

      <div className="field">
        <label className="field-label" htmlFor="egfr-age">年齡 (歲)</label>
        <input id="egfr-age" className="text-input" type="number" inputMode="numeric" min="18" max="120" value={age}
          onChange={(e) => setAge(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && handleCalculate()}
          placeholder="例：65"
        />
      </div>

      <div className="field">
        <span id="egfr-sex-label" className="field-label">生理性別</span>
        <div className="segmented" role="group" aria-labelledby="egfr-sex-label">
          {[['male', '男性'], ['female', '女性']].map(([value, label]) => (
            <button key={value} type="button" onClick={() => setSex(value)}
              className={`segmented-item ${sex === value ? 'is-selected' : ''}`}
              aria-pressed={sex === value}
            >{label}</button>
          ))}
        </div>
      </div>

      <div className="egfr-actions">
        <button type="button" className="solid-button" onClick={handleCalculate}>計算 eGFR</button>
        <button type="button" className="outline-button" onClick={handleReset}>重置</button>
      </div>

      <div aria-live="polite">
        {result && !result.error && (
          <div className="egfr-result" style={{ borderColor: result.stage.color }}>
            <div className="egfr-result-label">估算腎絲球過濾率</div>
            <div className="egfr-result-value">{result.egfr}</div>
            <div className="egfr-result-unit">mL/min/1.73m²</div>
            <div className="egfr-stage">
              <span className="egfr-stage-swatch" style={{ background: result.stage.color }} aria-hidden="true" />
              <span>CKD {result.stage.stage} - {result.stage.label}</span>
            </div>
            <p className="egfr-description">{result.stage.description}</p>
            <p className="egfr-note">⚠️ 此結果僅供參考，請諮詢您的腎臟科醫師</p>
          </div>
        )}

        {result?.error && (
          <div className="egfr-error">{result.error}</div>
        )}
      </div>
    </div>
  );
}
