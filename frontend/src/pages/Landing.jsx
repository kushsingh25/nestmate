import { useNavigate } from 'react-router-dom'
import Navbar from '../components/Navbar'

const icons = {
  search: (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
      <circle cx="11" cy="11" r="7" stroke="#4A7C2F" strokeWidth="1.5"/>
      <path d="M16.5 16.5L21 21" stroke="#4A7C2F" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  ),
  people: (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
      <circle cx="9" cy="7" r="3.5" stroke="#4A7C2F" strokeWidth="1.5"/>
      <circle cx="17" cy="7" r="3.5" stroke="#4A7C2F" strokeWidth="1.5"/>
      <path d="M2 20c0-3.5 3-6 7-6s7 2.5 7 6" stroke="#4A7C2F" strokeWidth="1.5" strokeLinecap="round"/>
      <path d="M17 14c2.5 0 5 1.5 5 4.5" stroke="#4A7C2F" strokeWidth="1.5" strokeLinecap="round"/>
    </svg>
  ),
  home: (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
      <path d="M3 11.5L12 4L21 11.5" stroke="#4A7C2F" strokeWidth="1.5" strokeLinecap="round"/>
      <rect x="5" y="11" width="14" height="10" rx="1.5" stroke="#4A7C2F" strokeWidth="1.5"/>
      <rect x="10" y="15" width="4" height="6" rx="0.5" stroke="#4A7C2F" strokeWidth="1.2"/>
    </svg>
  ),
  shield: (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
      <path d="M12 3L4 6.5V12c0 4 3.5 7.5 8 9 4.5-1.5 8-5 8-9V6.5L12 3Z" stroke="#4A7C2F" strokeWidth="1.5" strokeLinejoin="round"/>
      <path d="M8.5 12l2.5 2.5L15.5 9" stroke="#4A7C2F" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
    </svg>
  ),
}

function HowItWorksCard({ icon, step, title, desc }) {
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      gap: '14px',
      padding: '24px',
      background: '#fff',
      border: '0.5px solid #E0DED8',
      borderRadius: '16px',
      flex: 1,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div className="icon-box">{icon}</div>
        <span style={{ fontSize: '11px', fontWeight: '500', color: 'var(--sage-600)', letterSpacing: '0.6px', textTransform: 'uppercase' }}>Step {step}</span>
      </div>
      <div>
        <p style={{ fontSize: '16px', fontWeight: '500', color: 'var(--text-primary)', marginBottom: '6px' }}>{title}</p>
        <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: '1.6' }}>{desc}</p>
      </div>
    </div>
  )
}

export default function Landing() {
  const navigate = useNavigate()

  return (
    <div style={{ minHeight: '100vh', background: 'var(--warm-white)' }}>

      {/* Hero */}
      <div style={{
        background: 'linear-gradient(160deg, #EAF3DE 0%, #F7F6F2 60%)',
        padding: '80px 0 72px',
        borderBottom: '0.5px solid #E0DED8',
      }}>
        <div className="page-container">
          <div style={{ maxWidth: '600px' }}>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              background: '#fff',
              border: '0.5px solid #c8e6b4',
              borderRadius: '20px',
              padding: '4px 12px',
              marginBottom: '24px',
            }}>
              <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: 'var(--sage-400)' }}/>
              <span style={{ fontSize: '12px', color: 'var(--sage-600)', fontWeight: '500' }}>Now live in India</span>
            </div>

            <h1 style={{
              fontSize: '48px',
              fontWeight: '600',
              color: 'var(--text-primary)',
              lineHeight: '1.15',
              letterSpacing: '-1px',
              marginBottom: '20px',
            }}>
              Find your people,{' '}
              <em style={{ color: 'var(--sage-600)', fontStyle: 'italic' }}>then</em>
              {' '}find your place.
            </h1>

            <p style={{
              fontSize: '17px',
              color: 'var(--text-secondary)',
              lineHeight: '1.7',
              marginBottom: '36px',
              maxWidth: '480px',
            }}>
              No more Facebook group nightmares. No more moving in with a stranger who turns out to be a 3am blender person. NestMate matches you with compatible flatmates first.
            </p>

            <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <button className="btn-primary" style={{ padding: '13px 28px', fontSize: '15px' }}
                onClick={() => navigate('/pools')}>
                Find my flatmates
              </button>
              <button className="btn-ghost" style={{ padding: '13px 28px', fontSize: '15px' }}
                onClick={() => navigate('/listings')}>
                Browse listings
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Search bar */}
      <div style={{ background: '#fff', borderBottom: '0.5px solid #E0DED8', padding: '20px 0' }}>
        <div className="page-container">
          <div style={{
            display: 'flex',
            gap: '10px',
            alignItems: 'center',
            background: 'var(--warm-white)',
            border: '1px solid #E0DED8',
            borderRadius: '12px',
            padding: '10px 16px',
          }}>
            {icons.search}
            <input
              placeholder="Search by city, area or locality..."
              style={{
                flex: 1,
                border: 'none',
                background: 'transparent',
                fontSize: '15px',
                color: 'var(--text-primary)',
                outline: 'none',
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && e.target.value.trim()) {
                  navigate(`/listings?city=${encodeURIComponent(e.target.value.trim())}`)
                }
              }}
            />
            <button className="btn-primary" style={{ padding: '8px 20px', fontSize: '13px' }}
              onClick={(e) => {
                const input = e.currentTarget.previousSibling
                if (input.value.trim()) navigate(`/listings?city=${encodeURIComponent(input.value.trim())}`)
              }}>
              Search
            </button>
          </div>
        </div>
      </div>

      {/* How it works */}
      <div style={{ padding: '72px 0' }}>
        <div className="page-container">
          <p className="section-label" style={{ marginBottom: '8px' }}>How it works</p>
          <h2 style={{ fontSize: '28px', fontWeight: '500', color: 'var(--text-primary)', marginBottom: '36px', letterSpacing: '-0.5px' }}>
            Three steps to a home you actually love
          </h2>

          <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
            <HowItWorksCard
              icon={icons.people}
              step="1"
              title="Tell us how you live"
              desc="Fill in your habit profile — diet, sleep schedule, cleanliness, guests. Takes two minutes."
            />
            <HowItWorksCard
              icon={icons.search}
              step="2"
              title="Get matched with flatmates"
              desc="Enter a pool and our matching engine finds people who actually vibe with your lifestyle."
            />
            <HowItWorksCard
              icon={icons.home}
              step="3"
              title="Find a place together"
              desc="Browse listings as a group, pick one you all love, and move in without the drama."
            />
          </div>
        </div>
      </div>

      {/* Trust strip */}
      <div style={{ background: '#fff', borderTop: '0.5px solid #E0DED8', borderBottom: '0.5px solid #E0DED8', padding: '32px 0' }}>
        <div className="page-container">
          <div style={{ display: 'flex', gap: '48px', alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div className="icon-box">{icons.shield}</div>
              <div>
                <p style={{ fontSize: '14px', fontWeight: '500', color: 'var(--text-primary)' }}>ML-powered fraud detection</p>
                <p style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Suspicious listings are flagged automatically</p>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div className="icon-box">{icons.people}</div>
              <div>
                <p style={{ fontSize: '14px', fontWeight: '500', color: 'var(--text-primary)' }}>Habit-based compatibility</p>
                <p style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Matched on how you actually live, not just budget</p>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div className="icon-box">{icons.home}</div>
              <div>
                <p style={{ fontSize: '14px', fontWeight: '500', color: 'var(--text-primary)' }}>Real listings only</p>
                <p style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>Verified by our detection model before going live</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div style={{ padding: '32px 0', textAlign: 'center' }}>
        <p style={{ fontSize: '13px', color: 'var(--text-hint)' }}>© 2026 NestMate · Built with care for Indian renters</p>
      </div>

    </div>
  )
}