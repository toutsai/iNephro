// src/App.jsx - 版面：導覽｜內容｜醫師（手機：醫師在上方）。全站只有一個 3D 醫師，沒有彈窗。
import React, { useState, useEffect, useCallback, useRef } from 'react';
import './App.css';

import { TOPIC_DATA, KEYWORD_POOL, PRESENTER_TOPICS } from './constants/topics';
import { useSpeech } from './hooks/useSpeech';
import { useChat, requestAnswer } from './hooks/useChat';
import { useNutrition } from './hooks/useNutrition';
import { useLesson } from './hooks/useLesson';
import { useMediaQuery } from './hooks/useMediaQuery';
import { FONT_LEVEL_KEY, getFontLevel, loadFontLevel } from './utils/fontSize';
import { captionAt } from './utils/caption';

import Icon from './components/Icon';
import { NavRail, MobileHeader, MobileTabs } from './components/NavRail';
import DoctorDock from './components/DoctorDock';
import AskBar from './components/AskBar';
import ChatArea from './components/ChatArea';
import HomeStart from './components/HomeStart';
import TopicsPage from './components/TopicsPage';
import LessonView from './components/LessonView';
import NutritionPage from './components/NutritionPage';
import EGFRCalculator from './components/EGFRCalculator';

const MOBILE_QUERY = '(max-width: 1024px)';
const THINKING_TEXT = '🔍 正在查詢知識庫...';

function getRandomTopics() {
  const shuffled = [...KEYWORD_POOL].sort(() => 0.5 - Math.random());
  return shuffled.slice(0, 6);
}

function App() {
  // 目前頁面：ask 問醫師｜topics 衛教主題（含講解頁）｜nutrition 飲食查詢｜egfr 腎功能計算
  const [view, setView] = useState('ask');
  const [randomTopics, setRandomTopics] = useState(() => getRandomTopics());
  const [lessonDetail, setLessonDetail] = useState(null);
  const [voiceUnsupported, setVoiceUnsupported] = useState(false);
  const [fontLevel, setFontLevel] = useState(() => loadFontLevel(window.localStorage));
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem('inephro_theme');
    if (saved) return saved === 'dark';
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches || false;
  });
  const isMobile = useMediaQuery(MOBILE_QUERY);

  // --- Hooks ---
  const {
    isDoctorSpeaking,
    isRecording,
    speak, stopSpeaking, handleVoiceInput,
    revealedIndex, currentSpeechText,
  } = useSpeech();

  const {
    messages, setMessages, input, setInput,
    callAI, handleSend, clearMessages, isSending,
  } = useChat(speak, stopSpeaking);

  const {
    nutritionQuery, setNutritionQuery,
    nutritionResults, isSearchingNutrition,
    handleNutritionSearch,
  } = useNutrition();

  const lesson = useLesson({ topics: PRESENTER_TOPICS, speak, stopSpeaking });

  // --- 字體大小（三段，設在 <html>，樣式以 rem 為主）---
  useEffect(() => {
    document.documentElement.style.fontSize = `${getFontLevel(fontLevel).px}px`;
  }, [fontLevel]);

  const changeFontLevel = (level) => {
    setFontLevel(level);
    try {
      localStorage.setItem(FONT_LEVEL_KEY, level);
    } catch (e) {
      console.warn('儲存字體設定失敗:', e);
    }
  };

  // --- 深色模式 ---
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : '');
    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.setAttribute('content', darkMode ? '#0F1C21' : '#F3F6F5');
  }, [darkMode]);

  const toggleDarkMode = () => {
    setDarkMode(prev => {
      const next = !prev;
      localStorage.setItem('inephro_theme', next ? 'dark' : 'light');
      return next;
    });
  };

  const refreshTopics = useCallback(() => {
    setRandomTopics(getRandomTopics());
  }, []);

  // --- 導覽 ---
  const closeLesson = () => {
    lesson.close();
    setLessonDetail(null);
  };

  const navigate = (next) => {
    if (lesson.active) closeLesson();
    else if (next !== view) stopSpeaking(); // 換頁就停止朗讀
    setView(next);
  };

  // 換頁後把鍵盤焦點移到內容區，螢幕閱讀器與鍵盤使用者才知道畫面換了
  const mainRef = useRef(null);
  const lastPageRef = useRef(null);
  const pageId = `${view}:${lesson.key || ''}`;
  useEffect(() => {
    // 正在提問列打字（例如在講解頁直接提問）就不要把焦點搶走
    const typing = document.activeElement?.closest?.('.askbar');
    if (lastPageRef.current !== null && lastPageRef.current !== pageId && !typing) {
      mainRef.current?.focus({ preventScroll: true });
    }
    lastPageRef.current = pageId;
  }, [pageId]);

  // --- 提問 ---
  const ask = (text = null) => {
    if (isSending) return;
    const question = text || input;
    if (!question || !question.trim()) return;
    if (lesson.active) closeLesson();
    // 桌機首頁的提問列在送出後會換成底部那一個，把焦點接過去
    const fromHero = document.activeElement?.closest?.('.askbar--hero');
    setView('ask');
    handleSend(text);
    if (fromHero) {
      requestAnimationFrame(() => document.getElementById('ask-main')?.focus({ preventScroll: true }));
    }
  };

  const askWithPrompt = (label, prompt) => {
    if (isSending) return;
    if (lesson.active) closeLesson();
    else stopSpeaking();
    setView('ask');
    setMessages(prev => [
      ...prev,
      { role: 'patient', text: label },
      { role: 'doctor', text: THINKING_TEXT, isThinking: true },
    ]);
    callAI(prompt);
  };

  // 點關鍵字：畫面顯示關鍵字，送給 AI 的 prompt 與改版前相同
  const askKeyword = (keyword) => {
    askWithPrompt(keyword, `請詳細介紹關於「${keyword}」的腎臟科衛教知識，包含定義、症狀與照護重點。`);
  };

  // 點精選主題：進入講解頁，醫師逐段朗讀既有的重點；AI 完整回答靜音取得，放在可展開區塊
  const openTopic = (key) => {
    const topic = TOPIC_DATA[key];
    if (!topic || isSending) return; // 查詢中不開新主題（與改版前相同）
    if (!PRESENTER_TOPICS[key]) {
      askWithPrompt(topic.title, topic.prompt);
      return;
    }
    setView('topics');
    lesson.start(key);
    setLessonDetail({ key, status: 'loading' });
    requestAnswer(topic.prompt).then(answer => {
      setLessonDetail(current => (current && current.key === key ? { key, status: 'ready', ...answer } : current));
    });
  };

  const speakLessonDetail = () => {
    if (lessonDetail?.status !== 'ready') return;
    lesson.pause();
    speak(lessonDetail.reply);
  };

  // --- 醫師區的狀態、字幕、控制 ---
  const hasConversation = messages.length > 1 || messages.some(m => m.role === 'patient');
  const lastDoctorText = hasConversation
    ? (messages.filter(m => m.role === 'doctor' && !m.isThinking).slice(-1)[0]?.text || '')
    : '';

  const lessonNarrating = lesson.active && lesson.playing;
  const genericSpeaking = isDoctorSpeaking && !lessonNarrating;

  let status = { text: '待命中', tone: 'idle' };
  if (lessonNarrating || genericSpeaking) status = { text: '講解中', tone: 'speaking' };
  else if (lesson.active && lesson.done) status = { text: '講解完畢', tone: 'idle' };
  else if (lesson.active) status = { text: '已暫停', tone: 'paused' };
  else if (isSending) status = { text: '查詢中', tone: 'busy' };
  else if (isRecording) status = { text: '聆聽中', tone: 'busy' };

  let caption = { text: '您好！請點選主題，或直接問我腎臟相關問題。' };
  if (genericSpeaking) {
    caption = { text: captionAt(currentSpeechText, revealedIndex) };
  } else if (lesson.active && lesson.done) {
    caption = { label: '講解完畢', text: '可以按「重新講解」再聽一次，或直接提問。' };
  } else if (lesson.active) {
    const current = lesson.topic.steps[lesson.step];
    caption = {
      label: `第 ${lesson.step + 1} 段，共 ${lesson.stepCount} 段・${current.title}`,
      text: current.text,
    };
  } else if (isSending) {
    caption = { text: '正在查詢知識庫...' };
  } else if (isRecording) {
    caption = { text: '請說，我在聽。' };
  } else if (voiceUnsupported) {
    caption = { text: '這個瀏覽器不支援語音輸入，請改用打字。' };
  }

  const handleStop = () => {
    if (lessonNarrating) lesson.pause();
    else stopSpeaking();
  };

  const dockLesson = lesson.active ? {
    step: lesson.step,
    stepCount: lesson.stepCount,
    playing: lesson.playing,
    done: lesson.done,
    onPrev: lesson.prev,
    onNext: lesson.next,
    onToggle: lesson.playing ? lesson.pause : lesson.resume,
  } : null;

  const canReplay = !lesson.active && !genericSpeaking && !isSending && Boolean(lastDoctorText);

  const settings = {
    fontLevel,
    onFontLevelChange: changeFontLevel,
    darkMode,
    onToggleDarkMode: toggleDarkMode,
    onClearMessages: () => { stopSpeaking(); clearMessages(); },
  };

  const askBarProps = {
    input,
    setInput,
    onSend: () => ask(),
    onVoiceInput: () => {
      const supported = handleVoiceInput(setInput);
      setVoiceUnsupported(supported === false);
    },
    isRecording,
    isSending,
  };

  const isHome = view === 'ask' && !hasConversation;
  const inLesson = view === 'topics' && lesson.active;
  const showBottomAsk = view === 'ask' || inLesson;

  return (
    <div className="app" data-view={view} data-speaking={isDoctorSpeaking ? 'true' : undefined}>
      <a className="skip-link" href="#main-content">跳到主要內容</a>

      <MobileHeader settings={settings} />
      <NavRail view={view} onNavigate={navigate} settings={settings} />

      <main className="app-main" id="main-content" tabIndex={-1} ref={mainRef}>
        <div className="page-scroll" key={`${view}-${lesson.key || ''}-${isHome ? 'home' : ''}`}>
          {/* 免責聲明：桌機固定在內容區頂端；手機隨內容捲動，把高度留給內容 */}
          <div className="notice-bar">
            <p className="notice">
              <Icon name="info" />
              <span>本系統為衛教輔助工具，非醫療診斷服務。所有資訊僅供參考，請遵循您的主治醫師建議。</span>
            </p>
          </div>
          {isHome && (
            <HomeStart
              askBar={<AskBar id="ask-home" className="askbar--hero" {...askBarProps} />}
              randomTopics={randomTopics}
              onRefreshTopics={refreshTopics}
              onOpenTopic={openTopic}
              onAskKeyword={askKeyword}
              isSending={isSending}
            />
          )}

          {view === 'ask' && hasConversation && (
            <ChatArea
              messages={messages}
              onAsk={ask}
              isDoctorSpeaking={isDoctorSpeaking}
              revealedIndex={revealedIndex}
              currentSpeechText={currentSpeechText}
              isSending={isSending}
            />
          )}

          {inLesson && (
            <LessonView
              key={lesson.key}
              topic={lesson.topic}
              step={lesson.step}
              playing={lesson.playing}
              done={lesson.done}
              onGoTo={lesson.goTo}
              onClose={closeLesson}
              detail={lessonDetail}
              onSpeakDetail={speakLessonDetail}
              onAsk={ask}
              isSending={isSending}
            />
          )}

          {view === 'topics' && !lesson.active && (
            <TopicsPage onOpenTopic={openTopic} onAskKeyword={askKeyword} isSending={isSending} />
          )}

          {view === 'nutrition' && (
            <NutritionPage
              nutritionQuery={nutritionQuery}
              setNutritionQuery={setNutritionQuery}
              nutritionResults={nutritionResults}
              isSearchingNutrition={isSearchingNutrition}
              onSearch={() => handleNutritionSearch()}
            />
          )}

          {view === 'egfr' && (
            <div className="page egfr-page">
              <div className="page-head">
                <h1>腎功能計算 (eGFR)</h1>
                <p className="lead">輸入抽血報告的肌酸酐數值，估算腎絲球過濾率。</p>
              </div>
              <EGFRCalculator />
            </div>
          )}
        </div>

        {showBottomAsk && (
          <div className={`askbar-dock ${isHome ? 'askbar-dock--home' : ''}`}>
            <AskBar id="ask-main" {...askBarProps} />
          </div>
        )}
      </main>

      <DoctorDock
        isMobile={isMobile}
        isSpeaking={isDoctorSpeaking}
        status={status}
        caption={caption}
        lesson={dockLesson}
        showStop={genericSpeaking}
        onStop={handleStop}
        onReplay={canReplay ? () => speak(lastDoctorText) : undefined}
      />

      <MobileTabs view={view} onNavigate={navigate} />
    </div>
  );
}

export default App;
