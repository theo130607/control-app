import React, { useState } from "react";

export default function SettingsScreen() {
  const [pushEnabled, setPushEnabled] = useState(true);
  const [hapticEnabled, setHapticEnabled] = useState(true);

  return (
    <div className="screen settingsScreen">
      <div className="settingsCenter">
        <div className="settingsTitle">SETTINGS</div>

        <div className="settingsRow">
          <span>Push Notifications</span>

          <label className="toggle" data-no-swipe>
            <input
              type="checkbox"
              checked={pushEnabled}
              onChange={() => setPushEnabled(!pushEnabled)}
            />
            <span className="toggleSlider"></span>
          </label>
        </div>

        <div className="settingsRow">
          <span>Haptic Feedback</span>

          <label className="toggle" data-no-swipe>
            <input
              type="checkbox"
              checked={hapticEnabled}
              onChange={() => setHapticEnabled(!hapticEnabled)}
            />
            <span className="toggleSlider"></span>
          </label>
        </div>

        <div className="settingsRow settingsDanger">RESET DATA</div>

        <div className="settingsVersion">Version 0.1.0</div>
      </div>
    </div>
  );
}