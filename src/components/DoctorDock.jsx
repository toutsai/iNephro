import React from 'react';
import ErrorBoundary from './ErrorBoundary';
import Icon from './Icon';

const Doctor3D = React.lazy(() => import('../Doctor3D'));

// 醫師區：桌機是右側卡片，手機是頂部橫條（位置由 CSS 決定）。全站唯一的 3D 醫師在這裡。
// 字幕與控制鈕放在醫師下方／旁邊，不蓋住內容。
function DoctorDock({
  isMobile,
  isSpeaking,
  status,          // { text, tone: 'idle' | 'speaking' | 'paused' | 'busy' }
  caption,         // { label?: string, text: string }
  lesson,          // 講解中才有：{ step, stepCount, playing, done, onPrev, onNext, onToggle }
  onStop,          // 停止朗讀（點醫師或按鈕）
  onReplay,        // 重聽上一則回答（閒置且有回答時才傳）
  showStop,        // 一般朗讀中（非逐段講解）
}) {
  const fallback = (text) => <div className="dock-fallback">{text}</div>;

  return (
    <aside className="doctor-dock" aria-label="3D 醫師">
      <div className={`dock-card ${lesson ? 'has-lesson' : ''}`}>
        <div className="dock-top">
          <span className="status-pill" role="status">
            <span className={`status-dot status-dot--${status.tone}`} aria-hidden="true" />
            {status.text}
          </span>
        </div>

        <div className="dock-stage">
          <ErrorBoundary fallback={fallback('3D 模型載入失敗')}>
            <React.Suspense fallback={fallback('載入中...')}>
              <Doctor3D isSpeaking={isSpeaking} onStopSpeaking={onStop} isMobile={isMobile} />
            </React.Suspense>
          </ErrorBoundary>
        </div>

        <div className="dock-panel">
          {/* 字幕不設 aria-live：醫師已在朗讀同一段文字，螢幕閱讀器再播一次會重疊。狀態變化由上方 role="status" 播報 */}
          <div className="dock-caption">
            {caption.label && <span className="dock-caption-label">{caption.label}</span>}
            <p className="dock-caption-text">{caption.text}</p>
          </div>

          {lesson && (
            <div className="dock-progress" aria-hidden="true">
              {Array.from({ length: lesson.stepCount }, (_, i) => (
                <span
                  key={i}
                  className={`dock-progress-bar ${i < lesson.step || lesson.done ? 'is-done' : ''} ${i === lesson.step && !lesson.done ? 'is-current' : ''}`}
                />
              ))}
            </div>
          )}

          {lesson && !showStop && (
            <div className="dock-controls dock-controls--lesson">
              <button type="button" className="dock-button dock-button--icon" onClick={lesson.onPrev} disabled={lesson.step === 0} aria-label="上一段">
                <Icon name="prev" />
              </button>
              <button type="button" className="dock-button dock-button--primary" onClick={lesson.onToggle}>
                <Icon name={lesson.playing ? 'pause' : 'play'} />
                <span>{lesson.playing ? '暫停' : (lesson.done ? '重新講解' : '繼續講解')}</span>
              </button>
              <button type="button" className="dock-button dock-button--icon" onClick={lesson.onNext} disabled={lesson.step >= lesson.stepCount - 1} aria-label="下一段">
                <Icon name="next" />
              </button>
            </div>
          )}

          {showStop && (
            <div className="dock-controls">
              <button type="button" className="dock-button dock-button--primary" onClick={onStop}>
                <Icon name="stop" />
                <span>停止朗讀</span>
              </button>
            </div>
          )}

          {!lesson && !showStop && onReplay && (
            <div className="dock-controls">
              <button type="button" className="dock-button" onClick={onReplay}>
                <Icon name="replay" />
                <span>重聽上一則回答</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}

export default DoctorDock;
