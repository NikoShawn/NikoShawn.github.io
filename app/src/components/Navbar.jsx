import React from 'react';
import { PROFILE_DATA } from '../data/profileData';
import { useLang } from '../context/LangContext';

export default function Navbar() {
  const { lang, toggleLang } = useLang();
  const { brand, nav, contact } = PROFILE_DATA;

  return (
    <header className="hud-nav">
      <a className="hud-brand" href="#arm-lab" aria-label="NikoShawn Robotics Lab">
        <span className="hud-pulse" aria-hidden="true" />
        <span className="hud-brand-code">{brand.code}</span>
        <span className="hud-brand-name">{brand.name[lang]}</span>
      </a>

      <nav className="hud-nav-links" aria-label="Primary navigation">
        {nav.map((item) => (
          <a key={item.id} className="hud-nav-link" href={`#${item.id}`}>
            <span className="nav-idx">{item.code}</span>
            <span>{item[lang]}</span>
          </a>
        ))}
      </nav>

      <div className="hud-nav-actions">
        <button
          type="button"
          className="lang-toggle"
          onClick={toggleLang}
          aria-label="Toggle language between Chinese and English"
        >
          <span className={lang === 'zh' ? 'active-lang' : ''}>中</span>
          <span>/</span>
          <span className={lang === 'en' ? 'active-lang' : ''}>EN</span>
        </button>

        <a
          className="icon-pill"
          href={contact.github}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="GitHub Profile"
          title="GitHub · NikoShawn"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 2C6.48 2 2 6.58 2 12.23c0 4.52 2.87 8.35 6.84 9.7.5.1.68-.22.68-.49 0-.24-.01-1.04-.01-1.88-2.78.62-3.37-1.21-3.37-1.21-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.63.07-.63 1 .07 1.53 1.05 1.53 1.05.89 1.56 2.34 1.11 2.91.85.09-.66.35-1.11.63-1.36-2.22-.26-4.56-1.14-4.56-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05a9.36 9.36 0 0 1 5 0c1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.48-.01 2.82 0 .27.18.6.69.49A10.25 10.25 0 0 0 22 12.23C22 6.58 17.52 2 12 2Z" />
          </svg>
        </a>
      </div>
    </header>
  );
}
