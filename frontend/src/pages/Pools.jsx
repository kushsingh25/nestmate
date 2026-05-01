import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import api from '../api/client'

export default function Pools() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [pools, setPools] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [showCreate, setShowCreate] = useState(false)
  const [mlMode, setMlMode] = useState(true)
  const [createForm, setCreateForm] = useState({
    targetSize: 3, bhkPref: 'two_bhk', budgetPerHead: '', preferredArea: '',
  })

  useEffect(() => {
    if (!user) { setLoading(false); return }
    const endpoint = mlMode ? '/pools/ml-scores' : '/pools'
    api.get(endpoint)
      .then(r => setPools(r.data))
      .catch(e => {
        // Fallback to basic scoring if ML unavailable
        if (mlMode) {
          api.get('/pools').then(r => setPools(r.data)).catch(() => setError('Failed to load pools'))
        } else {
          setError(e.response?.data?.error || 'Failed to load pools')
        }
      })
      .finally(() => setLoading(false))
  }, [user, mlMode])

  const handleCreate = async (e) => {
    e.preventDefault()
    try {
      const res = await api.post('/pools', createForm)
      navigate(`/pools/${res.data.id}`)
    } catch (err) { setError(err.response?.data?.error || 'Failed to create pool') }
  }

  const scoreColor = (score) => score >= 70 ? 'var(--sage-600)' : score >= 40 ? 'var(--amber-text)' : 'var(--red-text)'

  if (!user) return (
    <div className="page-container" style={{ padding: '80px 0', textAlign: 'center' }}>
      <h2 style={{ fontSize: '22px', marginBottom: '12px' }}>Log in to browse pools</h2>
      <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>Pools require a habit profile to calculate compatibility scores.</p>
      <button className="btn-primary" onClick={() => navigate('/login')}>Log in</button>
    </div>
  )

  return (
    <div style={{ minHeight: '100vh', background: 'var(--warm-white)' }}>
      <div className="page-container" style={{ paddingTop: '32px', paddingBottom: '48px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '12px' }}>
          <h1 style={{ fontSize: '28px', fontWeight: '600' }}>Flatmate Pools</h1>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button className={mlMode ? 'btn-secondary' : 'btn-ghost'} onClick={() => { setMlMode(!mlMode); setLoading(true) }}
              style={{ padding: '7px 14px', fontSize: '12px' }}>
              {mlMode ? '🧠 ML Scoring' : '📊 Basic Scoring'}
            </button>
            <button className="btn-primary" onClick={() => setShowCreate(!showCreate)}>
              {showCreate ? 'Cancel' : '+ Create Pool'}
            </button>
          </div>
        </div>

        {mlMode && (
          <div style={{ padding: '10px 14px', background: 'var(--sage-50)', borderRadius: 'var(--radius-sm)',
            marginBottom: '16px', fontSize: '12px', color: 'var(--sage-800)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            🧠 Using ML engine — weighted cosine similarity + k-means clustering. Pools in your cluster are prioritised.
          </div>
        )}

        {error && <div className="error-banner" style={{ marginBottom: '16px' }}>{error}</div>}

        {showCreate && (
          <form onSubmit={handleCreate} className="card" style={{ padding: '20px', marginBottom: '20px' }}>
            <h3 style={{ fontSize: '16px', fontWeight: '500', marginBottom: '16px' }}>Create an Open Pool</h3>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
              <input className="input" placeholder="Preferred Area" required value={createForm.preferredArea}
                onChange={e => setCreateForm({ ...createForm, preferredArea: e.target.value })} style={{ flex: '1 1 180px' }} />
              <input className="input" type="number" placeholder="Budget/head ₹" required value={createForm.budgetPerHead}
                onChange={e => setCreateForm({ ...createForm, budgetPerHead: e.target.value })} style={{ flex: '0 1 130px' }} />
              <select className="input" value={createForm.bhkPref} onChange={e => setCreateForm({ ...createForm, bhkPref: e.target.value })}
                style={{ flex: '0 1 120px' }}>
                <option value="room">Room</option>
                <option value="one_bhk">1 BHK</option>
                <option value="two_bhk">2 BHK</option>
                <option value="three_bhk">3 BHK</option>
              </select>
              <input className="input" type="number" placeholder="Group size" min="2" max="8" required value={createForm.targetSize}
                onChange={e => setCreateForm({ ...createForm, targetSize: parseInt(e.target.value) })} style={{ flex: '0 1 100px' }} />
            </div>
            <button className="btn-primary" type="submit">Create Pool</button>
          </form>
        )}

        {loading ? (
          <p style={{ color: 'var(--text-hint)', textAlign: 'center', padding: '48px 0' }}>Loading pools...</p>
        ) : pools.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '48px 0' }}>
            <p style={{ color: 'var(--text-hint)', marginBottom: '12px' }}>No open pools available right now.</p>
            <p style={{ fontSize: '13px', color: 'var(--text-hint)' }}>Create one to start finding flatmates!</p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: '16px' }}>
            {pools.map(pool => (
              <Link to={`/pools/${pool.id}`} key={pool.id} style={{ textDecoration: 'none' }}>
                <div className="card" style={{ padding: '20px', transition: 'box-shadow 0.15s' }}
                  onMouseEnter={e => e.currentTarget.style.boxShadow = '0 4px 16px rgba(0,0,0,0.1)'}
                  onMouseLeave={e => e.currentTarget.style.boxShadow = 'var(--shadow-card)'}>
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
                      width: '48px', height: '48px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                      background: 'var(--sage-100)', fontSize: '16px', fontWeight: '600', color: scoreColor(pool.finalScore),
                    }}>
                      {pool.finalScore}
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginBottom: '12px' }}>
                    <span className="badge-match">Habit: {pool.habitScore}</span>
                    <span className="badge-neutral">Arrangement: {pool.arrangementScore}</span>
                    {pool.clusterMatch != null && (
                      pool.clusterMatch
                        ? <span style={{ display: 'inline-block', padding: '3px 10px', background: '#E8F5E9', color: '#2E7D32', borderRadius: '20px', fontSize: '11px', fontWeight: '500' }}>✓ Same Cluster</span>
                        : <span className="badge-neutral">Different Cluster</span>
                    )}
                    {pool.budgetPerHead && <span className="badge-neutral">₹{pool.budgetPerHead}/head</span>}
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