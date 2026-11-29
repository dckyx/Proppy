/**
 * Granica błędów React — łapie awarie renderu w segmencie UI.
 */
"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";

type ErrorBoundaryProps = {
  children: ReactNode;
  fallback?: ReactNode;
  title?: string;
};

type ErrorBoundaryState = {
  error: Error | null;
};

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[ErrorBoundary]", error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      if (this.props.fallback) return this.props.fallback;
      return (
        <div
          role="alert"
          className="rounded-agency border border-red-500/25 bg-red-500/5 px-4 py-6 text-sm text-red-800"
        >
          <p className="font-semibold">
            {this.props.title ?? "Coś poszło nie tak"}
          </p>
          <p className="mt-1 text-red-700/80">
            {this.state.error.message || "Nieoczekiwany błąd interfejsu."}
          </p>
          <button
            type="button"
            className="mt-4 rounded-agency border border-red-500/30 px-3 py-1.5 text-xs font-medium transition hover:bg-red-500/10"
            onClick={() => this.setState({ error: null })}
          >
            Spróbuj ponownie
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
