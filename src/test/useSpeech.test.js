import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSpeech } from '../hooks/useSpeech';

// 假的瀏覽器語音合成：由測試決定何時開始、何時結束
function installFakeSpeech() {
  const fake = {
    speaking: false,
    pending: false,
    utterances: [],
    getVoices: () => [],
    cancel: vi.fn(() => { fake.speaking = false; }),
    speak: vi.fn((utterance) => { fake.utterances.push(utterance); }),
  };
  vi.stubGlobal('speechSynthesis', fake);
  vi.stubGlobal('SpeechSynthesisUtterance', function Utterance(text) { this.text = text; });
  return fake;
}

describe('useSpeech 朗讀回呼', () => {
  let fake;
  beforeEach(() => { vi.useFakeTimers(); fake = installFakeSpeech(); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  const start = (utterance) => { fake.speaking = true; utterance.onstart({}); };
  const end = (utterance) => { fake.speaking = false; utterance.onend({}); };

  it('自然唸完時呼叫 onEnd 一次，並回報實際出聲時間', () => {
    const { result } = renderHook(() => useSpeech());
    const onEnd = vi.fn();
    const onCancel = vi.fn();
    act(() => result.current.speak('第一段', { onEnd, onCancel }));
    act(() => start(fake.utterances[0]));
    expect(result.current.isDoctorSpeaking).toBe(true);
    act(() => { vi.advanceTimersByTime(3000); end(fake.utterances[0]); });
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(onEnd.mock.calls[0][0].spokenMs).toBeGreaterThanOrEqual(3000);
    expect(onCancel).not.toHaveBeenCalled();
    expect(result.current.isDoctorSpeaking).toBe(false);
  });

  it('stopSpeaking 打斷時呼叫 onCancel，不呼叫 onEnd', () => {
    const { result } = renderHook(() => useSpeech());
    const onEnd = vi.fn();
    const onCancel = vi.fn();
    act(() => result.current.speak('第一段', { onEnd, onCancel }));
    act(() => start(fake.utterances[0]));
    act(() => result.current.stopSpeaking());
    act(() => end(fake.utterances[0])); // 引擎事後才送來的結束事件
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onEnd).not.toHaveBeenCalled();
    expect(result.current.isDoctorSpeaking).toBe(false);
  });

  it('被下一段朗讀取代時，上一段收到 onCancel，且舊的結束事件不影響新朗讀', () => {
    const { result } = renderHook(() => useSpeech());
    const first = { onEnd: vi.fn(), onCancel: vi.fn() };
    const second = { onEnd: vi.fn(), onCancel: vi.fn() };
    act(() => result.current.speak('第一段', first));
    act(() => start(fake.utterances[0]));
    act(() => result.current.speak('第二段', second));
    act(() => start(fake.utterances[1]));
    act(() => end(fake.utterances[0]));
    expect(first.onCancel).toHaveBeenCalledTimes(1);
    expect(first.onEnd).not.toHaveBeenCalled();
    expect(second.onEnd).not.toHaveBeenCalled();
    expect(result.current.isDoctorSpeaking).toBe(true);
  });

  it('上一段朗讀留下的 60 秒上限不會切斷後面的朗讀', () => {
    const { result } = renderHook(() => useSpeech());
    const second = { onEnd: vi.fn() };
    act(() => result.current.speak('第一段'));
    act(() => start(fake.utterances[0]));
    act(() => { vi.advanceTimersByTime(50000); result.current.speak('第二段', second); });
    act(() => start(fake.utterances[1]));
    act(() => vi.advanceTimersByTime(15000)); // 第一段的 60 秒已過
    expect(second.onEnd).not.toHaveBeenCalled();
    expect(result.current.isDoctorSpeaking).toBe(true);
  });

  it('引擎起步慢（一開始 speaking 為 false）不會被誤判成已唸完', () => {
    const { result } = renderHook(() => useSpeech());
    const onEnd = vi.fn();
    act(() => result.current.speak('第一段', { onEnd }));
    act(() => vi.advanceTimersByTime(1500)); // 還沒開始出聲
    expect(onEnd).not.toHaveBeenCalled();
    act(() => start(fake.utterances[0]));
    act(() => { vi.advanceTimersByTime(2000); end(fake.utterances[0]); });
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(result.current.isDoctorSpeaking).toBe(false);
  });

  it('完全沒出聲時，稍後以 spokenMs 0 結束（不會卡住）', () => {
    const { result } = renderHook(() => useSpeech());
    const onEnd = vi.fn();
    act(() => result.current.speak('第一段', { onEnd }));
    act(() => vi.advanceTimersByTime(3500));
    expect(onEnd).toHaveBeenCalledWith({ spokenMs: 0 });
    expect(result.current.isDoctorSpeaking).toBe(false);
  });
});
