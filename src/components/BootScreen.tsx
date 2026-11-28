import { Component, type ReactNode } from "react";

export function BootScreen({ label = "Opening Studio…" }: { label?: string }) {
  return <div className="lvn-boot" role="status">
    <div className="lvn-boot-inner">
      <img className="lvn-boot-mark" src="/lvnchat.svg" width={54} height={54} alt="" />
      <strong className="lvn-boot-word">lvnchat.</strong>
      <p className="lvn-boot-label">{label}</p>
      <div className="lvn-boot-dots" aria-hidden="true"><i /><i /><i /></div>
    </div>
  </div>;
}

export class StartupBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <main className="lvn-boot">
      <div className="lvn-boot-inner">
        <img width={54} height={54} src="/lvnchat.svg" alt="LvnChat" />
        <p role="alert">LvnChat couldn’t open this page.</p>
        <button className="lvn-boot-retry" onClick={() => window.location.reload()}>Reload</button>
      </div>
    </main>;
  }
}
