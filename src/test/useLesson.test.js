import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MIN_SPEAK_MS, lessonStepSpeech, nextLessonState, useLesson } from '../hooks/useLesson';
import { PRESENTER_TOPICS } from '../constants/topics';

const topics = {
  demo: {
    title: '示範',
    steps: [
      { title: '第一段', text: '內容一' },
      { title: '第二段', text: '內容二' },
      { title: '第三段', text: '內容三' },
    ],
  },
};

function setup() {
  const speak = vi.fn();
  const stopSpeaking = vi.fn();
  const hook = renderHook(() => useLesson({ topics, speak, stopSpeaking }));
  const lastOnEnd = () => speak.mock.calls.at(-1)[1].onEnd;
  return { speak, stopSpeaking, lastOnEnd, ...hook };
}

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('nextLessonState', () => {
  const playing = { key: 'demo', step: 0, playing: true, done: false, run: 1 };

  it('唸完後前進一段', () => {
    expect(nextLessonState(playing, 3, 5000)).toMatchObject({ step: 1, playing: true, done: false });
  });

  it('最後一段唸完標記完成並停止', () => {
    expect(nextLessonState({ ...playing, step: 2 }, 3, 5000)).toMatchObject({ step: 2, playing: false, done: true });
  });

  it('太快結束視為沒唸出來：停在原段、不前進', () => {
    expect(nextLessonState(playing, 3, MIN_SPEAK_MS - 1)).toMatchObject({ step: 0, playing: false, done: false });
  });
});

describe('useLesson', () => {
  it('開始後朗讀第一段，唸完自動進下一段', () => {
    const { result, speak, lastOnEnd } = setup();
    act(() => result.current.start('demo'));
    expect(result.current.active).toBe(true);
    expect(speak).toHaveBeenLastCalledWith('第一段。內容一', expect.objectContaining({ onEnd: expect.any(Function) }));

    act(() => { vi.advanceTimersByTime(4000); lastOnEnd()(); });
    expect(result.current.step).toBe(1);
    expect(speak).toHaveBeenLastCalledWith('第二段。內容二', expect.anything());
  });

  it('最後一段唸完後停止並標記完成；繼續會從頭開始', () => {
    const { result, speak, lastOnEnd } = setup();
    act(() => result.current.start('demo'));
    act(() => result.current.goTo(2));
    act(() => { vi.advanceTimersByTime(4000); lastOnEnd()(); });
    expect(result.current).toMatchObject({ step: 2, playing: false, done: true });

    act(() => result.current.resume());
    expect(result.current).toMatchObject({ step: 0, playing: true, done: false });
    expect(speak).toHaveBeenLastCalledWith('第一段。內容一', expect.anything());
  });

  it('暫停會停止朗讀並留在原段；舊的結束事件不會讓它前進', () => {
    const { result, stopSpeaking, lastOnEnd } = setup();
    act(() => result.current.start('demo'));
    const staleOnEnd = lastOnEnd();
    act(() => result.current.pause());
    expect(stopSpeaking).toHaveBeenCalled();
    expect(result.current).toMatchObject({ step: 0, playing: false });

    act(() => { vi.advanceTimersByTime(4000); staleOnEnd(); });
    expect(result.current.step).toBe(0);
  });

  it('跳段後，前一段殘留的結束事件作廢', () => {
    const { result, lastOnEnd } = setup();
    act(() => result.current.start('demo'));
    const staleOnEnd = lastOnEnd();
    act(() => result.current.next());
    expect(result.current.step).toBe(1);
    act(() => { vi.advanceTimersByTime(4000); staleOnEnd(); });
    expect(result.current.step).toBe(1);
  });

  it('上一段／下一段不會超出範圍', () => {
    const { result } = setup();
    act(() => result.current.start('demo'));
    act(() => result.current.prev());
    expect(result.current.step).toBe(0);
    act(() => result.current.goTo(99));
    expect(result.current.step).toBe(2);
  });

  it('朗讀立刻結束（裝置沒出聲）時不會一路跳到最後', () => {
    const { result, lastOnEnd } = setup();
    act(() => result.current.start('demo'));
    act(() => { vi.advanceTimersByTime(100); lastOnEnd()(); });
    expect(result.current).toMatchObject({ step: 0, playing: false, done: false });
  });

  it('等語音檔下載很久但實際沒出聲（spokenMs 為 0）時也不前進', () => {
    const { result, lastOnEnd } = setup();
    act(() => result.current.start('demo'));
    act(() => { vi.advanceTimersByTime(5000); lastOnEnd()({ spokenMs: 0 }); });
    expect(result.current).toMatchObject({ step: 0, playing: false, done: false });
  });

  it('被別的朗讀或「停止」打斷時改為暫停，不卡在講解中', () => {
    const { result, speak } = setup();
    act(() => result.current.start('demo'));
    act(() => speak.mock.calls.at(-1)[1].onCancel());
    expect(result.current).toMatchObject({ step: 0, playing: false, done: false, active: true });
  });

  it('講解自己換段時，上一段的 onCancel 不會把講解暫停', () => {
    const { result, speak } = setup();
    act(() => result.current.start('demo'));
    const firstCancel = speak.mock.calls.at(-1)[1].onCancel;
    act(() => result.current.goTo(1));
    act(() => firstCancel());
    expect(result.current).toMatchObject({ step: 1, playing: true });
  });

  it('關閉後回到未啟用並停止朗讀', () => {
    const { result, stopSpeaking } = setup();
    act(() => result.current.start('demo'));
    act(() => result.current.close());
    expect(stopSpeaking).toHaveBeenCalled();
    expect(result.current).toMatchObject({ active: false, key: null, playing: false });
  });
});

describe('講解朗讀內容', () => {
  it('只由既有的步驟標題與內文組成，不增刪文字', () => {
    for (const topic of Object.values(PRESENTER_TOPICS)) {
      for (const step of topic.steps) {
        expect(lessonStepSpeech(step)).toBe(`${step.title}。${step.text}`);
      }
    }
  });
});
