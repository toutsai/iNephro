import React, { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import SettingsPanel from './SettingsPanel';
import { NAV_ITEMS } from '../constants/navigation';

// 桌機：左側導覽列（四個目的地 + 設定）
export function NavRail({ view, onNavigate, settings }) {
  return (
    <nav className="nav-rail" aria-label="主選單">
      <div className="brand">
        <span className="brand-name">iNephro</span>
        <span className="brand-sub">腎臟科衛教諮詢室</span>
      </div>
      <ul className="nav-list">
        {NAV_ITEMS.map(item => (
          <li key={item.id}>
            <button
              type="button"
              className={`nav-item ${view === item.id ? 'is-active' : ''}`}
              aria-current={view === item.id ? 'page' : undefined}
              onClick={() => onNavigate(item.id)}
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="nav-settings">
        <SettingsPanel idPrefix="nav-settings" {...settings} />
        <div className="nav-version">Dr. AI v2.3</div>
      </div>
    </nav>
  );
}

// 手機：頂部標題列（品牌 + 設定鈕，設定以下拉面板展開，不蓋住整頁）
export function MobileHeader({ settings }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => { if (event.key === 'Escape') setOpen(false); };
    const onPointerDown = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  return (
    <header className="mobile-header">
      <div className="brand brand--inline">
        <span className="brand-name">iNephro</span>
        <span className="brand-sub">衛教諮詢室</span>
      </div>
      <div className="mobile-settings" ref={wrapRef}>
        <button
          type="button"
          className="mobile-settings-toggle"
          aria-expanded={open}
          aria-controls="mobile-settings-sheet"
          onClick={() => setOpen(value => !value)}
        >
          <Icon name="settings" />
          <span>設定</span>
        </button>
        {open && (
          <div id="mobile-settings-sheet" className="settings-sheet">
            <SettingsPanel
              idPrefix="mobile-settings"
              {...settings}
              onClearMessages={() => { settings.onClearMessages(); setOpen(false); }}
            />
          </div>
        )}
      </div>
    </header>
  );
}

// 手機：底部四個分頁
export function MobileTabs({ view, onNavigate }) {
  return (
    <nav className="mobile-tabs" aria-label="主選單">
      {NAV_ITEMS.map(item => (
        <button
          key={item.id}
          type="button"
          className={`mobile-tab ${view === item.id ? 'is-active' : ''}`}
          aria-current={view === item.id ? 'page' : undefined}
          onClick={() => onNavigate(item.id)}
        >
          <Icon name={item.icon} />
          <span>{item.shortLabel}</span>
        </button>
      ))}
    </nav>
  );
}
