import { useState, useEffect, useRef, useCallback } from 'react';

export function useSpeech() {
  const [isDoctorSpeaking, setIsDoctorSpeaking] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [selectedVoice, setSelectedVoice] = useState(null);
  const [ttsMode, setTtsMode] = useState('browser');
  const [googleVoice, setGoogleVoice] = useState('tw-male-1');
  const audioRef = useRef(null);

  // KTV 字幕：目前已顯示的字元索引
  const [revealedIndex, setRevealedIndex] = useState(-1);
  const [currentSpeechText, setCurrentSpeechText] = useState('');
  const revealTimerRef = useRef(null);
  const checkIntervalRef = useRef(null);
  const hardStopRef = useRef(null);
  // 朗讀世代編號：每次 speak／stop 都 +1，讓舊朗讀殘留的計時器與回呼自動失效
  const speechIdRef = useRef(0);
  // 目前這段朗讀「被打斷」時要通知誰（options.onCancel）
  const cancelRef = useRef(null);
  const notifyCancelled = useCallback(() => {
    const onCancel = cancelRef.current;
    cancelRef.current = null;
    if (onCancel) onCancel();
  }, []);

  const clearSpeechTimers = useCallback(() => {
    if (revealTimerRef.current) clearInterval(revealTimerRef.current);
    if (checkIntervalRef.current) clearInterval(checkIntervalRef.current);
    if (hardStopRef.current) clearTimeout(hardStopRef.current);
    revealTimerRef.current = null;
    checkIntervalRef.current = null;
    hardStopRef.current = null;
  }, []);

  // 記錄是否確認為男聲
  const isConfirmedMale = useRef(false);

  useEffect(() => {
    const loadVoices = () => {
      const all = window.speechSynthesis.getVoices();

      const chinese = all.filter(v =>
        v.lang.includes('zh') ||
        v.lang.includes('CN') ||
        v.lang.includes('TW') ||
        v.lang.includes('nan')
      );

      // 女聲黑名單
      const femaleNames = ['ting-ting', 'sin-ji', 'mei-jia', 'ya-ling', 'female', '女', 'woman', '女性'];

      // 1. 優先：志偉語音
      const zhiwei = chinese.find(v =>
        v.name.toLowerCase().includes('zhiwei') || v.name.includes('志偉')
      );

      // 2. 次選：男聲
      const maleChinese = chinese.find(v => {
        const lowerName = v.name.toLowerCase();
        const zhName = v.name;
        return (
          lowerName.includes('male') ||
          zhName.includes('男') ||
          zhName.includes('男聲') ||
          lowerName.includes('yunyang') ||
          lowerName.includes('云揚') ||
          lowerName.includes('man') ||
          zhName.includes('- 男')
        );
      });

      // 3. 備選：排除女聲
      const notFemale = chinese.find(v => {
        const lowerName = v.name.toLowerCase();
        return !femaleNames.some(fn => lowerName.includes(fn.toLowerCase()));
      });

      if (zhiwei) {
        setSelectedVoice(zhiwei);
        isConfirmedMale.current = true;
      } else if (maleChinese) {
        setSelectedVoice(maleChinese);
        isConfirmedMale.current = true;
      } else if (notFemale) {
        setSelectedVoice(notFemale);
        isConfirmedMale.current = false; // 不確定性別
      } else if (chinese.length > 0) {
        setSelectedVoice(chinese[0]);
        isConfirmedMale.current = false;
      }
    };
    window.speechSynthesis.onvoiceschanged = loadVoices;
    loadVoices();
  }, []);

  // 偵測是否為行動裝置（用 Google Cloud TTS 男聲取代瀏覽器女聲）
  const isMobileDevice = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  // 瀏覽器原生 TTS（桌面版或降級用）
  // ctl：{ isCurrent, markStarted, hasStarted }
  const speakWithBrowser = useCallback((textToSpeak, startKTVTimer, finishSpeaking, ctl) => {
    const { isCurrent, markStarted, hasStarted } = ctl;
    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    if (selectedVoice) {
      utterance.voice = selectedVoice;
      utterance.lang = selectedVoice.lang;
    }
    utterance.rate = 1.0;
    utterance.pitch = isConfirmedMale.current ? 0.9 : 0.7;

    let hasReceivedBoundary = false;
    utterance.onboundary = (event) => {
      if (!isCurrent()) return;
      if (event.charIndex !== undefined) {
        hasReceivedBoundary = true;
        setRevealedIndex(event.charIndex + (event.charLength || 1));
      }
    };

    utterance.onstart = () => {
      if (!isCurrent()) return;
      markStarted();
      setIsDoctorSpeaking(true);
      setTimeout(() => {
        if (isCurrent() && !hasReceivedBoundary && textToSpeak.length > 0) {
          startKTVTimer();
        }
      }, 500);
    };

    utterance.onend = () => finishSpeaking();
    utterance.onerror = () => finishSpeaking();
    window.speechSynthesis.speak(utterance);

    // Chrome onend bug 修正
    if (checkIntervalRef.current) clearInterval(checkIntervalRef.current);
    const queuedAt = Date.now();
    checkIntervalRef.current = setInterval(() => {
      if (window.speechSynthesis.speaking) {
        markStarted();
      } else if (!window.speechSynthesis.pending && (hasStarted() || Date.now() - queuedAt > 2500)) {
        // 還沒開始唸之前先等一下（有些引擎起步慢），避免把「還沒開始」誤判成「唸完了」
        finishSpeaking();
      }
    }, 500);

    // 60 秒上限（Chrome 長文本可能卡住）。只對這一次朗讀有效，不會切斷之後的朗讀。
    if (hardStopRef.current) clearTimeout(hardStopRef.current);
    hardStopRef.current = setTimeout(() => {
      if (!isCurrent()) return;
      if (window.speechSynthesis.speaking) window.speechSynthesis.cancel();
      finishSpeaking();
    }, 60000);
  }, [selectedVoice]);

  // options.onEnd({ spokenMs })：這段文字「自然結束」時呼叫一次；spokenMs 是實際出聲的時間（沒出聲為 0）
  // options.onCancel()：被新的朗讀或 stopSpeaking 打斷時呼叫一次
  const speak = useCallback((rawText, options) => {
    const onEnd = options?.onEnd;
    notifyCancelled(); // 上一段朗讀被這一段取代
    cancelRef.current = options?.onCancel || null;
    const speechId = ++speechIdRef.current;
    const isCurrent = () => speechIdRef.current === speechId;
    window.speechSynthesis.cancel();
    if (audioRef.current) { audioRef.current.pause(); audioRef.current = null; }
    clearSpeechTimers();

    // 清理文字
    let textToSpeak = rawText.split('///')[0];
    textToSpeak = textToSpeak
      .replace(/✓\s*\*此回答基於專業知識庫\*/g, '')
      .replace(/💡\s*AI 搜尋回答/g, '')
      .replace(/【.*?】/g, '')
      .replace(/\[.*?\]/g, '')
      .replace(/source/gi, '')
      .replace(/\*\*/g, '')
      .replace(/✓|✗|●|►|•|💡/g, '')
      .replace(/\n{2,}/g, '\n')
      .trim();

    // 設定 KTV 字幕文字
    setCurrentSpeechText(textToSpeak);
    setRevealedIndex(0);

    // KTV 字幕計時器（接受速度參數）
    const startKTVTimer = (msPerChar = 200) => {
      if (!isCurrent()) return;
      if (revealTimerRef.current) clearInterval(revealTimerRef.current);
      let idx = 0;
      revealTimerRef.current = setInterval(() => {
        if (!isCurrent()) return;
        idx += 1;
        setRevealedIndex(Math.min(idx, textToSpeak.length));
        if (idx >= textToSpeak.length) clearInterval(revealTimerRef.current);
      }, msPerChar);
    };

    let finished = false;
    let notified = false;
    let startedAt = 0;
    const ctl = {
      isCurrent,
      hasStarted: () => startedAt > 0,
      // 真的開始出聲。若先前被誤判為結束，這裡讓它能再正常結束一次（畫面狀態不會卡住）
      markStarted: () => {
        if (!startedAt) startedAt = Date.now();
        finished = false;
      },
    };
    const finishSpeaking = () => {
      if (finished || !isCurrent()) return;
      finished = true;
      setIsDoctorSpeaking(false);
      setRevealedIndex(textToSpeak.length);
      clearSpeechTimers();
      if (notified) return;
      notified = true;
      cancelRef.current = null;
      if (onEnd) onEnd({ spokenMs: startedAt ? Date.now() - startedAt : 0 });
    };

    // === 行動版：用 Google Cloud TTS 台灣男聲 ===
    if (isMobileDevice && !isConfirmedMale.current) {
      setIsDoctorSpeaking(true);
      startKTVTimer(250); // Google Cloud TTS 語速較慢，250ms/字

      let fellBack = false;
      const fallbackToBrowser = () => {
        if (fellBack || !isCurrent()) return;
        fellBack = true;
        clearSpeechTimers();
        speakWithBrowser(textToSpeak, startKTVTimer, finishSpeaking, ctl);
      };

      fetch('/api/tts-google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: textToSpeak.substring(0, 5000), voice: 'tw-male-1' })
      })
        .then(res => {
          if (!res.ok) throw new Error('TTS API error');
          return res.blob();
        })
        .then(blob => {
          if (!isCurrent()) return;
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          audioRef.current = audio;
          audio.onended = () => { finishSpeaking(); URL.revokeObjectURL(url); };
          // 還沒出聲就失敗 → 降級到瀏覽器 TTS；播到一半失敗 → 結束
          audio.onerror = () => {
            URL.revokeObjectURL(url);
            if (ctl.hasStarted()) finishSpeaking();
            else fallbackToBrowser();
          };
          // iOS 可能需要使用者手勢才能播放，失敗時降級到瀏覽器 TTS
          audio.play().then(ctl.markStarted).catch(fallbackToBrowser);
        })
        .catch(fallbackToBrowser); // Google Cloud TTS 失敗，降級到瀏覽器 TTS

      return;
    }

    // === 桌面版/已確認男聲：用瀏覽器原生 TTS ===
    speakWithBrowser(textToSpeak, startKTVTimer, finishSpeaking, ctl);
  }, [isMobileDevice, speakWithBrowser, clearSpeechTimers, notifyCancelled]);

  const stopSpeaking = useCallback(() => {
    speechIdRef.current += 1; // 讓進行中的朗讀回呼（含 onEnd）失效
    notifyCancelled();
    window.speechSynthesis.cancel();
    if (audioRef.current) { audioRef.current.pause(); audioRef.current = null; }
    setIsDoctorSpeaking(false);
    if (currentSpeechText) setRevealedIndex(currentSpeechText.length);
    clearSpeechTimers();
  }, [currentSpeechText, clearSpeechTimers, notifyCancelled]);

  const handleVoiceInput = (setInput) => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) return false;
    if (isRecording) { setIsRecording(false); return true; }

    const recognition = new SpeechRecognition();
    recognition.lang = 'zh-TW';
    recognition.interimResults = true;
    recognition.continuous = false;

    recognition.onstart = () => { setIsRecording(true); setInput(''); };
    recognition.onresult = (e) => {
      const transcript = Array.from(e.results).map(r => r[0].transcript).join('');
      setInput(transcript);
    };
    recognition.onend = () => setIsRecording(false);
    recognition.start();
    return true;
  };

  return {
    isDoctorSpeaking,
    setIsDoctorSpeaking,
    isRecording,
    selectedVoice,
    ttsMode,
    googleVoice,
    audioRef,
    speak,
    stopSpeaking,
    handleVoiceInput,
    revealedIndex,
    currentSpeechText,
  };
}
