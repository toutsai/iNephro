import React from 'react';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback || (
        <div className="error-fallback" role="alert">
          <p>系統發生錯誤，請重新整理頁面</p>
          <button type="button" className="solid-button" onClick={() => window.location.reload()}>
            重新整理
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default ErrorBoundary;
