// From Uiverse.io by KSAplay - https://uiverse.io/KSAplay/shy-rat-62
// MIT License, Copyright (c) KSAplay (Kenny)

import './LoadingIndicator.css'

export default function LoadingIndicator() {
  return (
    <div className="loading-indicator" role="status">
      <div className="loading-indicator__text">
        Loading<span aria-hidden="true"><span>.</span><span>.</span><span>.</span></span>
      </div>
      <div className="loading-indicator__track" aria-hidden="true">
        <div className="loading-indicator__bar">
          <div className="loading-indicator__stripes">
            {Array.from({ length: 9 }, (_, index) => <span key={index} />)}
          </div>
        </div>
      </div>
    </div>
  )
}
