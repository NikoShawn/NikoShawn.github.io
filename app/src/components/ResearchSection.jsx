import React, { useState, useEffect } from 'react';
import { PROFILE_DATA } from '../data/profileData';
import { useLang } from '../context/LangContext';

export default function ResearchSection() {
  const { lang } = useLang();
  const copy = PROFILE_DATA.research;
  const [activeCategory, setActiveCategory] = useState('all');
  const [selectedItem, setSelectedItem] = useState(null);

  const visibleItems =
    activeCategory === 'all'
      ? copy.items
      : copy.items.filter((it) => it.category === activeCategory);

  useEffect(() => {
    if (!selectedItem) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setSelectedItem(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedItem]);

  return (
    <section className="lab-section" id="research" aria-labelledby="research-title">
      <div className="section-header">
        <div className="section-kicker">{copy.kicker[lang]}</div>
        <h2 className="section-title" id="research-title">
          {copy.title[lang]}
        </h2>
        <p className="section-subtitle">{copy.subtitle[lang]}</p>
      </div>

      <div className="filter-bar" role="tablist" aria-label="Filter research topics">
        {copy.categories.map((cat) => (
          <button
            key={cat.key}
            type="button"
            role="tab"
            aria-selected={activeCategory === cat.key}
            className={`filter-pill ${activeCategory === cat.key ? 'active' : ''}`}
            onClick={() => setActiveCategory(cat.key)}
          >
            {cat[lang]}
          </button>
        ))}
      </div>

      <div className="project-grid">
        {visibleItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className="project-card hud-frame"
            onClick={() => setSelectedItem(item)}
          >
            <div>
              <div className="project-meta">
                <span>{item.code}</span>
                <span className="project-year">{item.year}</span>
              </div>
              <h3 className="project-title">{item.title[lang]}</h3>
              <p className="project-summary">{item.summary[lang]}</p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="tag-row">
                {item.tags.map((t) => (
                  <span className="tech-tag" key={t}>
                    {t}
                  </span>
                ))}
              </div>
              <span className="card-foot-action">
                <span>{copy.viewDetail[lang]}</span>
                <span>↗</span>
              </span>
            </div>
          </button>
        ))}
      </div>

      {selectedItem && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-project-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedItem(null);
          }}
        >
          <div className="modal-panel hud-frame">
            <div className="project-meta">
              <span>{selectedItem.code}</span>
              <span className="project-year">{selectedItem.year}</span>
            </div>
            <h3 className="project-title" id="modal-project-title" style={{ marginTop: 10 }}>
              {selectedItem.title[lang]}
            </h3>
            <p className="project-summary">{selectedItem.summary[lang]}</p>

            <div className="modal-arch">
              <div style={{ color: 'var(--signal)', marginBottom: 4, fontSize: 10, letterSpacing: '0.1em' }}>
                {lang === 'zh' ? '系统流水线 / PIPELINE' : 'SYSTEM PIPELINE'}
              </div>
              {selectedItem.architecture[lang]}
            </div>

            <ul className="modal-list">
              {selectedItem.highlights[lang].map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div className="tag-row">
                {selectedItem.tags.map((t) => (
                  <span className="tech-tag" key={t}>
                    {t}
                  </span>
                ))}
              </div>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setSelectedItem(null)}
              >
                {copy.closeModal[lang]}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
