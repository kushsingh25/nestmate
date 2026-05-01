import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import api from '../api/client'

export default function PoolDetail() {
  const { id } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [pool, setPool] = useState(null)
  const [messages, setMessages] = useState([])
  const [msgInput, setMsgInput] = useState('')
  const [loading, setLoading] = useState(true)
  const [compatibility, setCompatibility] = useState(null)

  const isMember = pool?.members?.some(m => m.userId === user?.id)

  useEffect(() => {
    if (!user) { navigate('/login'); return }
    Promise.all([
      api.get(`/pools/${id}`).then(r => setPool(r.data)),
      api.get(`/threads/${id}/messages`).then(r => setMessages(r.data.messages || [])).catch(() => {}),
      api.get(`/pools/compatibility/${id}`).then(r => setCompatibility(r.data)).catch(() => {}),
    ]).finally(() => setLoading(false))
  }, [id, user])

  const handleJoin = async () => {
    try {
      await api.post(`/pools/${id}/join`, { preferredCoRenters: pool.targetSize })
      const res = await api.get(`/pools/${id}`)
      setPool(res.data)
    } catch (err) { alert(err.response?.data?.error || 'Failed to join') }
  }

  const handleLeave = async () => {
    if (!confirm('Leave this pool?')) return
    try {
      await api.delete(`/pools/${id}/leave`)
      navigate('/pools')
    } catch (err) { alert(err.response?.data?.error || 'Failed to leave') }
  }

  const handleSend = async (e) => {
    e.preventDefault()
    if (!msgInput.trim()) return
    try {
      const res = await api.post(`/threads/${id}/messages`, { content: msgInput })
      setMessages(prev => [...prev, res.data])
      setMsgInput('')
    } catch (err) { alert(err.response?.data?.error || 'Failed to send') }
  }

  const handleVote = async (vote) => {
    try {
      const res = await api.post(`/pools/${id}/vote`, { vote })
      alert(res.data.message)
      const updated = await api.get(`/pools/${id}`)
      setPool(updated.data)
    } catch (err) { alert(err.response?.data?.error || 'Vote failed') }
  }

  if (loading) return <div className="page-container" style={{ padding: '48px 0', textAlign: 'center', color: 'var(--text-hint)' }}>Loading...</div>
  if (!pool) return null

  return (
    <div style={{ minHeight: '100vh', background: 'var(--warm-white)' }}>
      <div className="page-container" style={{ paddingTop: '32px', paddingBottom: '48px', maxWidth: '800px' }}>

        {/* Pool info */}
        <div className="card" style={{ padding: '24px', marginBottom: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h1 style={{ fontSize: '22px', fontWeight: '600', marginBottom: '6px' }}>
                {pool.listing ? pool.listing.title : `Open Pool — ${pool.preferredArea || 'Any area'}`}
              </h1>
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                {pool.type} pool · {pool.status} · {pool.currentSize}/{pool.targetSize} members
              </p>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              {!isMember && pool.status === 'active' && pool.currentSize < pool.targetSize && (
                <button className="btn-primary" onClick={handleJoin}>Join Pool</button>
              )}
              {isMember && <button className="btn-ghost" onClick={handleLeave} style={{ color: 'var(--red-text)' }}>Leave</button>}
            </div>
          </div>

          {pool.listing && (
            <div style={{ marginTop: '16px', padding: '12px', background: 'var(--sage-50)', borderRadius: 'var(--radius-sm)', fontSize: '13px' }}>
              <strong>Listing:</strong> {pool.listing.title} — ₹{pool.listing.rent?.toLocaleString()}/mo · {pool.listing.area}, {pool.listing.city}
            </div>
          )}

          <div style={{ marginTop: '16px' }}>
            <h3 style={{ fontSize: '14px', fontWeight: '500', marginBottom: '8px' }}>Members</h3>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {pool.members?.map(m => (
                <span key={m.id} className="badge-match" style={{ fontSize: '13px', padding: '5px 12px' }}>
                  {m.user?.name}
                </span>
              ))}
              {Array.from({ length: pool.targetSize - pool.currentSize }).map((_, i) => (
                <span key={`empty-${i}`} className="badge-neutral" style={{ fontSize: '13px', padding: '5px 12px' }}>
                  Open spot
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Voting */}
        {pool.status === 'pending_vote' && isMember && (
          <div className="card" style={{ padding: '20px', marginBottom: '16px', background: 'var(--amber-bg)' }}>
            <h3 style={{ fontSize: '15px', fontWeight: '500', marginBottom: '8px' }}>A member left — vote on what to do</h3>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button className="btn-primary" onClick={() => handleVote('proceed')}>Continue as-is</button>
              <button className="btn-secondary" onClick={() => handleVote('reopen')}>Reopen pool</button>
              <button className="btn-ghost" onClick={() => handleVote('disband')} style={{ color: 'var(--red-text)' }}>Disband</button>
            </div>
          </div>
        )}

        {/* ML Compatibility Breakdown */}
        {compatibility && compatibility.breakdown?.length > 0 && (
          <div className="card" style={{ padding: '24px', marginBottom: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '18px' }}>
              <span style={{ fontSize: '18px' }}>🧠</span>
              <h3 style={{ fontSize: '16px', fontWeight: '500' }}>Compatibility Breakdown</h3>
              <span style={{ marginLeft: 'auto', fontSize: '20px', fontWeight: '600',
                color: compatibility.overallScore >= 70 ? 'var(--sage-600)' : compatibility.overallScore >= 40 ? '#b8860b' : 'var(--red-text)' }}>
                {compatibility.overallScore}%
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {compatibility.breakdown.map(item => {
                const barColor = item.status === 'great' ? 'var(--sage-600)' : item.status === 'okay' ? '#b8860b' : '#c0392b'
                const statusEmoji = item.status === 'great' ? '✓' : item.status === 'okay' ? '~' : '✗'
                const statusBg = item.status === 'great' ? '#E8F5E9' : item.status === 'okay' ? 'var(--amber-bg)' : 'var(--red-bg)'
                return (
                  <div key={item.field}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontSize: '14px', fontWeight: '500', minWidth: '110px' }}>{item.label}</span>
                        <span style={{ fontSize: '11px', color: 'var(--text-hint)' }}>
                          You: <strong>{item.userValue?.replace(/_/g, ' ')}</strong>
                        </span>
                        <span style={{ fontSize: '11px', color: 'var(--text-hint)' }}>→</span>
                        <span style={{ fontSize: '11px', color: 'var(--text-hint)' }}>
                          Pool: <strong>{item.poolValue?.replace(/_/g, ' ')}</strong>
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontSize: '12px', fontWeight: '600', color: barColor }}>{item.matchPercent}%</span>
                        <span style={{ width: '20px', height: '20px', borderRadius: '50%', background: statusBg,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: '10px', fontWeight: '700', color: barColor }}>{statusEmoji}</span>
                      </div>
                    </div>
                    <div style={{ width: '100%', height: '4px', borderRadius: '2px', background: '#eee', overflow: 'hidden' }}>
                      <div style={{ width: `${item.matchPercent}%`, height: '100%', borderRadius: '2px', background: barColor, transition: 'width 0.4s' }} />
                    </div>
                    <div style={{ fontSize: '10px', color: 'var(--text-hint)', marginTop: '2px', textAlign: 'right' }}>
                      Weight: {Math.round(item.weight * 100)}%
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Chat */}
        {isMember && (
          <div className="card" style={{ padding: '24px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: '500', marginBottom: '16px' }}>Group Chat</h3>

            <div style={{ maxHeight: '400px', overflowY: 'auto', marginBottom: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {messages.length === 0 ? (
                <p style={{ color: 'var(--text-hint)', fontSize: '13px', textAlign: 'center', padding: '24px 0' }}>No messages yet. Start the conversation!</p>
              ) : messages.map(msg => (
                <div key={msg.id} style={{
                  padding: '10px 14px', borderRadius: 'var(--radius-sm)',
                  background: msg.senderId === user?.id ? 'var(--sage-100)' : '#f5f5f5',
                  alignSelf: msg.senderId === user?.id ? 'flex-end' : 'flex-start',
                  maxWidth: '75%',
                }}>
                  <p style={{ fontSize: '11px', fontWeight: '500', color: 'var(--sage-600)', marginBottom: '2px' }}>
                    {msg.sender?.name}
                  </p>
                  <p style={{ fontSize: '14px', color: 'var(--text-primary)' }}>{msg.content}</p>
                  <p style={{ fontSize: '10px', color: 'var(--text-hint)', marginTop: '4px' }}>
                    {new Date(msg.sentAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
              ))}
            </div>

            <form onSubmit={handleSend} style={{ display: 'flex', gap: '8px' }}>
              <input className="input" value={msgInput} onChange={e => setMsgInput(e.target.value)}
                placeholder="Type a message..." style={{ flex: 1 }} />
              <button className="btn-primary" type="submit">Send</button>
            </form>
          </div>
        )}
      </div>
    </div>
  )
}