import { Component, type ReactNode } from 'react'

/** One broken layer should not end the journey. */
export class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <section className="failed ground-shop">
        <p>This part of the journey did not load. Your click carries on below.</p>
      </section>
    )
  }
}
