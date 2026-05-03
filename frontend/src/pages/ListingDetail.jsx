import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import api from '../api/client'

export default function ListingDetail() {
  const { id } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [listing, setListing] = useState(null)
  const [loading, setLoading] = useState(true)
  const [reviewForm, setReviewForm] = useState({ rating: 5, comment: '' })
  const [reviewMsg, setReviewMsg] = useState(null)
  const [interestSent, setInterestSent] = useState(false)
  const [interestLoading, setInterestLoading] = useState(false)

  useEffect(() => {
    api.get(`/listings/${id}`)
      .then(r => setListing(r.data))
      .catch(() => navigate('/listings'))
      .finally(() => setLoading(false))
  }, [id])

  const handleSave = async () => {
    try { await api.post(`/listings/${id}/save`); alert('Listing saved!') }
    catch { alert('Already saved or not logged in') }
  }

  const handleInterest = async () => {
    if (!user) { navigate('/login'); return }
    setInterestLoading(true)
    try {
      await api.post(`/listings/${id}/interest`)
      setInterestSent(true)
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to send interest')
    } finally {
      setInterestLoading(false)
    }
  }

  const handleReview = async (e) => {
    e.preventDefault()
    try {
      const res = await api.post(`/listings/${id}/reviews`, reviewForm)
      setListing(prev => ({ ...prev, reviews: [res.data, ...prev.reviews] }))
      setReviewForm({ rating: 5, comment: '' })
      setReviewMsg(null)
    } catch (err) { setReviewMsg(err.response?.data?.error || 'Failed to submit review') }
  }

  const bhkLabel = { one_bhk: '1 BHK', two_bhk: '2 BHK', three_bhk: '3 BHK', room: 'Room' }

  if (loading) return <div className="page-container" style={{ padding: '48px 0', textAlign: 'center', color: 'var(--text-hint)' }}>Loading...</div>
  if (!listing) return null

  const isOwner = user?.id === listing.owner?.id

  return (
    <div style={{ minHeight: '100vh', background: 'var(--warm-white)' }}>
      <div className="page-container" style={{ paddingTop: '32px', paddingBottom: '48px', maxWidth: '800px' }}>

        {listing.isFlagged && (
          <div style={{ padding: '12px 16px', background: 'var(--red-bg)', border: '1px solid var(--red-border)',
            borderRadius: 'var(--radius-sm)', marginBottom: '20px', fontSize: '13px', color: 'var(--red-text)' }}>
            ⚠ This listing has been flagged by our fraud detection system (score: {listing.fraudScore?.toFixed(2)}). Proceed with caution.
          </div>
        )}

        {/* ML Trust Analysis */}
        {listing.fraudScore != null && (
          <div className="card" style={{ padding: '20px', marginBottom: '20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '14px' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <path d="M12 3L4 6.5V12c0 4 3.5 7.5 8 9 4.5-1.5 8-5 8-9V6.5L12 3Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round"/>
                <path d="M8.5 12l2.5 2.5L15.5 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
              <h3 style={{ fontSize: '14px', fontWeight: '500' }}>ML Trust Analysis</h3>
              <span style={{ fontSize: '11px', color: 'var(--text-hint)', marginLeft: 'auto' }}>Powered by Isolation Forest</span>
            </div>
            {(() => {
              const pct = Math.round(listing.fraudScore * 100)
              const trustPct = 100 - pct
              const color = pct <= 20 ? 'var(--sage-600)' : pct <= 50 ? '#b8860b' : 'var(--red-text)'
              const bg = pct <= 20 ? 'var(--sage-100)' : pct <= 50 ? 'var(--amber-bg)' : 'var(--red-bg)'
              const label = pct <= 20 ? 'High Trust' : pct <= 50 ? 'Moderate Risk' : 'High Risk'
              return (
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ fontSize: '22px', fontWeight: '600', color }}>{trustPct}% Trust Score</span>
                    <span style={{ fontSize: '12px', fontWeight: '500', color, background: bg, padding: '4px 10px', borderRadius: '12px' }}>{label}</span>
                  </div>
                  <div style={{ width: '100%', height: '8px', borderRadius: '4px', background: '#eee', overflow: 'hidden', marginBottom: '12px' }}>
                    <div style={{ width: `${trustPct}%`, height: '100%', borderRadius: '4px', background: color, transition: 'width 0.5s' }} />
                  </div>
                  <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', fontSize: '12px', color: 'var(--text-secondary)' }}>
                    <span>Fraud Score: <strong>{listing.fraudScore.toFixed(4)}</strong></span>
                    <span>Threshold: <strong>0.50</strong></span>
                    <span>Status: <strong>{listing.isFlagged ? 'Flagged' : 'Passed'}</strong></span>
                  </div>
                </div>
              )
            })()}
          </div>
        )}

        {/* Main listing info */}
        <div className="card" style={{ padding: '24px', marginBottom: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
            <div>
              <h1 style={{ fontSize: '24px', fontWeight: '600', marginBottom: '6px' }}>{listing.title}</h1>
              <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                {listing.area}, {listing.city} · {bhkLabel[listing.bhkType]} · Up to {listing.maxOccupants} people
              </p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <p style={{ fontSize: '24px', fontWeight: '600', color: 'var(--sage-600)' }}>₹{listing.rent?.toLocaleString()}</p>
              <p style={{ fontSize: '12px', color: 'var(--text-hint)' }}>per month</p>
            </div>
          </div>

          <p style={{ fontSize: '14px', color: 'var(--text-primary)', lineHeight: '1.6', marginBottom: '16px' }}>{listing.description}</p>

          {/* Owner info */}
          <div style={{ padding: '12px', background: 'var(--sage-50)', borderRadius: 'var(--radius-sm)', marginBottom: '16px', fontSize: '13px' }}>
            <strong>Listed by:</strong> {listing.owner?.name}
            {listing.owner?.email && (
              <span style={{ marginLeft: '10px', color: 'var(--sage-700)' }}>
                <a href={`mailto:${listing.owner.email}`} style={{ color: 'var(--sage-700)' }}>{listing.owner.email}</a>
              </span>
            )}
          </div>

          {/* Status badge */}
          {listing.status !== 'open' && (
            <div style={{ padding: '8px 12px', background: listing.status === 'filled' ? '#E8F5E9' : 'var(--amber-bg)',
              borderRadius: 'var(--radius-sm)', marginBottom: '16px', fontSize: '13px',
              color: listing.status === 'filled' ? '#2E7D32' : '#b8860b' }}>
              {listing.status === 'filled' ? '✓ This listing has been filled' : `Status: ${listing.status}`}
            </div>
          )}

          {/* Action buttons */}
          {!isOwner && (
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              {/* Save */}
              {user && (
                <button className="btn-secondary" onClick={handleSave} style={{ padding: '8px 18px' }}>
                  ♡ Save
                </button>
              )}

              {/* Find Flatmates — goes to pools filtered by THIS listing */}
              <button
                className="btn-secondary"
                onClick={() => navigate(`/pools?listing_id=${id}`)}
                style={{ padding: '8px 18px' }}
              >
                👥 Find Flatmates
              </button>

              {/* Interested — individual interest, shown to lister on dashboard */}
              {listing.status === 'open' && (
                <button
                  className="btn-primary"
                  onClick={handleInterest}
                  disabled={interestSent || interestLoading}
                  style={{ padding: '8px 18px' }}
                >
                  {interestSent ? '✓ Interest Sent' : interestLoading ? 'Sending...' : '🏠 Interested'}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Reviews */}
        <div className="card" style={{ padding: '24px', marginBottom: '20px' }}>
          <h3 style={{ fontSize: '16px', fontWeight: '500', marginBottom: '16px' }}>
            Reviews ({listing.reviews?.length || 0})
          </h3>

          {listing.reviews?.length === 0 && (
            <p style={{ fontSize: '13px', color: 'var(--text-hint)', marginBottom: '16px' }}>No reviews yet.</p>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '20px' }}>
            {listing.reviews?.map(review => (
              <div key={review.id} style={{ padding: '12px', background: 'var(--warm-white)', borderRadius: 'var(--radius-sm)', border: '1px solid #E0DED8' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                  <span style={{ fontSize: '13px', fontWeight: '500' }}>{review.reviewer?.name}</span>
                  <span style={{ fontSize: '13px', color: 'var(--sage-600)' }}>{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</span>
                </div>
                {review.comment && <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>{review.comment}</p>}
                <p style={{ fontSize: '11px', color: 'var(--text-hint)', marginTop: '4px' }}>{new Date(review.createdAt).toLocaleDateString()}</p>
              </div>
            ))}
          </div>

          {/* Leave a review */}
          {user && !isOwner && (
            <div>
              <h4 style={{ fontSize: '14px', fontWeight: '500', marginBottom: '10px' }}>Leave a review</h4>
              {reviewMsg && (
                <div style={{ padding: '8px 12px', background: 'var(--red-bg)', borderRadius: 'var(--radius-sm)', fontSize: '12px', color: 'var(--red-text)', marginBottom: '10px' }}>
                  {reviewMsg}
                </div>
              )}
              <form onSubmit={handleReview} style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {[1,2,3,4,5].map(n => (
                    <button key={n} type="button"
                      onClick={() => setReviewForm(f => ({ ...f, rating: n }))}
                      style={{ fontSize: '20px', background: 'none', border: 'none', cursor: 'pointer',
                        color: n <= reviewForm.rating ? 'var(--sage-600)' : '#ccc' }}>★</button>
                  ))}
                </div>
                <textarea className="input" placeholder="Write a comment (optional)" value={reviewForm.comment}
                  onChange={e => setReviewForm(f => ({ ...f, comment: e.target.value }))}
                  style={{ resize: 'vertical', minHeight: '80px' }} />
                <button className="btn-primary" type="submit" style={{ alignSelf: 'flex-start' }}>Submit Review</button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
