import { Component, type ErrorInfo, type ReactNode } from 'react';

interface State {
  error: Error | null;
}

/** Keeps a rendering error in one view from taking down the whole app (and audio keeps running). */
export class ErrorBoundary extends Component<{ children: ReactNode; label?: string }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[EchoLive] UI error', this.props.label ?? '', error, info.componentStack);
  }

  render(): ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <div className="h-full w-full flex items-center justify-center p-8">
        <div className="glass-panel rounded-2xl p-6 max-w-lg text-center space-y-3">
          <div className="font-display tracking-[0.06em] text-pink-300">SOMETHING WENT WRONG{this.props.label ? ` IN ${this.props.label.toUpperCase()}` : ''}</div>
          <p className="text-xs text-slate-300">Audio playback is not affected. Your library and sets are saved.</p>
          <pre className="text-[13px] font-mono text-slate-400 whitespace-pre-wrap text-left max-h-40 overflow-auto bg-black/40 rounded p-2">{this.state.error.message}</pre>
          <button className="glass-btn-3d glass-btn-sm glass-cat-mixing rounded-lg px-3 py-1.5 text-xs font-mono" onClick={() => this.setState({ error: null })}>
            TRY AGAIN
          </button>
        </div>
      </div>
    );
  }
}
