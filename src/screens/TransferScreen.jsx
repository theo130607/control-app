import React from "react";

export default function TransferScreen() {
  return (
    <div className="screen transferState" data-no-swipe="true">
      <div className="transferField" aria-hidden="true">
        <div className="transferCore" />
        <div className="transferCoreGlow transferCoreGlow--inner" />
        <div className="transferCoreGlow transferCoreGlow--outer" />
      </div>

      <div className="transferInputBlocker" aria-hidden="true" />
    </div>
  );
}