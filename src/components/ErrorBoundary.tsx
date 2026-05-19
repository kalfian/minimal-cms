import { Component, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: { componentStack?: string | null }): void {
    // eslint-disable-next-line no-console
    console.error('CMS error boundary caught:', error, info);
  }

  reload = (): void => {
    this.setState({ error: null });
    if (typeof window !== 'undefined') window.location.reload();
  };

  override render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="flex h-full items-center justify-center bg-ink-950 p-8">
          <div className="max-w-lg rounded-xl border border-rose-900/60 bg-ink-925 p-6 shadow-panel">
            <div className="eyebrow mb-2 inline-flex items-center gap-1.5 text-rose-300">
              <span aria-hidden className="h-1 w-1 rounded-full bg-rose-400" />
              Runtime error
            </div>
            <h1 className="mb-3 font-serif text-2xl font-semibold leading-tight tracking-editorial text-cream-50">
              Something broke.
            </h1>
            <p className="mb-4 font-mono text-[12.5px] leading-relaxed text-cream-300">{this.state.error.message}</p>
            <details className="mb-5 rounded-md border border-rule bg-ink-950/60 p-3">
              <summary className="cursor-pointer font-mono text-[11px] uppercase tracking-[0.12em] text-cream-500 hover:text-cream-300">
                Stack trace
              </summary>
              <pre className="mt-3 max-h-64 overflow-auto rounded bg-ink-975 p-3 font-mono text-[10.5px] leading-relaxed text-cream-400">
                {this.state.error.stack ?? '(no stack)'}
              </pre>
            </details>
            <button type="button" onClick={this.reload} className="btn-accent">
              Reload app
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
