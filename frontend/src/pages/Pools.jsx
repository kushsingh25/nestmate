import { useState, useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import api from '../api/client'

// ── tiny debounce ──────────────────────────────────────────────────────────────
function useDebounce(value, delay) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(t)
  }, [value, delay])
  return debounced
}

const BHK_LABELS = { room: 'Room', one_bhk: '1 BHK', two_bhk: '2 BHK', three_bhk: '3 BHK' }

// ── SuggestedPool card shown inside the create form ───────────────────────────
function SuggestedPoolCard({ pool, onJoin, joining }) {
  const scoreColor = (s) =>
    s >= 70 ? 'var(--sage-600)' : s >= 40 ? 'var(--amber-text)' : 'var(--red-text)'

  return (
    <div style={{
      border: '1px solid var(--sage-400)',
      borderRadius: 'var(--radius-md)',
      padding: '14px 16px',
      background: 'var(--sage-50)',
      display: 'flex',
      alignItems: 'flex-start',
      gap: '14px',
    }}>
      {/* Score circle */}
      <div style={{
        width: '46px', height: '46px', borderRadius: '50%', flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: '#fff', border: '1.5px solid var(--sage-400)',
        fontSize: '14px', fontWeight: '700', color: scoreColor(pool.searchScore),
      }}>
        {pool.searchScore}
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ fontSize: '14px', fontWeight: '500', marginBottom: '3px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {pool.preferredArea || 'Any area'} · {BHK_LABELS[pool.bhkPref] || pool.bhkPref || '—'}
        </p>
        <p style={{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>
          {pool.currentSize}/{pool.targetSize} members
          {pool.budgetPerHead ? ` · ₹${pool.budgetPerHead.toLocaleString()}/head` : ''}
        </p>

        {/* Match reasons */}
        {pool.matchReasons?.length > 0 && (
          <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', marginBottom: '8px' }}>
            {pool.matchReasons.map((r, i) => (
              <span key={i} style={{
                fontSize: '10px', padding: '2px 8px',
                background: 'var(--sage-100)', color: 'var(--sage-800)',
                borderRadius: '20px', fontWeight: '500',
              }}>{r}</span>
            ))}
          </div>
        )}

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            className="btn-primary"
            style={{ padding: '6px 14px', fontSize: '12px' }}
            onClick={() => onJoin(pool.id)}
            disabled={joining === pool.id}
          >
            {joining === pool.id ? 'Joining…' : 'Join this pool'}
          </button>
          <Link to={`/pools/${pool.id}`} style={{ fontSize: '12px', color: 'var(--sage-600)', textDecoration: 'underline' }}>
            View details
          </Link>
        </div>
      </div>
    </div>
  )
}

// ── Main Pools page ───────────────────────────────────────────────────────────
export default function Pools() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  // If listing_id is in the URL we're in "find flatmates for this listing" mode
  const listingId = searchParams.get('listing_id')

  const [pools, setPools] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [mlMode, setMlMode] = useState(true)

  // Create-pool form
  const [showCreate, setShowCreate] = useState(false)
  const [createForm, setCreateForm] = useState({
    targetSize: 3,
    bhkPref: 'two_bhk',
    budgetPerHead: '',
    preferredArea: '',
  })

  // Smart-suggestions state (only for open pool creation, not anchored)
  const [suggestions, setSuggestions] = useState([])
  const [suggestLoading, setSuggestLoading] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [joining, setJoining] = useState(null)

  // ── Load pool list ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!user) { setLoading(false); return }

    // When listing_id is present always use basic scoring (anchored pools only)
    if (listingId) {
      api.get(`/pools?listing_id=${listingId}`)
        .then(r => setPools(r.data))
        .catch(e => setError(e.response?.data?.error || 'Failed to load pools'))
        .finally(() => setLoading(false))
      return
    }

    const endpoint = mlMode ? '/pools/ml-scores' : '/pools'
    api.get(endpoint)
      .then(r => setPools(r.data))
      .catch(e => {
        if (mlMode) {
          api.get('/pools').then(r => setPools(r.data)).catch(() => setError('Failed to load pools'))
        } else {
          setError(e.response?.data?.error || 'Failed to load pools')
        }
      })
      .finally(() => setLoading(false))
  }, [user, mlMode, listingId])

  // ── Debounced form values for smart search ──────────────────────────────────
  const debouncedArea   = useDebounce(createForm.preferredArea, 500)
  const debouncedBudget = useDebounce(createForm.budgetPerHead, 500)
  const debouncedSize   = useDebounce(createForm.targetSize, 500)
  const debouncedBhk    = useDebounce(createForm.bhkPref, 300)

  // ── Fire search as user fills the create form (open pools only) ─────────────
  useEffect(() => {
    if (!showCreate || dismissed || listingId) return

    const hasEnough = debouncedArea.trim() || debouncedBudget
    if (!hasEnough) { setSuggestions([]); return }

    setSuggestLoading(true)
    const params = new URLSearchParams()
    if (debouncedArea.trim()) params.set('area', debouncedArea.trim())
    if (debouncedBudget)       params.set('budgetPerHead', debouncedBudget)
    if (debouncedSize)         params.set('targetSize', debouncedSize)
    if (debouncedBhk)          params.set('bhkPref', debouncedBhk)

    api.get(`/pools/search?${params.toString()}`)
      .then(r => setSuggestions(r.data))
      .catch(() => setSuggestions([]))
      .finally(() => setSuggestLoading(false))
  }, [showCreate, dismissed, listingId, debouncedArea, debouncedBudget, debouncedSize, debouncedBhk])

  // Reset suggestions when form closes
  useEffect(() => {
    if (!showCreate) { setSuggestions([]); setDismissed(false) }
  }, [showCreate])

  // ── Handlers ────────────────────────────────────────────────────────────────
  const handleCreate = async (e) => {
    e.preventDefault()
    try {
      // If we're in listing mode, create an anchored pool
      const body = listingId
        ? { listingId, targetSize: createForm.targetSize }
        : createForm
      const res = await api.post('/pools', body)
      navigate(`/pools/${res.data.id}`)
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create pool')
    }
  }

  const handleJoinSuggested = async (poolId) => {
    setJoining(poolId)
    try {
      await api.post(`/pools/${poolId}/join`, {})
      navigate(`/pools/${poolId}`)
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to join pool')
      setJoining(null)
    }
  }

  const scoreColor = (score) =>
    score >= 70 ? 'var(--sage-600)' : score >= 40 ? 'var(--amber-text)' : 'var(--red-text)'

  // ── Auth guard ──────────────────────────────────────────────────────────────
  if (!user) return (
    <div className="page-container" style={{ padding: '80px 0', textAlign: 'center' }}>
      <h2 style={{ fontSize: '22px', marginBottom: '12px' }}>Log in to browse pools</h2>
      <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
        Pools require a habit profile to calculate compatibility scores.
      </p>
      <button className="btn-primary" onClick={() => navigate('/login')}>Log in</button>
    </div>
  )

  const showSuggestions = showCreate && !dismissed && !listingId && (suggestLoading || suggestions.length > 0)

  return (
    <div style={{ minHeight: '100vh', background: 'var(--warm-white)' }}>
      <div className="page-container" style={{ paddingTop: '32px', paddingBottom: '48px' }}>

        {/* Header */}
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          marginBottom: '24px', flexWrap: 'wrap', gap: '12px',
        }}>
          <div>
            <h1 style={{ fontSize: '28px', fontWeight: '600', marginBottom: '4px' }}>
              {listingId ? 'Flatmate Pools for this Listing' : 'Flatmate Pools'}
            </h1>
            {listingId && (
              <p style={{ fontSize: '13px', color: 'var(--text-hint)' }}>
                Showing pools anchored to this property ·{' '}
                <span style={{ color: 'var(--sage-600)', cursor: 'pointer', textDecoration: 'underline' }}
                  onClick={() => navigate('/pools')}>
                  Browse all pools
                </span>
              </p>
            )}
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            {/* ML toggle — only when not in listing mode */}
            {!listingId && (
              <button
                className={mlMode ? 'btn-secondary' : 'btn-ghost'}
                onClick={() => { setMlMode(!mlMode); setLoading(true) }}
                style={{ padding: '7px 14px', fontSize: '12px' }}
              >
                {mlMode ? '🧠 ML Scoring' : '📊 Basic Scoring'}
              </button>
            )}
            <button className="btn-primary" onClick={() => setShowCreate(!showCreate)}>
              {showCreate ? 'Cancel' : listingId ? '+ Create Pool for this Listing' : '+ Create Pool'}
            </button>
          </div>
        </div>

        {!listingId && mlMode && (
          <div style={{
            padding: '10px 14px', background: 'var(--sage-50)',
            borderRadius: 'var(--radius-sm)', marginBottom: '16px',
            fontSize: '12px', color: 'var(--sage-800)', display: 'flex', alignItems: 'center', gap: '6px',
          }}>
            🧠 Using ML engine — weighted cosine similarity + k-means clustering. Pools in your cluster are prioritised.
          </div>
        )}

        {error && <div className="error-banner" style={{ marginBottom: '16px' }}>{error}</div>}

        {/* ── Create Pool Form ──────────────────────────────────────────────── */}
        {showCreate && (
          <div className="card" style={{ padding: '20px', marginBottom: '20px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: '500', marginBottom: '4px' }}>
              {listingId ? 'Create a Pool for this Listing' : 'Create an Open Pool'}
            </h3>
            <p style={{ fontSize: '12px', color: 'var(--text-hint)', marginBottom: '16px' }}>
              {listingId
                ? 'Set a target group size and create a pool anchored to this property.'
                : 'Fill in your preferences — we\'ll show existing pools that match before you create a new one.'}
            </p>

            <form onSubmit={handleCreate}>
              {listingId ? (
                // Anchored pool — only needs group size
                <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap' }}>
                  <input
                    className="input"
                    type="number"
                    placeholder="Group size"
                    min="2" max="8"
                    required
                    value={createForm.targetSize}
                    onChange={e => setCreateForm({ ...createForm, targetSize: parseInt(e.target.value) })}
                    style={{ flex: '0 1 120px' }}
                  />
                  <p style={{ fontSize: '12px', color: 'var(--text-hint)' }}>people including yourself</p>
                </div>
              ) : (
                // Open pool — full form
                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
                  <input
                    className="input"
                    placeholder="Preferred Area"
                    required
                    value={createForm.preferredArea}
                    onChange={e => setCreateForm({ ...createForm, preferredArea: e.target.value })}
                    style={{ flex: '1 1 180px' }}
                  />
                  <input
                    className="input"
                    type="number"
                    placeholder="Budget/head ₹"
                    required
                    value={createForm.budgetPerHead}
                    onChange={e => setCreateForm({ ...createForm, budgetPerHead: e.target.value })}
                    style={{ flex: '0 1 130px' }}
                  />
                  <select
                    className="input"
                    value={createForm.bhkPref}
                    onChange={e => setCreateForm({ ...createForm, bhkPref: e.target.value })}
                    style={{ flex: '0 1 120px' }}
                  >
                    <option value="room">Room</option>
                    <option value="one_bhk">1 BHK</option>
                    <option value="two_bhk">2 BHK</option>
                    <option value="three_bhk">3 BHK</option>
                  </select>
                  <input
                    className="input"
                    type="number"
                    placeholder="Group size"
                    min="2" max="8"
                    required
                    value={createForm.targetSize}
                    onChange={e => setCreateForm({ ...createForm, targetSize: parseInt(e.target.value) })}
                    style={{ flex: '0 1 100px' }}
                  />
                </div>
              )}

              {/* Smart suggestion panel — open pools only */}
              {showSuggestions && (
                <div style={{
                  marginBottom: '16px',
                  border: '1px solid var(--sage-400)',
                  borderRadius: 'var(--radius-md)',
                  overflow: 'hidden',
                }}>
                  <div style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    padding: '10px 14px', background: 'var(--sage-100)',
                    borderBottom: '1px solid var(--sage-400)',
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '16px' }}>🔍</span>
                      <span style={{ fontSize: '13px', fontWeight: '500', color: 'var(--sage-800)' }}>
                        {suggestLoading
                          ? 'Looking for matching pools…'
                          : `${suggestions.length} existing pool${suggestions.length !== 1 ? 's' : ''} match your preferences`}
                      </span>
                    </div>
                    <button type="button" onClick={() => setDismissed(true)} style={{
                      fontSize: '11px', color: 'var(--text-hint)',
                      background: 'none', border: 'none', cursor: 'pointer', padding: '2px 6px',
                    }}>
                      No thanks ✕
                    </button>
                  </div>

                  {suggestLoading ? (
                    <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-hint)', fontSize: '13px' }}>
                      Searching…
                    </div>
                  ) : (
                    <div style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {suggestions.map(pool => (
                        <SuggestedPoolCard key={pool.id} pool={pool} onJoin={handleJoinSuggested} joining={joining} />
                      ))}
                    </div>
                  )}

                  {!suggestLoading && suggestions.length > 0 && (
                    <div style={{
                      padding: '8px 14px', background: 'var(--sage-50)',
                      borderTop: '1px solid var(--sage-400)',
                      fontSize: '11px', color: 'var(--text-secondary)',
                    }}>
                      Not what you're looking for? Scroll down to create your own pool anyway.
                    </div>
                  )}
                </div>
              )}

              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <button className="btn-primary" type="submit">
                  {listingId ? 'Create Pool' : 'Create New Pool'}
                </button>
                {!listingId && suggestions.length > 0 && !dismissed && (
                  <span style={{ fontSize: '12px', color: 'var(--text-hint)' }}>
                    or join one of the {suggestions.length} matching pool{suggestions.length !== 1 ? 's' : ''} above
                  </span>
                )}
              </div>
            </form>
          </div>
        )}

        {/* ── Pool list ─────────────────────────────────────────────────────── */}
        {loading ? (
          <p style={{ color: 'var(--text-hint)', textAlign: 'center', padding: '48px 0' }}>Loading pools…</p>
        ) : pools.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '48px 0' }}>
            <p style={{ color: 'var(--text-hint)', marginBottom: '12px' }}>
              {listingId ? 'No pools for this listing yet.' : 'No open pools available right now.'}
            </p>
            <p style={{ fontSize: '13px', color: 'var(--text-hint)' }}>
              {listingId ? 'Create one to start finding flatmates for this property!' : 'Create one to start finding flatmates!'}
            </p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '16px' }}>
            {pools.map(pool => (
              <Link to={`/pools/${pool.id}`} key={pool.id} style={{ textDecoration: 'none' }}>
                <div
                  className="card"
                  style={{ padding: '20px', transition: 'box-shadow 0.15s' }}
                  onMouseEnter={e => e.currentTarget.style.boxShadow = '0 4px 16px rgba(0,0,0,0.1)'}
                  onMouseLeave={e => e.currentTarget.style.boxShadow = 'var(--shadow-card)'}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                    <div>
                      <h3 style={{ fontSize: '15px', fontWeight: '500', marginBottom: '4px' }}>
                        {pool.listing ? pool.listing.title : `Open Pool — ${pool.preferredArea || 'Any area'}`}
                      </h3>
                      <p style={{ fontSize: '12px', color: 'var(--text-hint)' }}>
                        {pool.type} · {pool.currentSize}/{pool.targetSize} members · {pool.status}
                      </p>
                    </div>
                    <div style={{
                      width: '48px', height: '48px', borderRadius: '50%',
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      background: 'var(--sage-100)', fontSize: '16px', fontWeight: '600',
                      color: scoreColor(pool.finalScore ?? pool.score),
                    }}>
                      {pool.finalScore ?? pool.score ?? '—'}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '12px' }}>
                    {pool.habitScore != null && <span className="badge-match">Habit: {pool.habitScore}</span>}
                    {pool.arrangementScore != null && <span className="badge-neutral">Arrangement: {pool.arrangementScore}</span>}
                    {pool.clusterMatch != null && (
                      pool.clusterMatch
                        ? <span style={{ display: 'inline-block', padding: '3px 10px', background: '#E8F5E9', color: '#2E7D32', borderRadius: '20px', fontSize: '11px', fontWeight: '500' }}>✓ Same Cluster</span>
                        : <span className="badge-neutral">Different Cluster</span>
                    )}
                    {pool.budgetPerHead && <span className="badge-neutral">₹{pool.budgetPerHead.toLocaleString()}/head</span>}
                  </div>

                  <div style={{ fontSize: '12px', color: 'var(--text-hint)' }}>
                    Members: {pool.members?.map(m => m.user?.name).join(', ')}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
