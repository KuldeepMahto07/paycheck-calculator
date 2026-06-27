"use client";

/**
 * ErrorBoundary: prevents a WebGL/runtime failure from blanking the whole page.
 * On error it renders an accessible DOM fallback (which also keeps content
 * available to users on unsupported GPUs).
 */

import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  readonly children: ReactNode;
  readonly fallback?: ReactNode;
}

interface State {
  readonly hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  override state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // Hook for telemetry; never throw from here.
    // eslint-disable-next-line no-console
    console.error("[Aether] render error:", error, info.componentStack);
  }

  override render(): ReactNode {
    if (this.state.hasError) {
      return (
        this.props.fallback ?? (
          <div role="alert" style={{ padding: "2rem", maxWidth: 640, margin: "0 auto" }}>
            <h1>Something went wrong rendering the experience.</h1>
            <p>The interactive layer failed to load, but the content is still available.</p>
          </div>
        )
      );
    }
    return this.props.children;
  }
}
