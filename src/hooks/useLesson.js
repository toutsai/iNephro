import { useCallback, useEffect, useRef, useState } from 'react';

// 朗讀若在這麼短的時間內就「結束」，視為沒有真的唸出來（裝置不支援或被瀏覽器擋下），不自動前進。
export const MIN_SPEAK_MS = 1200;

const IDLE = { key: null, step: 0, playing: false, done: false, run: 0 };

// 純函式：一段唸完後的下一個狀態（方便測試）
export function nextLessonState(state, stepCount, elapsedMs) {
  if (elapsedMs < MIN_SPEAK_MS) return { ...state, playing: false };
  if (state.step >= stepCount - 1) return { ...state, playing: false, done: true };
  return { ...state, step: state.step + 1 };
}

export function lessonStepSpeech(step) {
  return `${step.title}。${step.text}`;
}

// 逐段講解：依序朗讀 topics[key].steps，可暫停、繼續、跳段。
export function useLesson({ topics, speak, stopSpeaking }) {
  const [state, setState] = useState(IDLE);
  const speakRef = useRef(speak);
  const stopRef = useRef(stopSpeaking);
  // 目前這一次朗讀的識別；講解自己換段時會先換掉，舊朗讀的 onCancel 就不會誤把講解暫停
  const activeSpeechRef = useRef(null);

  useEffect(() => {
    speakRef.current = speak;
    stopRef.current = stopSpeaking;
  }, [speak, stopSpeaking]);

  const topic = state.key ? topics[state.key] || null : null;
  const stepCount = topic ? topic.steps.length : 0;

  useEffect(() => {
    if (!topic || !state.playing) return;
    const step = topic.steps[state.step];
    if (!step) return;
    const startedAt = Date.now();
    const { key, step: index, run } = state;
    const token = {};
    activeSpeechRef.current = token;
    const isSameStep = (current) => (
      current.key === key && current.step === index && current.run === run && current.playing
    );
    speakRef.current(lessonStepSpeech(step), {
      onEnd: (info) => {
        // 以「實際出聲的時間」判斷有沒有真的唸出來（不含等語音檔下載的時間）
        const spokenMs = typeof info?.spokenMs === 'number' ? info.spokenMs : Date.now() - startedAt;
        setState(current => {
          // 使用者已經跳段／暫停／離開：這次的結束事件作廢
          if (!isSameStep(current)) return current;
          return nextLessonState(current, topic.steps.length, spokenMs);
        });
      },
      // 被別的朗讀（例如問答的回答）或「停止」打斷：講解改為暫停，不要卡在「講解中」
      onCancel: () => {
        if (activeSpeechRef.current !== token) return;
        setState(current => (isSameStep(current) ? { ...current, playing: false } : current));
      },
    });
    // 只在「第幾段／是否播放／第幾次播放」改變時重唸；speak 本身換新（語音清單載入）不重唸
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.key, state.step, state.playing, state.run]);

  const start = useCallback((key) => {
    setState(current => ({ key, step: 0, playing: true, done: false, run: current.run + 1 }));
  }, []);

  const goTo = useCallback((index) => {
    setState(current => {
      if (!current.key) return current;
      const count = topics[current.key]?.steps.length || 1;
      const step = Math.max(0, Math.min(count - 1, index));
      return { ...current, step, playing: true, done: false, run: current.run + 1 };
    });
  }, [topics]);

  const pause = useCallback(() => {
    stopRef.current();
    setState(current => (current.key ? { ...current, playing: false } : current));
  }, []);

  const resume = useCallback(() => {
    setState(current => {
      if (!current.key) return current;
      return {
        ...current,
        step: current.done ? 0 : current.step,
        playing: true,
        done: false,
        run: current.run + 1,
      };
    });
  }, []);

  const close = useCallback(() => {
    stopRef.current();
    setState(current => ({ ...IDLE, run: current.run + 1 }));
  }, []);

  return {
    key: state.key,
    topic,
    step: state.step,
    stepCount,
    playing: state.playing,
    done: state.done,
    active: Boolean(topic),
    start,
    goTo,
    prev: () => goTo(state.step - 1),
    next: () => goTo(state.step + 1),
    pause,
    resume,
    close,
  };
}
