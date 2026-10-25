import React, { useState } from 'react';

/** Official logo must be supplied unchanged as public/svsu-logo.png. */
export default function UniversityBrand({ variant = 'landing' }) {
  const [logoError, setLogoError] = useState(false);
  return (
    <div className={`university-brand university-brand--${variant}`}>
      {!logoError ? (
        <img
          className="university-logo"
          src="/svsu-logo.png"
          alt="Shri Vishwakarma Skill University emblem"
          onError={() => setLogoError(true)}
        />
      ) : (
        <div className="university-logo-fallback" aria-label="SVSU logo pending">SVSU</div>
      )}
      <div className="university-brand-copy">
        <strong>Shri Vishwakarma Skill University</strong>
        <span>Skill Faculty of Engineering &amp; Technology</span>
        <span>Skill Department of Computer Science</span>
      </div>
    </div>
  );
}
