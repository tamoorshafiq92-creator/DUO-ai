import { FormEvent, useMemo, useState } from 'react'
import { Activity, ArrowUp, Bot, ChevronDown, CircleHelp, Command, Menu, MessageSquarePlus, MoreHorizontal, PanelLeftClose, Plus, Settings2, Sparkles, SquarePen, X } from 'lucide-react'
import { isSupabaseConfigured } from './lib/supabase'

type Agent = 'Alex' | 'Nova'
type Message = { id: string; role: 'user' | 'agent'; agent?: Agent; content: string; time: string }
type Conversation = { id: string; title: string; messages: Message[] }

const starterMessage: Message = {
  id: 'welcome',
  role: 'agent',
  agent: 'Alex',
  content: "I'm Alex. I focus on logic, structure, and clear reasoning. Nova will bring a different perspective when you start a conversation.",
  time: 'Now',
}

const initialConversation: Conversation = {
  id: 'main',
  title: 'Your first conversation',
  messages: [starterMessage],
}

function makeReply(agent: Agent, prompt: string): string {
  if (agent === 'Alex') {
    return `Let's break that down logically: “${prompt}” is the starting point. First, we should identify the goal, then separate what we know from what we still need to figure out.`
  }
  return `A different angle: we could explore a few creative approaches to “${prompt}”. The strongest idea may come from combining a simple first version with one distinctive feature.`
}

export default function App() {
  const [conversations, setConversations] = useState<Conversation[]>([initialConversation])
  const [activeId, setActiveId] = useState('main')
  const [draft, setDraft] = useState('')
  const [isThinking, setIsThinking] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [showInfo, setShowInfo] = useState(false)

  const activeConversation = useMemo(
    () => conversations.find((conversation) => conversation.id === activeId) ?? conversations[0],
    [activeId, conversations],
  )

  function updateMessages(nextMessages: Message[]) {
    setConversations((current) => current.map((conversation) =>
      conversation.id === activeId ? { ...conversation, messages: nextMessages } : conversation,
    ))
  }

  function createConversation() {
    const id = crypto.randomUUID()
    setConversations((current) => [{ id, title: 'New conversation', messages: [] }, ...current])
    setActiveId(id)
    setDraft('')
  }

  function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const content = draft.trim()
    if (!content || isThinking || !activeConversation) return

    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: 'user',
      content,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    }
    const title = content.length > 30 ? content.slice(0, 30) + '…' : content
    const nextMessages = [...activeConversation.messages, userMessage]
    setConversations((current) => current.map((conversation) =>
      conversation.id === activeId ? { ...conversation, title: conversation.messages.length ? conversation.title : title, messages: nextMessages } : conversation,
    ))
    setDraft('')
    setIsThinking(true)

    window.setTimeout(() => {
      const replies: Message[] = (['Alex', 'Nova'] as Agent[]).map((agent) => ({
        id: crypto.randomUUID(),
        role: 'agent',
        agent,
        content: makeReply(agent, content),
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      }))
      setConversations((current) => current.map((conversation) =>
        conversation.id === activeId ? { ...conversation, messages: [...conversation.messages, ...replies] } : conversation,
      ))
      setIsThinking(false)
    }, 900)
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : 'sidebar-closed'}`}>
        <div className="brand-row">
          <div className="brand-mark"><Command size={19} /></div>
          {sidebarOpen && <span className="brand-name">DUO<span>.</span></span>}
          <button className="icon-button sidebar-toggle" onClick={() => setSidebarOpen(!sidebarOpen)} aria-label="Toggle sidebar">
            {sidebarOpen ? <PanelLeftClose size={18} /> : <Menu size={18} />}
          </button>
        </div>
        <button className="new-chat-button" onClick={createConversation}>
          <MessageSquarePlus size={17} /> {sidebarOpen && <span>New conversation</span>}
          {sidebarOpen && <kbd>⌘ K</kbd>}
        </button>
        {sidebarOpen && (
          <>
            <div className="sidebar-label">WORKSPACE</div>
            <button className="nav-item active"><Activity size={16} /> Overview</button>
            <div className="sidebar-label recent-label">RECENT</div>
            <div className="conversation-list">
              {conversations.map((conversation) => (
                <button key={conversation.id} className={`conversation-item ${conversation.id === activeId ? 'selected' : ''}`} onClick={() => setActiveId(conversation.id)}>
                  <MessageSquarePlus size={15} /><span>{conversation.title}</span>
                </button>
              ))}
            </div>
            <div className="sidebar-bottom">
              <div className="profile-card">
                <div className="avatar user-avatar">T</div>
                <div className="profile-copy"><strong>Your workspace</strong><span>Demo account</span></div>
                <MoreHorizontal size={17} />
              </div>
              <button className="nav-item"><Settings2 size={16} /> Settings</button>
            </div>
          </>
        )}
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="topbar-left">
            {!sidebarOpen && <button className="icon-button" onClick={() => setSidebarOpen(true)} aria-label="Open sidebar"><Menu size={18} /></button>}
            <span className="breadcrumb">Workspace</span><span className="crumb-slash">/</span><strong>Conversation</strong>
          </div>
          <div className="topbar-right">
            <div className="mode-pill"><span className="status-dot" /> DEMO MODE</div>
            <button className="icon-button" onClick={() => setShowInfo(!showInfo)} aria-label="About demo mode"><CircleHelp size={18} /></button>
          </div>
        </header>

        {showInfo && (
          <div className="info-banner">
            <span>This version uses clearly labelled sample replies. Your messages are only held in this browser session for now.</span>
            <button className="icon-button" onClick={() => setShowInfo(false)} aria-label="Close information"><X size={16} /></button>
          </div>
        )}

        <section className="chat-area">
          <div className="chat-heading">
            <div className="eyebrow"><Sparkles size={13} /> TWO MINDS. ONE SPACE.</div>
            <h1>Think better, <span>together.</span></h1>
            <p>One question. Two perspectives. A clearer way forward.</p>
            <div className="agent-legend">
              <div className="legend-agent"><div className="avatar alex-avatar"><Bot size={16} /></div><div><strong>Alex</strong><span>Logic & strategy</span></div></div>
              <div className="legend-divider" />
              <div className="legend-agent"><div className="avatar nova-avatar"><Sparkles size={16} /></div><div><strong>Nova</strong><span>Ideas & creativity</span></div></div>
            </div>
          </div>

          <div className="messages">
            {activeConversation?.messages.map((message) => (
              <article key={message.id} className={`message-row ${message.role === 'user' ? 'user-row' : ''}`}>
                {message.role === 'agent' && <div className={`avatar message-avatar ${message.agent === 'Nova' ? 'nova-avatar' : 'alex-avatar'}`}>{message.agent === 'Nova' ? <Sparkles size={16} /> : <Bot size={16} />}</div>}
                <div className={`message-content ${message.role === 'user' ? 'user-message' : ''}`}>
                  {message.role === 'agent' && <div className="message-meta"><strong>{message.agent}</strong><span>{message.agent === 'Alex' ? 'LOGIC & STRATEGY' : 'IDEAS & CREATIVITY'}</span><time>{message.time}</time></div>}
                  {message.role === 'user' && <div className="message-meta user-meta"><strong>You</strong><time>{message.time}</time></div>}
                  <p>{message.content}</p>
                </div>
              </article>
            ))}
            {isThinking && <div className="thinking-row"><div className="thinking-dot" /><span>Alex and Nova are thinking…</span></div>}
          </div>

          <div className="composer-wrap">
            <form className="composer" onSubmit={sendMessage}>
              <textarea value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit() } }} placeholder="Ask Alex and Nova anything…" rows={2} />
              <div className="composer-footer">
                <span><Plus size={15} /> <span>Both agents will respond</span></span>
                <button className="send-button" type="submit" disabled={!draft.trim() || isThinking} aria-label="Send message"><ArrowUp size={18} /></button>
              </div>
            </form>
            <div className="composer-note">DUO can make mistakes. Check important information.</div>
          </div>
        </section>
      </main>
    </div>
  )
}
