import React from 'react';
import { PROFILE_DATA } from '../data/profileData';
import { useLang } from '../context/LangContext';
import SwarmSim from './SwarmSim';
import PlannerSim from './PlannerSim';
import KalmanSim from './KalmanSim';

export default function AlgoWorkbench() {
  const { lang } = useLang();
  const copy = PROFILE_DATA.algoLab;

  return (
    <section className="lab-section" id="algo-lab" aria-labelledby="algo-lab-title">
      <div className="section-header">
        <div className="section-kicker">{copy.kicker[lang]}</div>
        <h2 className="section-title" id="algo-lab-title">
          {copy.title[lang]}
        </h2>
        <p className="section-subtitle">{copy.subtitle[lang]}</p>
      </div>

      <div className="sim-grid">
        <SwarmSim />
        <PlannerSim />
        <KalmanSim />
      </div>
    </section>
  );
}
