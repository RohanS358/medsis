import { RotateCcw } from 'lucide-react'
import { Component, type ReactNode } from 'react'
import { Mark } from './ui.tsx'

/** If a page breaks, she sees words and a way on, never an empty window. The ambulance number does not depend on anything else working. */
export class Safe extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: !window.medsis }
  static getDerivedStateFromError() { return { broken: true } }
  componentDidCatch(e: Error) { console.error('page:', e) }
  render() {
    if (!this.state.broken) return this.props.children
    return <div className="login" role="alert"><div className="login-in"><Mark size={40} /><h1>Something went wrong</h1><p className="lead">Nothing you saved is lost.</p>
      <button className="btn primary" autoFocus onClick={() => location.reload()}><RotateCcw size={20} />Open Medsis again</button>
      <p className="note">In an emergency, call {localStorage.getItem('ambulance') || '102'}.</p></div></div>
  }
}
