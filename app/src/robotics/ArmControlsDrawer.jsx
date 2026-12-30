import React, { useState } from 'react';
import { JOINT_LIMITS } from './buildRobotRig';
import { PROFILE_DATA } from '../data/profileData';
import { useLang } from '../context/LangContext';

const RAD_TO_DEG = 180 / Math.PI;
const DEG_TO_RAD = Math.PI / 180;

export default function ArmControlsDrawer({
  open,
  onToggleOpen,
  mode,
  onChangeMode,
  cameraView,
  onSelectCameraView,
  jointAngles,
  onJointChange,
  fingerCurls,
  onFingerChange,
  onMasterGripChange,
  onApplyGesture,
  onResetView,
  isGripping,
  onGripStart,
  onGripEnd,
}) {
  const { lang } = useLang();
  const [tab, setTab] = useState('joints');
  const copy = PROFILE_DATA.hero;
  const ctrl = copy.controls;

  const avgGrip = Math.round(
    (fingerCurls.reduce((acc, v) => acc + v, 0) / fingerCurls.length) * 100,
  );

  return (
    <div className="arm-controls-anchor">
      <div className="controls-toggle-row">
        <div className="view-switcher" role="group" aria-label="Camera Viewpoints">
          {['studio', 'closeup', 'side', 'top'].map((vKey) => (
            <button
              key={vKey}
              type="button"
              className={`view-pill ${cameraView === vKey ? 'active' : ''}`}
              onClick={() => onSelectCameraView(vKey)}
            >
              {copy.views[vKey][lang]}
            </button>
          ))}
        </div>

        <button
          type="button"
          className={`hud-chip-btn ${isGripping ? 'amber-active' : ''}`}
          onPointerDown={onGripStart}
          onPointerUp={onGripEnd}
          onPointerLeave={onGripEnd}
          onPointerCancel={onGripEnd}
        >
          <span>●</span>
          <span>{ctrl.gripHold[lang]}</span>
        </button>

        <button
          type="button"
          className={`hud-chip-btn ${open ? 'active' : ''}`}
          onClick={onToggleOpen}
          aria-expanded={open}
        >
          <span>{open ? '×' : '⚙'}</span>
          <span>{open ? ctrl.closeBtn[lang] : ctrl.openBtn[lang]}</span>
        </button>
      </div>

      {open && (
        <aside className="arm-drawer hud-frame" aria-label={ctrl.openBtn[lang]}>
          <div className="drawer-mode-bar">
            {['track', 'grasp', 'demo', 'wave'].map((m) => (
              <button
                key={m}
                type="button"
                className={`mode-btn ${mode === m ? 'active' : ''}`}
                onClick={() => onChangeMode(m)}
              >
                {copy.modes[m][lang]}
              </button>
            ))}
          </div>
          <button
            type="button"
            className={`mode-btn ${mode === 'home' ? 'active' : ''}`}
            style={{ width: '100%', marginBottom: 12 }}
            onClick={() => onChangeMode('home')}
          >
            ⌂ {copy.modes.home[lang]}
          </button>

          {mode === 'manual' && (
            <button
              type="button"
              className="btn-ghost"
              style={{ width: '100%', justifyContent: 'center', marginBottom: 12, padding: '7px 10px' }}
              onClick={() => onChangeMode('track')}
            >
              ◎ {ctrl.resumeTrack[lang]}
            </button>
          )}

          <div className="drawer-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'joints'}
              className={`drawer-tab ${tab === 'joints' ? 'active' : ''}`}
              onClick={() => setTab('joints')}
            >
              {ctrl.tabJoints[lang]}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'fingers'}
              className={`drawer-tab ${tab === 'fingers' ? 'active' : ''}`}
              onClick={() => setTab('fingers')}
            >
              {ctrl.tabFingers[lang]}
            </button>
          </div>

          {tab === 'joints' ? (
            <div className="slider-list">
              {JOINT_LIMITS.map((lim, idx) => {
                const deg = Math.round((jointAngles[idx] ?? 0) * RAD_TO_DEG);
                const minDeg = Math.round(lim.min * RAD_TO_DEG);
                const maxDeg = Math.round(lim.max * RAD_TO_DEG);
                const label = ctrl.jointNames[idx];
                return (
                  <label className="slider-row" key={lim.name}>
                    <div className="slider-head">
                      <span className="s-label">
                        <span className="s-code">{label.code}</span>
                        {label[lang]}
                      </span>
                      <span className="s-val">{deg}°</span>
                    </div>
                    <input
                      type="range"
                      className="hud-range"
                      min={minDeg}
                      max={maxDeg}
                      step={1}
                      value={deg}
                      onChange={(e) => onJointChange(idx, Number(e.target.value) * DEG_TO_RAD)}
                    />
                  </label>
                );
              })}

              <label className="slider-row" style={{ marginTop: 4, paddingTop: 10, borderTop: '1px solid var(--line-subtle)' }}>
                <div className="slider-head">
                  <span className="s-label">
                    <span className="s-code">GRIP</span>
                    {ctrl.masterGrip[lang]}
                  </span>
                  <span className="s-val">{avgGrip}%</span>
                </div>
                <input
                  type="range"
                  className="hud-range"
                  min={0}
                  max={100}
                  step={1}
                  value={avgGrip}
                  onChange={(e) => onMasterGripChange(Number(e.target.value) / 100)}
                />
              </label>
            </div>
          ) : (
            <div>
              <div className="slider-list">
                {ctrl.fingerNames.map((f, idx) => {
                  const pct = Math.round((fingerCurls[idx] ?? 0) * 100);
                  return (
                    <label className="slider-row" key={f.code}>
                      <div className="slider-head">
                        <span className="s-label">
                          <span className="s-code">{f.code}</span>
                          {f[lang]}
                        </span>
                        <span className="s-val">{pct}%</span>
                      </div>
                      <input
                        type="range"
                        className="hud-range"
                        min={0}
                        max={100}
                        step={1}
                        value={pct}
                        onChange={(e) => onFingerChange(idx, Number(e.target.value) / 100)}
                      />
                    </label>
                  );
                })}
              </div>

              <div className="gesture-grid">
                {Object.entries(ctrl.gestures).map(([key, gLabel]) => (
                  <button
                    key={key}
                    type="button"
                    className="gesture-pill"
                    onClick={() => onApplyGesture(key)}
                  >
                    {gLabel[lang]}
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>
      )}
    </div>
  );
}
