import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import api from '../api/client'

const BHK_OPTIONS = [
  { value: 'room', label: 'Room' },
  { value: 'one_bhk', label: '1 BHK' },
  { value: 'two_bhk', label: '2 BHK' },
  { value: 'three_bhk', label: '3 BHK' },
]

export default function CreateListing() {
  const { user } = useAuth()
  const navigate = useNavigate()

  const [form, setForm] = useState({
    title: '',
    description: '',
    rent: '',
    bhkType: 'two_bhk',
    maxOccupants: '',
    area: '',
    city: '',
    lat: '',
    lng: '',
    photos: '',   // comma separated URLs for now
  })

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState(null)

  // Redirect if not a lister
  if (!user) { navigate('/login'); return null }
  if (user.role === 'seeker') { navigate('/'); return null }

  const set = (field) => (e) => setForm({ ...form, [field]: e.target.value })

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSubmitting(true)
    setError(null)

    // Convert comma-separated photo URLs to array
    const photos = form.photos
      ? form.photos.split(',').map(p => p.trim()).filter(Boolean)
      : []

    try {
      const res = await api.post('/listings', {
        title: form.title,
        description: form.description,
        rent: parseInt(form.rent),
        bhkType: form.bhkType,
        maxOccupants: parseInt(form.maxOccupants),
        area: form.area,
        city: form.city,
        lat: form.lat ? parseFloat(form.lat) : null,
        lng: form.lng ? parseFloat(form.lng) : null,
        photos,
      })
      // Go to the listing detail page right after creation
      navigate(`/listings/${res.data.id}`)
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create listing')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--warm-white)' }}>
      <div className="page-container" style={{ paddingTop: '32px', paddingBottom: '48px', maxWidth: '680px' }}>

        <div style={{ marginBottom: '24px' }}>
          <h1 style={{ fontSize: '28px', fontWeight: '600', marginBottom: '6px' }}>Post a Listing</h1>
          <p style={{ fontSize: '13px', color: 'var(--text-hint)' }}>
            Your listing will be reviewed by our ML fraud detection system before going live. This usually takes a few seconds.
          </p>
        </div>

        {error && (
          <div style={{
            padding: '10px 14px', background: 'var(--red-bg)', border: '1px solid var(--red-border)',
            borderRadius: 'var(--radius-sm)', marginBottom: '16px', fontSize: '13px', color: 'var(--red-text)',
          }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>

          {/* Basic Details */}
          <div className="card" style={{ padding: '24px', marginBottom: '16px' }}>
            <h2 style={{ fontSize: '15px', fontWeight: '500', marginBottom: '16px' }}>Basic Details</h2>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ fontSize: '12px', color: 'var(--text-hint)', display: 'block', marginBottom: '4px' }}>
                  Title <span style={{ color: 'var(--red-text)' }}>*</span>
                </label>
                <input
                  className="input"
                  placeholder="e.g. Spacious 2BHK in Koramangala"
                  required
                  value={form.title}
                  onChange={set('title')}
                  style={{ width: '100%' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '12px', color: 'var(--text-hint)', display: 'block', marginBottom: '4px' }}>
                  Description <span style={{ color: 'var(--red-text)' }}>*</span>
                </label>
                <textarea
                  className="input"
                  placeholder="Describe the property — furnishing, amenities, nearby landmarks, house rules..."
                  required
                  value={form.description}
                  onChange={set('description')}
                  style={{ width: '100%', minHeight: '100px', resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <div style={{ flex: '1 1 140px' }}>
                  <label style={{ fontSize: '12px', color: 'var(--text-hint)', display: 'block', marginBottom: '4px' }}>
                    Monthly Rent (₹) <span style={{ color: 'var(--red-text)' }}>*</span>
                  </label>
                  <input
                    className="input"
                    type="number"
                    placeholder="e.g. 25000"
                    required
                    min="0"
                    value={form.rent}
                    onChange={set('rent')}
                  />
                </div>

                <div style={{ flex: '1 1 120px' }}>
                  <label style={{ fontSize: '12px', color: 'var(--text-hint)', display: 'block', marginBottom: '4px' }}>
                    BHK Type <span style={{ color: 'var(--red-text)' }}>*</span>
                  </label>
                  <select className="input" value={form.bhkType} onChange={set('bhkType')}>
                    {BHK_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </div>

                <div style={{ flex: '1 1 120px' }}>
                  <label style={{ fontSize: '12px', color: 'var(--text-hint)', display: 'block', marginBottom: '4px' }}>
                    Max Occupants <span style={{ color: 'var(--red-text)' }}>*</span>
                  </label>
                  <input
                    className="input"
                    type="number"
                    placeholder="e.g. 3"
                    required
                    min="1"
                    max="10"
                    value={form.maxOccupants}
                    onChange={set('maxOccupants')}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Location */}
          <div className="card" style={{ padding: '24px', marginBottom: '16px' }}>
            <h2 style={{ fontSize: '15px', fontWeight: '500', marginBottom: '16px' }}>Location</h2>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <div style={{ flex: '1 1 180px' }}>
                  <label style={{ fontSize: '12px', color: 'var(--text-hint)', display: 'block', marginBottom: '4px' }}>
                    Area / Locality <span style={{ color: 'var(--red-text)' }}>*</span>
                  </label>
                  <input
                    className="input"
                    placeholder="e.g. Koramangala"
                    required
                    value={form.area}
                    onChange={set('area')}
                  />
                </div>
                <div style={{ flex: '1 1 140px' }}>
                  <label style={{ fontSize: '12px', color: 'var(--text-hint)', display: 'block', marginBottom: '4px' }}>
                    City <span style={{ color: 'var(--red-text)' }}>*</span>
                  </label>
                  <input
                    className="input"
                    placeholder="e.g. Bangalore"
                    required
                    value={form.city}
                    onChange={set('city')}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <div style={{ flex: '1 1 140px' }}>
                  <label style={{ fontSize: '12px', color: 'var(--text-hint)', display: 'block', marginBottom: '4px' }}>
                    Latitude <span style={{ fontSize: '11px', color: 'var(--text-hint)' }}>(optional)</span>
                  </label>
                  <input
                    className="input"
                    type="number"
                    step="any"
                    placeholder="e.g. 12.9352"
                    value={form.lat}
                    onChange={set('lat')}
                  />
                </div>
                <div style={{ flex: '1 1 140px' }}>
                  <label style={{ fontSize: '12px', color: 'var(--text-hint)', display: 'block', marginBottom: '4px' }}>
                    Longitude <span style={{ fontSize: '11px', color: 'var(--text-hint)' }}>(optional)</span>
                  </label>
                  <input
                    className="input"
                    type="number"
                    step="any"
                    placeholder="e.g. 77.6245"
                    value={form.lng}
                    onChange={set('lng')}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Photos */}
          <div className="card" style={{ padding: '24px', marginBottom: '24px' }}>
            <h2 style={{ fontSize: '15px', fontWeight: '500', marginBottom: '6px' }}>Photos</h2>
            <p style={{ fontSize: '12px', color: 'var(--text-hint)', marginBottom: '12px' }}>
              Paste photo URLs separated by commas. Listings with more photos tend to get higher trust scores.
            </p>
            <textarea
              className="input"
              placeholder="https://example.com/photo1.jpg, https://example.com/photo2.jpg"
              value={form.photos}
              onChange={set('photos')}
              style={{ width: '100%', minHeight: '70px', resize: 'vertical', fontSize: '12px' }}
            />
          </div>

          {/* ML notice */}
          <div style={{
            padding: '12px 14px', background: 'var(--sage-50)', border: '1px solid var(--sage-400)',
            borderRadius: 'var(--radius-sm)', marginBottom: '20px', fontSize: '12px', color: 'var(--sage-800)',
            display: 'flex', gap: '8px', alignItems: 'flex-start',
          }}>
            <span style={{ fontSize: '16px' }}>🛡️</span>
            <span>
              After posting, our ML fraud detection system will automatically score your listing.
              Listings with accurate descriptions, fair rent, and photos score higher.
              Your listing will be live immediately but flagged listings will show a warning to seekers.
            </span>
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <button className="btn-primary" type="submit" disabled={submitting} style={{ padding: '10px 28px' }}>
              {submitting ? 'Posting...' : 'Post Listing'}
            </button>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => navigate('/dashboard')}
              style={{ padding: '10px 20px' }}
            >
              Cancel
            </button>
          </div>
        </form>

      </div>
    </div>
  )
}
