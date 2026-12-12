import React from 'react';

// 介面用的線條圖示（取代 emoji）。純裝飾，一律 aria-hidden；按鈕的名稱由文字或 aria-label 提供。
const PATHS = {
  chat: <path d="M4 5h16v11H9l-5 4z" />,
  book: <><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" /><path d="M5 17a3 3 0 0 1 3-3h11" /></>,
  bowl: <><path d="M3 11h18a9 9 0 0 1-18 0z" /><path d="M12 3v4M8 5v2M16 5v2" /></>,
  calculator: <><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M8 7h8M8 12h2M12 12h4M8 16h2M12 16h4" /></>,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>,
  send: <path d="M4 12l16-8-6 16-3-6z" />,
  pause: <path d="M8 5v14M16 5v14" />,
  play: <path d="M7 5l12 7-12 7z" />,
  stop: <rect x="6" y="6" width="12" height="12" rx="2" />,
  prev: <path d="M15 6l-6 6 6 6" />,
  next: <path d="M9 6l6 6-6 6" />,
  back: <path d="M19 12H5M11 6l-6 6 6 6" />,
  refresh: <><path d="M20 4v5h-5M4 20v-5h5" /><path d="M19 9a8 8 0 0 0-14-2M5 15a8 8 0 0 0 14 2" /></>,
  replay: <><path d="M4 4v6h6" /><path d="M5 14a8 8 0 1 0 2-8L4 10" /></>,
  settings: <><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></>,
  info: <><circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16v.5" /></>,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  chevron: <path d="M6 9l6 6 6-6" />,
  search: <><circle cx="11" cy="11" r="6" /><path d="M20 20l-4.5-4.5" /></>,
};

export default function Icon({ name, className = '' }) {
  return (
    <svg
      className={`icon ${className}`.trim()}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name] || null}
    </svg>
  );
}
