import { useState, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import api from '../api/client'

export default function Listings() {
  const [listings, setListings] = useState([])
  const [loading, setLoading] = useState(true)
  const [searchParams] = useSearchParams()
  const [filters, setFilters] = useState({
    city: searchParams.get('city') || '',
    budget_min: '',
    budget_max: '',
    bhk_type: '',
  })

  const fetchListings = async (params = {}) => {
    setLoading(true)
    try {
      const query = new URLSearchParams()
      Object.entries(params).forEach(([k, v]) => { if (v) query.set(k, v) })
      const res = await api.get(`/listings?${query}`)
      setListings(res.data)
    } catch (err) {
      console.error('Failed to fetch listings', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchListings(filters) }, [])

  const handleSearch = (e) => {
    e.preventDefault()
    fetchListings(filters)
  }

  const bhkLabel = { one_bhk: '1 BHK', two_bhk: '2 BHK', three_bhk: '3 BHK', room: 'Room' }

  const FraudMeter = ({ score }) => {
    const pct = Math.round(score * 100)
    const color = pct <= 20 ? 'var(--sage-600)' : pct <= 50 ? 'var(--amber-text)' : 'var(--red-text)'
    const bg = pct <= 20 ? 'var(--sage-100)' : pct <= 50 ? 'var(--amber-bg)' : 'var(--red-bg)'
    const label = pct <= 20 ? 'Trusted' : pct <= 50 ? 'Moderate' : 'Risky'
    return (
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        <div style={{ width: '40px', height: '6px', borderRadius: '3px', background: '#eee', overflow: 'hidden' }}>
          <div style={{ width: `${pct}%`, height: '100%', borderRadius: '3px', background: color, transition: 'width 0.3s' }} />
        </div>
        <span style={{ fontSize: '10px', fontWeight: '500', color, background: bg, padding: '2px 6px', borderRadius: '4px' }}>
          {label}
        </span>
      </div>
    )
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--warm-white)' }}>
      <div className="page-container" style={{ paddingTop: '32px', paddingBottom: '48px' }}>
        <h1 style={{ fontSize: '28px', fontWeight: '600', marginBottom: '24px' }}>Browse Listings</h1>

        {/* Filters */}
        <form onSubmit={handleSearch} style={{
          display: 'flex', gap: '10px', flexWrap: 'wrap', marginBottom: '28px',
          padding: '16px', background: '#fff', borderRadius: 'var(--radius-md)',
          border: '0.5px solid #E0DED8',
        }}>
          <input className="input" placeholder="City" value={filters.city}
            onChange={e => setFilters({ ...filters, city: e.target.value })}
            style={{ flex: '1 1 160px' }} />
          <input className="input" placeholder="Min ₹" type="number" value={filters.budget_min}
            onChange={e => setFilters({ ...filters, budget_min: e.target.value })}
            style={{ flex: '0 1 100px' }} />
          <input className="input" placeholder="Max ₹" type="number" value={filters.budget_max}
            onChange={e => setFilters({ ...filters, budget_max: e.target.value })}
            style={{ flex: '0 1 100px' }} />
          <select className="input" value={filters.bhk_type}
            onChange={e => setFilters({ ...filters, bhk_type: e.target.value })}
            style={{ flex: '0 1 120px' }}>
            <option value="">All types</option>
            <option value="room">Room</option>
            <option value="one_bhk">1 BHK</option>
            <option value="two_bhk">2 BHK</option>
            <option value="three_bhk">3 BHK</option>
          </select>
          <button className="btn-primary" type="submit">Search</button>
        </form>

        {loading ? (
          <p style={{ color: 'var(--text-hint)', textAlign: 'center', padding: '48px 0' }}>Loading listings...</p>
        ) : listings.length === 0 ? (
          <p style={{ color: 'var(--text-hint)', textAlign: 'center', padding: '48px 0' }}>No listings found. Try different filters.</p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '16px' }}>
            {listings.map(listing => (
              <Link to={`/listings/${listing.id}`} key={listing.id} style={{ textDecoration: 'none' }}>
                <div className="card" style={{ padding: '20px', transition: 'box-shadow 0.15s' }}
                  onMouseEnter={e => e.currentTarget.style.boxShadow = '0 4px 16px rgba(0,0,0,0.1)'}
                  onMouseLeave={e => e.currentTarget.style.boxShadow = 'var(--shadow-card)'}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                    <div>
                      <h3 style={{ fontSize: '16px', fontWeight: '500', marginBottom: '4px', color: 'var(--text-primary)' }}>
                        {listing.title}
                      </h3>
                      <p style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                        {listing.area}, {listing.city}
                      </p>
                    </div>
                    {listing.isFlagged ? (
                      <span className="badge-suspicious">⚠ Flagged</span>
                    ) : listing.fraudScore != null ? (
                      <FraudMeter score={listing.fraudScore} />
                    ) : null}
                  </div>

                  <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '16px',
                    display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                    {listing.description}
                  </p>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '20px', fontWeight: '600', color: 'var(--sage-800)' }}>
                      ₹{listing.rent.toLocaleString()}<span style={{ fontSize: '13px', fontWeight: '400', color: 'var(--text-hint)' }}>/mo</span>
                    </span>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <span className="badge-neutral">{bhkLabel[listing.bhkType] || listing.bhkType}</span>
                      <span className="badge-neutral">{listing.maxOccupants} pax</span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '12px', paddingTop: '12px', borderTop: '0.5px solid #eee', fontSize: '12px', color: 'var(--text-hint)' }}>
                    <span>By {listing.owner?.name}</span>
                    <span>{listing._count?.reviews || 0} reviews · {listing._count?.savedBy || 0} saved</span>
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