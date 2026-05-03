import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import api from '../api/client'

// ── tiny debounce hook ─────────────────────────────────────────────────────────
function useDebounce(value, delay) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(t)
  }, [value, delay])
  return debounced
}

// ── SuggestPanel ───────────────────────────────────────────────────────────────
// Search listings and suggest one to the pool. Used by any member.
function SuggestPanel({ poolId, onSuggested }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [suggesting, setSuggesting] = useState(null)
  const [error, setError] = useState(null)
  const debouncedQuery = useDebounce(query, 500)

  useEffect(() => {
    if (!debouncedQuery.trim()) { setResults([]); return }
    setSearching(true)
    api.get(`/listings?area=${encodeURIComponent(debouncedQuery)}`)
      .then(r => setResults(r.data.filter(l => l.status === 'open').slice(0, 5)))
      .catch(() => setResults([]))
      .finally(() => setSearching(false))
  }, [debouncedQuery])

  const handleSuggest = async (listingId) => {
    setSuggesting(listingId)
    setError(null)
    try {
      const res = await api.post(`/pools/${poolId}/suggest`, { listingId })
      onSuggested(res.data)
      setQuery('')
      setResults([])
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to suggest listing')
    } finally {
      setSuggesting(null)
    }
  }

  return (
    <div>
      <input
        className="input"
        placeholder="Search listings by area or title…"
        value={query}
        onChange={e => setQuery(e.target.value)}
        style={{ width: '100%', marginBottom: '8px' }}
      />
      {error && <p style={{ fontSize: '12px', color: 'var(--red-text)', marginBottom: '8px' }}>{error}</p>}
      {searching && <p style={{ fontSize: '12px', color: 'var(--text-hint)' }}>Searching…</p>}
      {results.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {results.map(listing => (
            <div key={listing.id} style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              padding: '10px 12px', background: 'var(--warm-white)',
              border: '1px solid #E0DED8', borderRadius: 'var(--radius-sm)',
            }}>
              <div>
                <p style={{ fontSize: '13px', fontWeight: '500' }}>{listing.title}</p>
                <p style={{ fontSize: '11px', color: 'var(--text-hint)' }}>
                  {listing.area}, {listing.city} · ₹{listing.rent?.toLocaleString()}/mo
                </p>
              </div>
              <button
                className="btn-secondary"
                style={{ padding: '5px 12px', fontSize: '12px' }}
                onClick={() => handleSuggest(listing.id)}
                disabled={suggesting === listing.id}
              >
                {suggesting === listing.id ? 'Adding…' : 'Suggest'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// ── SuggestedListingCard ───────────────────────────────────────────────────────
function SuggestedListingCard({ suggestion, currentUserId, isLeader, poolId, onVote, onInterest, interestSent }) {
  const netVotes = suggestion.upvotes - suggestion.downvotes
  const myVote = suggestion.votes?.find(v => v.userId === currentUserId)?.vote

  return (
    <div style={{
      padding: '14px 16px', border: '1px solid #E0DED8',
      borderRadius: 'var(--radius-md)', background: '#fff',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px', flexWrap: 'wrap' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Link to={`/listings/${suggestion.listing.id}`} style={{ fontSize: '14px', fontWeight: '500', color: 'var(--text-primary)', textDecoration: 'none' }}>
            {suggestion.listing.title}
          </Link>
          <p style={{ fontSize: '12px', color: 'var(--text-hint)', marginTop: '2px' }}>
            {suggestion.listing.area}, {suggestion.listing.city} · ₹{suggestion.listing.rent?.toLocaleString()}/mo · {suggestion.listing.bhkType?.replace(/_/g, ' ')}
          </p>
          <p style={{ fontSize: '11px', color: 'var(--text-hint)', marginTop: '2px' }}>
            Suggested by {suggestion.suggester?.name}
          </p>
        </div>

        {/* Net vote score */}
        <div style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center',
          minWidth: '40px',
        }}>
          <span style={{
            fontSize: '18px', fontWeight: '700',
            color: netVotes > 0 ? 'var(--sage-600)' : netVotes < 0 ? 'var(--red-text)' : 'var(--text-hint)',
          }}>
            {netVotes > 0 ? '+' : ''}{netVotes}
          </span>
          <span style={{ fontSize: '10px', color: 'var(--text-hint)' }}>votes</span>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '8px', marginTop: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
        {/* Upvote */}
        <button
          onClick={() => onVote(suggestion.id, 'up')}
          style={{
            padding: '5px 12px', fontSize: '12px', border: '1px solid',
            borderColor: myVote === 'up' ? 'var(--sage-600)' : '#E0DED8',
            background: myVote === 'up' ? 'var(--sage-100)' : '#fff',
            color: myVote === 'up' ? 'var(--sage-700)' : 'var(--text-secondary)',
            borderRadius: '20px', cursor: 'pointer',
          }}
        >
          ▲ {suggestion.upvotes}
        </button>

        {/* Downvote */}
        <button
          onClick={() => onVote(suggestion.id, 'down')}
          style={{
            padding: '5px 12px', fontSize: '12px', border: '1px solid',
            borderColor: myVote === 'down' ? 'var(--red-text)' : '#E0DED8',
            background: myVote === 'down' ? 'var(--red-bg)' : '#fff',
            color: myVote === 'down' ? 'var(--red-text)' : 'var(--text-secondary)',
            borderRadius: '20px', cursor: 'pointer',
          }}
        >
          ▼ {suggestion.downvotes}
        </button>

        {/* Express Interest — only pool leader */}
        {isLeader && suggestion.listing.status === 'open' && (
          <button
            className="btn-primary"
            style={{ padding: '5px 14px', fontSize: '12px', marginLeft: 'auto' }}
            onClick={() => onInterest(suggestion.listing.id)}
            disabled={interestSent === suggestion.listing.id}
          >
            {interestSent === suggestion.listing.id ? '✓ Interest Sent' : '🏠 Express Interest'}
          </button>
        )}
      </div>
    </div>
  )
}

// ── Main PoolDetail ────────────────────────────────────────────────────────────
export default function PoolDetail() {
  const { id } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()

  const [pool, setPool] = useState(null)
  const [messages, setMessages] = useState([])
  const [msgInput, setMsgInput] = useState('')
  const [loading, setLoading] = useState(true)
  const [compatibility, setCompatibility] = useState(null)
  const [showSuggest, setShowSuggest] = useState(false)
  const [interestSent, setInterestSent] = useState(null) // listingId
  const [error, setError] = useState(null)

  const isMember = pool?.members?.some(m => m.userId === user?.id)
  const isLeader = pool?.leaderId === user?.id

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
    } catch (err) { setError(err.response?.data?.error || 'Failed to join') }
  }

  const handleLeave = async () => {
    if (!confirm('Leave this pool?')) return
    try {
      await api.delete(`/pools/${id}/leave`)
      navigate('/pools')
    } catch (err) { setError(err.response?.data?.error || 'Failed to leave') }
  }

  const handleSend = async (e) => {
    e.preventDefault()
    if (!msgInput.trim()) return
    try {
      const res = await api.post(`/threads/${id}/messages`, { content: msgInput })
      setMessages(prev => [...prev, res.data])
      setMsgInput('')
    } catch (err) { setError(err.response?.data?.error || 'Failed to send') }
  }

  const handleVote = async (vote) => {
    try {
      const res = await api.post(`/pools/${id}/vote`, { vote })
      alert(res.data.message)
      const updated = await api.get(`/pools/${id}`)
      setPool(updated.data)
    } catch (err) { setError(err.response?.data?.error || 'Vote failed') }
  }

  const handleSuggestionVote = async (suggestionId, vote) => {
    try {
      const res = await api.post(`/pools/${id}/suggestions/${suggestionId}/vote`, { vote })
      // Update the suggestion in state
      setPool(prev => ({
        ...prev,
        suggestedListings: prev.suggestedListings.map(s =>
          s.id === suggestionId ? { ...res.data, votes: res.data.votes } : s
        ),
      }))
    } catch (err) { setError(err.response?.data?.error || 'Vote failed') }
  }

  const handleSuggested = (newSuggestion) => {
    setPool(prev => ({
      ...prev,
      suggestedListings: [...(prev.suggestedListings || []), newSuggestion],
    }))
    setShowSuggest(false)
  }

  const handleExpressInterest = async (listingId) => {
    try {
      await api.post(`/pools/${id}/interest`, { listingId })
      setInterestSent(listingId)
    } catch (err) { setError(err.response?.data?.error || 'Failed to send interest') }
  }

  if (loading) return <div className="page-container" style={{ padding: '48px 0', textAlign: 'center', color: 'var(--text-hint)' }}>Loading...</div>
  if (!pool) return null

  // Sort suggested listings by net votes desc
  const sortedSuggestions = [...(pool.suggestedListings || [])].sort(
    (a, b) => (b.upvotes - b.downvotes) - (a.upvotes - a.downvotes)
  )

  return (
    <div style={{ minHeight: '100vh', background: 'var(--warm-white)' }}>
      <div className="page-container" style={{ paddingTop: '32px', paddingBottom: '48px', maxWidth: '800px' }}>

        {error && (
          <div style={{ padding: '10px 14px', background: 'var(--red-bg)', borderRadius: 'var(--radius-sm)', marginBottom: '16px', fontSize: '13px', color: 'var(--red-text)' }}>
            {error}
          </div>
        )}

        {/* Completed banner */}
        {pool.status === 'completed' && (
          <div style={{ padding: '14px 18px', background: '#E8F5E9', border: '1px solid #A5D6A7',
            borderRadius: 'var(--radius-md)', marginBottom: '16px', fontSize: '14px', color: '#2E7D32', fontWeight: '500' }}>
            🎉 This pool has been accepted for a listing! Your group has found a home.
          </div>
        )}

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
              {pool.leader && (
                <p style={{ fontSize: '12px', color: 'var(--text-hint)', marginTop: '2px' }}>
                  Leader: <strong>{pool.leader.name}</strong>{isLeader ? ' (you)' : ''}
                </p>
              )}
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {!isMember && pool.status === 'active' && pool.currentSize < pool.targetSize && (
                <button className="btn-primary" onClick={handleJoin}>Join Pool</button>
              )}
              {isMember && <button className="btn-ghost" onClick={handleLeave} style={{ color: 'var(--red-text)' }}>Leave</button>}
            </div>
          </div>

          {/* Linked listing info + owner contact */}
          {pool.listing && (
            <div style={{ marginTop: '16px', padding: '12px', background: 'var(--sage-50)', borderRadius: 'var(--radius-sm)', fontSize: '13px' }}>
              <div style={{ marginBottom: '6px' }}>
                <strong>Listing:</strong>{' '}
                <Link to={`/listings/${pool.listing.id}`} style={{ color: 'var(--sage-700)' }}>
                  {pool.listing.title}
                </Link>
                {' '}— ₹{pool.listing.rent?.toLocaleString()}/mo · {pool.listing.area}, {pool.listing.city}
              </div>
              {pool.listing.owner && (
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                  <strong>Owner:</strong> {pool.listing.owner.name} ·{' '}
                  <a href={`mailto:${pool.listing.owner.email}`} style={{ color: 'var(--sage-700)' }}>
                    {pool.listing.owner.email}
                  </a>
                </div>
              )}
            </div>
          )}

          {/* Members */}
          <div style={{ marginTop: '16px' }}>
            <h3 style={{ fontSize: '14px', fontWeight: '500', marginBottom: '8px' }}>Members</h3>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {pool.members?.map(m => (
                <span key={m.id} className="badge-match" style={{ fontSize: '13px', padding: '5px 12px' }}>
                  {m.user?.name}{m.userId === pool.leaderId ? ' 👑' : ''}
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

        {/* Exit voting */}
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
                        <span style={{ fontSize: '11px', color: 'var(--text-hint)' }}>You: <strong>{item.userValue?.replace(/_/g, ' ')}</strong></span>
                        <span style={{ fontSize: '11px', color: 'var(--text-hint)' }}>→</span>
                        <span style={{ fontSize: '11px', color: 'var(--text-hint)' }}>Pool: <strong>{item.poolValue?.replace(/_/g, ' ')}</strong></span>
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

        {/* Suggested Listings (open pools only) */}
        {pool.type === 'open' && isMember && (
          <div className="card" style={{ padding: '24px', marginBottom: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', gap: '8px' }}>
              <div>
                <h3 style={{ fontSize: '16px', fontWeight: '500', marginBottom: '2px' }}>Suggested Listings</h3>
                <p style={{ fontSize: '12px', color: 'var(--text-hint)' }}>
                  Members can suggest properties. Vote on them — the leader can then express interest.
                </p>
              </div>
              <button className="btn-secondary" style={{ padding: '7px 14px', fontSize: '13px' }}
                onClick={() => setShowSuggest(s => !s)}>
                {showSuggest ? 'Cancel' : '+ Suggest a listing'}
              </button>
            </div>

            {showSuggest && (
              <div style={{ marginBottom: '16px', padding: '14px', background: 'var(--sage-50)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--sage-400)' }}>
                <p style={{ fontSize: '13px', fontWeight: '500', marginBottom: '8px', color: 'var(--sage-800)' }}>Search for a listing to suggest</p>
                <SuggestPanel poolId={id} onSuggested={handleSuggested} />
              </div>
            )}

            {sortedSuggestions.length === 0 ? (
              <p style={{ fontSize: '13px', color: 'var(--text-hint)', textAlign: 'center', padding: '16px 0' }}>
                No listings suggested yet. Be the first!
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {sortedSuggestions.map(s => (
                  <SuggestedListingCard
                    key={s.id}
                    suggestion={s}
                    currentUserId={user?.id}
                    isLeader={isLeader}
                    poolId={id}
                    onVote={handleSuggestionVote}
                    onInterest={handleExpressInterest}
                    interestSent={interestSent}
                  />
                ))}
              </div>
            )}

            {isLeader && sortedSuggestions.length > 0 && (
              <p style={{ fontSize: '11px', color: 'var(--text-hint)', marginTop: '12px' }}>
                As the pool leader, you can express interest in any listing whenever you're ready — regardless of vote count.
              </p>
            )}
          </div>
        )}

        {/* Express Interest on anchored listing — pool leader only */}
        {pool.type === 'anchored' && pool.listing && pool.listing.status === 'open' && isLeader && pool.status === 'active' && (
          <div className="card" style={{ padding: '20px', marginBottom: '16px', background: 'var(--sage-50)', border: '1px solid var(--sage-400)' }}>
            <h3 style={{ fontSize: '15px', fontWeight: '500', marginBottom: '6px' }}>Ready to go ahead?</h3>
            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '12px' }}>
              As the pool leader, you can send an interest request to the listing owner at any time. They'll see your group details on their dashboard.
            </p>
            <button
              className="btn-primary"
              onClick={() => handleExpressInterest(pool.listing.id)}
              disabled={interestSent === pool.listing.id}
            >
              {interestSent === pool.listing.id ? '✓ Interest Sent to Owner' : '🏠 Express Interest to Owner'}
            </button>
          </div>
        )}

        {/* Group Chat */}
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
                  <p style={{ fontSize: '11px', fontWeight: '500', color: 'var(--sage-600)', marginBottom: '2px' }}>{msg.sender?.name}</p>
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
