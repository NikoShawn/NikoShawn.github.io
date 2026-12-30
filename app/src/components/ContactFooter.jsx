import React, { useState } from 'react';
import { PROFILE_DATA } from '../data/profileData';
import { useLang } from '../context/LangContext';

export default function ContactFooter() {
  const { lang } = useLang();
  const copy = PROFILE_DATA.contact;
  const [copied, setCopied] = useState(false);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(copy.email);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      window.location.href = `mailto:${copy.email}`;
    }
  };

  return (
    <>
      <section className="lab-section" id="contact" aria-labelledby="contact-title">
        <div className="section-header">
          <div className="section-kicker">{copy.kicker[lang]}</div>
          <h2 className="section-title" id="contact-title">
            {copy.title[lang]}
          </h2>
          <p className="section-subtitle">{copy.subtitle[lang]}</p>
        </div>

        <div className="contact-grid">
          <div className="contact-card">
            <div>
              <div className="contact-label">EMAIL</div>
              <a className="contact-value" href={`mailto:${copy.email}`}>
                {copy.email}
              </a>
            </div>
            <button
              type="button"
              className="sim-btn"
              style={{ alignSelf: 'flex-start' }}
              onClick={handleCopyEmail}
            >
              {copied ? `✓ ${copy.copySuccess[lang]}` : copy.copyBtn[lang]}
            </button>
          </div>

          <a
            className="contact-card"
            href={copy.github}
            target="_blank"
            rel="noopener noreferrer"
          >
            <div>
              <div className="contact-label">GITHUB</div>
              <div className="contact-value">github.com/NikoShawn</div>
            </div>
            <span className="card-foot-action">Open Repository ↗</span>
          </a>

          <a
            className="contact-card"
            href={copy.bilibili}
            target="_blank"
            rel="noopener noreferrer"
          >
            <div>
              <div className="contact-label">BILIBILI</div>
              <div className="contact-value">space.bilibili.com/261712509</div>
            </div>
            <span className="card-foot-action">
              {lang === 'zh' ? '访问视频主页 ↗' : 'Visit Channel ↗'}
            </span>
          </a>

          <div className="contact-card">
            <div>
              <div className="contact-label">{lang === 'zh' ? '坐标 / LOCATION' : 'LOCATION'}</div>
              <div className="contact-value">{copy.location[lang]}</div>
            </div>
            <span style={{ fontFamily: 'var(--mono)', fontSize: 11, color: 'var(--emerald)' }}>
              ● UTC+8 · OPEN TO COLLAB
            </span>
          </div>
        </div>
      </section>

      <footer className="site-footer">
        <span>
          © {new Date().getFullYear()} {PROFILE_DATA.brand.name[lang]} ({PROFILE_DATA.brand.handle}) ·
          Robotics &amp; Knowledge Graph Lab
        </span>
        <a className="btn-ghost" href="#arm-lab" style={{ padding: '6px 12px' }}>
          {copy.backTop[lang]}
        </a>
      </footer>
    </>
  );
}
