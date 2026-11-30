import React from 'react';

/** Keeps a failure inside one chapter from taking down the page. */
export class ErrorBoundary extends React.Component<{ fallback: React.ReactNode; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: unknown) { console.error('Chapter failed to render:', error); }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}
