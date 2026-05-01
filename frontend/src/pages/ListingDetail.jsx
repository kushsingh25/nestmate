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

  useEffect(() => {
    api.get(`/listings/${id}`).then(r => setListing(r.data)).catch(() => navigate('/listings')).finally(() => setLoading(false))
  }, [id])

  const handleSave = async () => {
    try { await api.post(`/listings/${id}/save`); alert('Listing saved!') }
    catch { alert('Already saved or not logged in') }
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

        <div className="card" style={{ padding: '28px', marginBottom: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h1 style={{ fontSize: '24px', fontWeight: '600', marginBottom: '6px' }}>{listing.title}</h1>
              <p style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>{listing.area}, {listing.city}</p>
            </div>
            <span style={{ fontSize: '28px', fontWeight: '700', color: 'var(--sage-800)' }}>
              ₹{listing.rent.toLocaleString()}<span style={{ fontSize: '14px', fontWeight: '400', color: 'var(--text-hint)' }}>/mo</span>
            </span>
          </div>

          <div style={{ display: 'flex', gap: '8px', margin: '16px 0', flexWrap: 'wrap' }}>
            <span className="badge-neutral">{bhkLabel[listing.bhkType]}</span>
            <span className="badge-neutral">Max {listing.maxOccupants} people</span>
            <span className="badge-neutral">{listing.status}</span>
            {listing._count?.savedBy > 0 && <span className="badge-match">{listing._count.savedBy} saved</span>}
          </div>

          <p style={{ fontSize: '14px', color: 'var(--text-secondary)', lineHeight: '1.7', marginBottom: '20px' }}>
            {listing.description}
          </p>

          <div style={{ fontSize: '13px', color: 'var(--text-hint)', marginBottom: '16px' }}>
            Listed by <strong style={{ color: 'var(--text-primary)' }}>{listing.owner?.name}</strong> · {new Date(listing.createdAt).toLocaleDateString()}
          </div>

          {user && (
            <div style={{ display: 'flex', gap: '10px' }}>
              <button className="btn-primary" onClick={handleSave}>Save listing</button>
              <button className="btn-secondary" onClick={() => navigate('/pools')}>Find flatmates for this</button>
            </div>
          )}
        </div>

        {/* Reviews */}
        <div className="card" style={{ padding: '28px' }}>
          <h2 style={{ fontSize: '18px', fontWeight: '500', marginBottom: '20px' }}>
            Reviews ({listing.reviews?.length || 0})
          </h2>

          {user && (
            <form onSubmit={handleReview} style={{ marginBottom: '24px', paddingBottom: '24px', borderBottom: '0.5px solid #eee' }}>
              <div style={{ display: 'flex', gap: '10px', marginBottom: '10px', alignItems: 'center' }}>
                <label style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>Rating:</label>
                <select className="input" value={reviewForm.rating} onChange={e => setReviewForm({ ...reviewForm, rating: parseInt(e.target.value) })}
                  style={{ width: '70px' }}>
                  {[5, 4, 3, 2, 1].map(n => <option key={n} value={n}>{n}★</option>)}
                </select>
              </div>
              <textarea className="input" placeholder="Write a review..." value={reviewForm.comment}
                onChange={e => setReviewForm({ ...reviewForm, comment: e.target.value })}
                style={{ minHeight: '80px', resize: 'vertical', marginBottom: '10px' }} />
              {reviewMsg && <p style={{ fontSize: '13px', color: 'var(--red-text)', marginBottom: '8px' }}>{reviewMsg}</p>}
              <button className="btn-primary" type="submit">Submit Review</button>
            </form>
          )}

          {listing.reviews?.length === 0 ? (
            <p style={{ color: 'var(--text-hint)', fontSize: '14px' }}>No reviews yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {listing.reviews.map(r => (
                <div key={r.id} style={{ paddingBottom: '16px', borderBottom: '0.5px solid #f0f0f0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                    <strong style={{ fontSize: '14px' }}>{r.reviewer?.name}</strong>
                    <span style={{ fontSize: '13px', color: 'var(--sage-600)' }}>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</span>
                  </div>
                  {r.comment && <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: '1.6' }}>{r.comment}</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}