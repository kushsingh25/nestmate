import { useState, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import api from '../api/client'

const STATUS_COLORS = {
  pending:  { bg: 'var(--amber-bg)', color: '#b8860b' },
  open:     { bg: 'var(--sage-100)', color: 'var(--sage-700)' },
  filled:   { bg: '#E8F5E9', color: '#2E7D32' },
  removed:  { bg: 'var(--red-bg)', color: 'var(--red-text)' },
}

const INTEREST_STATUS_COLORS = {
  pending:  { bg: 'var(--amber-bg)', color: '#b8860b' },
  accepted: { bg: '#E8F5E9', color: '#2E7D32' },
  rejected: { bg: 'var(--red-bg)', color: 'var(--red-text)' },
}

export default function ListerDashboard() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [listings, setListings] = useState([])
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState(null) // interestId
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!user) { navigate('/login'); return }
    if (user.role === 'seeker') { navigate('/'); return }

    api.get('/listings/mine')
      .then(r => setListings(r.data))
      .catch(() => setError('Failed to load dashboard'))
      .finally(() => setLoading(false))
  }, [user])

  const handleInterestAction = async (listingId, interestId, status) => {
    const confirmMsg = status === 'accepted'
      ? 'Accept this interest? The listing will be marked as filled and the pool (if any) will be marked as completed.'
      : 'Reject this interest request?'
    if (!confirm(confirmMsg)) return

    setActionLoading(interestId)
    setError(null)
    try {
      await api.post(`/listings/${listingId}/interests/${interestId}/${status === 'accepted' ? 'accept' : 'reject'}`, {})
      // Refresh dashboard data
      const res = await api.get('/listings/mine')
      setListings(res.data)
    } catch (err) {
      setError(err.response?.data?.error || 'Action failed')
    } finally {
      setActionLoading(null)
    }
  }

  if (!user) return null
  if (loading) return <div className="page-container" style={{ padding: '48px 0', textAlign: 'center', color: 'var(--text-hint)' }}>Loading dashboard...</div>

  const totalInterests = listings.reduce((sum, l) => sum + (l.interests?.length || 0), 0)
  const totalPending = listings.reduce((sum, l) => sum + (l.interests?.filter(i => i.status === 'pending').length || 0), 0)

  return (
    <div style={{ minHeight: '100vh', background: 'var(--warm-white)' }}>
      <div className="page-container" style={{ paddingTop: '32px', paddingBottom: '48px' }}>

        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h1 style={{ fontSize: '28px', fontWeight: '600', marginBottom: '4px' }}>Lister Dashboard</h1>
            <p style={{ fontSize: '13px', color: 'var(--text-hint)' }}>
              {listings.length} listing{listings.length !== 1 ? 's' : ''} · {totalInterests} interest request{totalInterests !== 1 ? 's' : ''}
              {totalPending > 0 && <span style={{ color: '#b8860b', marginLeft: '6px' }}>({totalPending} pending)</span>}
            </p>
          </div>
          <Link to="/listings/new">
            <button className="btn-primary">+ New Listing</button>
          </Link>
        </div>

        {error && (
          <div style={{ padding: '10px 14px', background: 'var(--red-bg)', borderRadius: 'var(--radius-sm)', marginBottom: '16px', fontSize: '13px', color: 'var(--red-text)' }}>
            {error}
          </div>
        )}

        {listings.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '64px 0' }}>
            <p style={{ fontSize: '16px', color: 'var(--text-hint)', marginBottom: '12px' }}>You haven't posted any listings yet.</p>
            <Link to="/listings/new">
              <button className="btn-primary">Post your first listing</button>
            </Link>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {listings.map(listing => (
              <div key={listing.id} className="card" style={{ padding: '24px' }}>

                {/* Listing header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px', flexWrap: 'wrap' }}>
                      <Link to={`/listings/${listing.id}`} style={{ fontSize: '17px', fontWeight: '600', color: 'var(--text-primary)', textDecoration: 'none' }}>
                        {listing.title}
                      </Link>
                      <span style={{
                        fontSize: '11px', fontWeight: '500', padding: '2px 10px', borderRadius: '20px',
                        background: STATUS_COLORS[listing.status]?.bg || '#eee',
                        color: STATUS_COLORS[listing.status]?.color || '#333',
                      }}>
                        {listing.status}
                      </span>
                      {listing.isFlagged && (
                        <span style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '20px', background: 'var(--red-bg)', color: 'var(--red-text)' }}>
                          ⚠ Flagged
                        </span>
                      )}
                    </div>
                    <p style={{ fontSize: '13px', color: 'var(--text-hint)' }}>
                      {listing.area}, {listing.city} · ₹{listing.rent?.toLocaleString()}/mo · {listing.bhkType?.replace(/_/g, ' ')}
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <span style={{ fontSize: '12px', color: 'var(--text-hint)', padding: '4px 10px', background: 'var(--sage-50)', borderRadius: '20px' }}>
                      {listing._count?.pools || 0} pool{listing._count?.pools !== 1 ? 's' : ''}
                    </span>
                    <span style={{ fontSize: '12px', color: 'var(--text-hint)', padding: '4px 10px', background: 'var(--sage-50)', borderRadius: '20px' }}>
                      {listing._count?.reviews || 0} review{listing._count?.reviews !== 1 ? 's' : ''}
                    </span>
                  </div>
                </div>

                {/* Interest requests */}
                {listing.interests?.length === 0 ? (
                  <div style={{ padding: '14px', background: 'var(--warm-white)', borderRadius: 'var(--radius-sm)', border: '1px dashed #E0DED8', textAlign: 'center' }}>
                    <p style={{ fontSize: '13px', color: 'var(--text-hint)' }}>No interest requests yet</p>
                  </div>
                ) : (
                  <div>
                    <h4 style={{ fontSize: '13px', fontWeight: '500', color: 'var(--text-secondary)', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                      Interest Requests ({listing.interests.length})
                    </h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {listing.interests.map(interest => (
                        <div key={interest.id} style={{
                          padding: '14px 16px', border: '1px solid #E0DED8',
                          borderRadius: 'var(--radius-sm)', background: '#fff',
                        }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
                            <div style={{ flex: 1, minWidth: 0 }}>

                              {/* Type badge */}
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', flexWrap: 'wrap' }}>
                                <span style={{
                                  fontSize: '10px', fontWeight: '600', padding: '2px 8px', borderRadius: '20px', textTransform: 'uppercase',
                                  background: interest.type === 'pool' ? 'var(--sage-100)' : '#EDE7F6',
                                  color: interest.type === 'pool' ? 'var(--sage-800)' : '#4A148C',
                                }}>
                                  {interest.type === 'pool' ? '👥 Pool' : '👤 Individual'}
                                </span>
                                <span style={{
                                  fontSize: '10px', fontWeight: '500', padding: '2px 8px', borderRadius: '20px',
                                  background: INTEREST_STATUS_COLORS[interest.status]?.bg,
                                  color: INTEREST_STATUS_COLORS[interest.status]?.color,
                                }}>
                                  {interest.status}
                                </span>
                                <span style={{ fontSize: '11px', color: 'var(--text-hint)' }}>
                                  {new Date(interest.createdAt).toLocaleDateString()}
                                </span>
                              </div>

                              {/* Sender info */}
                              <p style={{ fontSize: '13px', fontWeight: '500', marginBottom: '2px' }}>
                                {interest.user?.name}
                                {interest.type === 'pool' && interest.pool?.leader?.id === interest.user?.id ? ' (pool leader)' : ''}
                              </p>
                              <p style={{ fontSize: '12px', color: 'var(--text-hint)', marginBottom: '6px' }}>
                                <a href={`mailto:${interest.user?.email}`} style={{ color: 'var(--sage-700)' }}>{interest.user?.email}</a>
                              </p>

                              {/* Pool details */}
                              {interest.type === 'pool' && interest.pool && (
                                <div style={{ padding: '8px 10px', background: 'var(--sage-50)', borderRadius: 'var(--radius-sm)', fontSize: '12px' }}>
                                  <p style={{ marginBottom: '4px' }}>
                                    <strong>Group:</strong> {interest.pool.members?.length}/{interest.pool.targetSize} members
                                    {interest.pool.budgetPerHead && ` · ₹${interest.pool.budgetPerHead.toLocaleString()}/head`}
                                    {interest.pool.preferredArea && ` · ${interest.pool.preferredArea}`}
                                  </p>
                                  <p style={{ color: 'var(--text-hint)' }}>
                                    Members: {interest.pool.members?.map(m => m.user?.name).join(', ')}
                                  </p>
                                  <Link to={`/pools/${interest.pool.id}`} style={{ fontSize: '11px', color: 'var(--sage-700)', textDecoration: 'underline', marginTop: '4px', display: 'inline-block' }}>
                                    View pool →
                                  </Link>
                                </div>
                              )}
                            </div>

                            {/* Action buttons — only for pending */}
                            {interest.status === 'pending' && (
                              <div style={{ display: 'flex', gap: '8px', flexShrink: 0, flexWrap: 'wrap' }}>
                                <button
                                  className="btn-primary"
                                  style={{ padding: '6px 14px', fontSize: '12px' }}
                                  onClick={() => handleInterestAction(listing.id, interest.id, 'accepted')}
                                  disabled={actionLoading === interest.id}
                                >
                                  {actionLoading === interest.id ? '…' : '✓ Accept'}
                                </button>
                                <button
                                  className="btn-ghost"
                                  style={{ padding: '6px 14px', fontSize: '12px', color: 'var(--red-text)' }}
                                  onClick={() => handleInterestAction(listing.id, interest.id, 'rejected')}
                                  disabled={actionLoading === interest.id}
                                >
                                  ✕ Reject
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
