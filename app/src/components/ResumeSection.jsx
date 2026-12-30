import React from 'react';
import { PROFILE_DATA } from '../data/profileData';
import { useLang } from '../context/LangContext';

export default function ResumeSection() {
  const { lang } = useLang();
  const copy = PROFILE_DATA.resume;

  return (
    <section className="lab-section" id="resume" aria-labelledby="resume-title">
      <div className="section-header">
        <div className="section-kicker">{copy.kicker[lang]}</div>
        <h2 className="section-title" id="resume-title">
          {copy.title[lang]}
        </h2>
      </div>

      <div className="resume-grid">
        <div>
          <h3 className="sub-panel-title">{copy.timelineTitle[lang]}</h3>
          <div className="timeline-list">
            {copy.timeline.map((item) => (
              <article className="timeline-item" key={item.period}>
                <div className="timeline-period">{item.period}</div>
                <h4 className="timeline-org">{item.org[lang]}</h4>
                <div className="timeline-role">{item.role[lang]}</div>
                <p className="timeline-detail">{item.detail[lang]}</p>
              </article>
            ))}
          </div>
        </div>

        <div className="skill-stack-col">
          <h3 className="sub-panel-title" style={{ marginBottom: 2 }}>
            {copy.skillsTitle[lang]}
          </h3>
          {copy.skillGroups.map((group) => (
            <div className="skill-group-card hud-frame" key={group.code} style={{ position: 'relative' }}>
              <div className="skill-group-head">
                <span className="skill-group-code">{group.code} //</span>
                <h4 className="skill-group-title">{group.title[lang]}</h4>
              </div>
              <div className="tag-row">
                {group.items.map((skill) => (
                  <span className="tech-tag" key={skill}>
                    {skill}
                  </span>
                ))}
              </div>
            </div>
          ))}

          <div className="motto-box">{copy.motto[lang]}</div>
        </div>
      </div>
    </section>
  );
}
