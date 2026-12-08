import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import {
  Activity, ArrowUp, Bot, Command, LogOut, Menu, MessageSquarePlus,
  PanelLeftClose, Settings2, Sparkles, X,
} from 'lucide-react'
import { isSupabaseConfigured, supabase } from './lib/supabase'

type Sender = 'owner' | 'alex' | 'nova' | 'system'
type Message = {
  id: string
  sender: Sender
  content: string
  created_at: string
}
type Conversation = {
  id: string
  title: string
  kind: 'group' | 'private'
  agent_id: string | null
  created_at: string
}

function timeLabel(value: string) {
  return new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export default function App() {\n  const client = supabase
  const [session, setSession] = useState<Session | null>(null)
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signup')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [authError, setAuthError] = useState('')
  const [notice, setNotice] = useState('')
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [activeId, setActiveId] = useState('')
  const [messages, setMessages] = useState<Message[]>([])
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(false)
  const [isThinking, setIsThinking] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [chatError, setChatError] = useState('')

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setAuthError('')
    })
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!supabase || !session?.user.id) {
      setConversations([])
      setMessages([])
      setActiveId('')
      return
    }

    let cancelled = false
    const loadConversations = async () => {
      setLoading(true)
      const { data, error } = await supabase
        .from('conversations')
        .select('id,title,kind,agent_id,created_at')
        .order('created_at', { ascending: true })

      if (cancelled) return
      if (error) {
        setChatError(error.message)
        setLoading(false)
        return
      }

      let rows = (data ?? []) as Conversation[]
      if (rows.length === 0) {
        const { data: created, error: createError } = await supabase
          .from('conversations')
          .insert({ user_id: session.user.id, kind: 'group', title: 'Group Chat' })
          .select('id,title,kind,agent_id,created_at')
          .single()
        if (createError) {
          setChatError(createError.message)
          setLoading(false)
          return
        }
        rows = [created as Conversation]
      }

      setConversations(rows)
      setActiveId((current) => rows.some((item) => item.id === current)
        ? current
        : (rows.find((item) => item.kind === 'group') ?? rows[0]).id)
      setLoading(false)
    }

    void loadConversations()
    return () => { cancelled = true }
  }, [session?.user.id])

  const activeConversation = useMemo(
    () => conversations.find((item) => item.id === activeId) ?? null,
    [conversations, activeId],
  )

  useEffect(() => {
    if (!supabase || !activeId) {
      setMessages([])
      return
    }
    let cancelled = false
    const loadMessages = async () => {
      const { data, error } = await supabase
        .from('messages')
        .select('id,sender,content,created_at')
        .eq('conversation_id', activeId)
        .order('created_at', { ascending: true })
      if (cancelled) return
      if (error) {
        setChatError(error.message)
        return
      }
      setMessages((data ?? []) as Message[])
    }
    void loadMessages()
    return () => { cancelled = true }
  }, [activeId])

  async function handleAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    setAuthBusy(true)
    setAuthError('')
    setNotice('')
    const result = authMode === 'signup'
      ? await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { display_name: email.trim().split('@')[0] } },
        })
      : await supabase.auth.signInWithPassword({ email: email.trim(), password })

    setAuthBusy(false)
    if (result.error) {
      setAuthError(result.error.message)
      return
    }
    if (authMode === 'signup' && !result.data.session) {
      setNotice('Account created. Check your email to confirm your address, then sign in.')
    } else {
      setSession(result.data.session)
    }
  }

  async function handleSignOut() {
    if (!supabase) return
    await supabase.auth.signOut()
    setSession(null)
    setConversations([])
    setMessages([])
    setActiveId('')
  }

  async function createConversation() {
    if (!supabase || !session) return
    setChatError('')
    const { data, error } = await supabase
      .from('conversations')
      .insert({ user_id: session.user.id, kind: 'group', title: 'New conversation' })
      .select('id,title,kind,agent_id,created_at')
      .single()
    if (error) {
      setChatError(error.message)
      return
    }
    const created = data as Conversation
    setConversations((current) => [created, ...current])
    setActiveId(created.id)
    setDraft('')
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase || !session || !activeConversation || !draft.trim() || isThinking) return
    const content = draft.trim()
    setDraft('')
    setChatError('')
    setIsThinking(true)

    const { error: insertError } = await supabase.from('messages').insert({
      user_id: session.user.id,
      conversation_id: activeConversation.id,
      sender: 'owner',
      content,
      session_id: null,
      is_conclusion: false,
    })

    if (insertError) {
      setDraft(content)
      setChatError(insertError.message)
      setIsThinking(false)
      return
    }

    const { error: functionError } = await supabase.functions.invoke('duo-chat', {
      body: { conversationId: activeConversation.id },
    })

    const { data, error: reloadError } = await supabase
      .from('messages')
      .select('id,sender,content,created_at')
      .eq('conversation_id', activeConversation.id)
      .order('created_at', { ascending: true })

    if (!reloadError) setMessages((data ?? []) as Message[])
    if (functionError) {
      setChatError('Your message was saved, but the agent service did not respond. Try again later.')
    } else if (reloadError) {
      setChatError(reloadError.message)
    }
    setIsThinking(false)
  }

  if (!isSupabaseConfigured || !supabase) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <div className="auth-brand"><div className="brand-mark"><Command size={20} /></div><span>DUO<span className="brand-dot">.</span></span></div>
          <div className="auth-kicker"><Sparkles size={14} /> TWO MINDS. ONE SPACE.</div>
          <h1>Connect your workspace.</h1>
          <p className="auth-description">The interface is ready. Add the public Supabase project URL and anon key to the environment before signing in.</p>
          <div className="setup-note">Required: VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your local environment.</div>
        </div>
      </div>
    )
  }

  if (!session) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <div className="auth-brand"><div className="brand-mark"><Command size={20} /></div><span>DUO<span className="brand-dot">.</span></span></div>
          <div className="auth-kicker"><Sparkles size={14} /> TWO MINDS. ONE SPACE.</div>
          <h1>{authMode === 'signup' ? 'Create your workspace.' : 'Welcome back.'}</h1>
          <p className="auth-description">One question. Two perspectives. A clearer way forward.</p>
          <div className="auth-tabs">
            <button className={authMode === 'signup' ? 'selected' : ''} onClick={() => { setAuthMode('signup'); setAuthError(''); setNotice('') }}>Create account</button>
            <button className={authMode === 'signin' ? 'selected' : ''} onClick={() => { setAuthMode('signin'); setAuthError(''); setNotice('') }}>Sign in</button>
          </div>
          <form className="auth-form" onSubmit={handleAuth}>
            <label htmlFor="email">Email address</label>
            <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" required />
            <label htmlFor="password">Password</label>
            <input id="password" type="password" autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 6 characters" minLength={6} required />
            {authError && <div className="auth-error">{authError}</div>}
            {notice && <div className="auth-notice">{notice}</div>}
            <button className="auth-submit" type="submit" disabled={authBusy}>{authBusy ? 'Please wait…' : authMode === 'signup' ? 'Create account' : 'Sign in'} <ArrowUp size={17} /></button>
          </form>
          <p className="auth-footnote">Your conversations are private to your account.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : 'sidebar-closed'}`}>
        <div className="brand-row">
          <div className="brand-mark"><Command size={19} /></div>
          {sidebarOpen && <span className="brand-name">DUO<span>.</span></span>}
          <button className="icon-button sidebar-toggle" onClick={() => setSidebarOpen((value) => !value)} aria-label="Toggle sidebar">
            {sidebarOpen ? <PanelLeftClose size={18} /> : <Menu size={18} />}
          </button>
        </div>
        <button className="new-chat-button" onClick={createConversation}>
          <MessageSquarePlus size={17} /> {sidebarOpen && <span>New conversation</span>}
        </button>
        {sidebarOpen && <>
          <div className="sidebar-label">WORKSPACE</div>
          <div className="nav-item active"><Activity size={16} /> Overview</div>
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
              <div className="avatar user-avatar">{(session.user.email ?? 'U').slice(0, 1).toUpperCase()}</div>
              <div className="profile-copy"><strong>{session.user.email}</strong><span>Connected account</span></div>
              <button className="icon-button" onClick={handleSignOut} aria-label="Sign out"><LogOut size={16} /></button>
            </div>
            <div className="nav-item"><Settings2 size={16} /> Settings</div>
          </div>
        </>}
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="topbar-left">
            {!sidebarOpen && <button className="icon-button" onClick={() => setSidebarOpen(true)} aria-label="Open sidebar"><Menu size={18} /></button>}
            <span className="breadcrumb">Workspace</span><span className="crumb-slash">/</span><strong>Conversation</strong>
          </div>
          <div className="topbar-right">
            <div className="mode-pill"><span className="status-dot" /> DEMO MODE</div>
            <button className="icon-button" onClick={handleSignOut} aria-label="Sign out"><LogOut size={17} /></button>
          </div>
        </header>

        <section className="chat-area">
          <div className="chat-heading">
            <div className="eyebrow"><Sparkles size={13} /> TWO MINDS. ONE SPACE.</div>
            <h1>Think better, <span>together.</span></h1>
            <p>One question. Two perspectives. A clearer way forward.</p>
            <div className="agent-legend">
              <div className="legend-agent"><div className="avatar alex-avatar"><Bot size={16} /></div><div><strong>Alex</strong><span>Logic &amp; strategy</span></div></div>
              <div className="legend-divider" />
              <div className="legend-agent"><div className="avatar nova-avatar"><Sparkles size={16} /></div><div><strong>Nova</strong><span>Ideas &amp; creativity</span></div></div>
            </div>
          </div>

          <div className="messages">
            {loading && <div className="empty-state">Loading your conversations…</div>}
            {!loading && messages.length === 0 && <div className="empty-state">Your conversation starts here. Ask Alex and Nova anything.</div>}
            {messages.map((message) => {
              const isOwner = message.sender === 'owner'
              const isNova = message.sender === 'nova'
              return (
                <article key={message.id} className={`message-row ${isOwner ? 'user-row' : ''}`}>
                  {!isOwner && <div className={`avatar message-avatar ${isNova ? 'nova-avatar' : 'alex-avatar'}`}>{isNova ? <Sparkles size={16} /> : <Bot size={16} />}</div>}
                  <div className={`message-content ${isOwner ? 'user-message' : ''}`}>
                    <div className={`message-meta ${isOwner ? 'user-meta' : ''}`}><strong>{isOwner ? 'You' : message.sender === 'nova' ? 'Nova' : message.sender === 'system' ? 'DUO' : 'Alex'}</strong><time>{timeLabel(message.created_at)}</time></div>
                    <p>{message.content}</p>
                  </div>
                </article>
              )
            })}
            {isThinking && <div className="thinking-row"><div className="thinking-dot" /><span>Alex and Nova are thinking…</span></div>}
          </div>

          {chatError && <div className="chat-error">{chatError}<button onClick={() => setChatError('')} aria-label="Dismiss error"><X size={14} /></button></div>}

          <div className="composer-wrap">
            <form className="composer" onSubmit={sendMessage}>
              <textarea value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit() } }} placeholder="Ask Alex and Nova anything…" rows={2} />
              <div className="composer-footer">
                <span><Plus size={15} /> Both agents will respond</span>
                <button className="send-button" type="submit" disabled={!draft.trim() || isThinking || !activeConversation} aria-label="Send message"><ArrowUp size={18} /></button>
              </div>
            </form>
            <div className="composer-note">DUO can make mistakes. Check important information.</div>
          </div>
        </section>
      </main>
    </div>
  )
}
