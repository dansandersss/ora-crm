export function ClientProfileAtmosphere() {
  return <div aria-hidden="true" className="client-atmosphere">
    <div className="client-light-field" />
    <div className="client-light-pool client-light-pool-top" />
    <div className="client-light-pool client-light-pool-right" />
    <div className="client-light-pool client-light-pool-bottom" />
    <svg className="client-light-ribbon" viewBox="0 0 1600 1000" preserveAspectRatio="none">
      <defs><linearGradient id="client-ribbon-gold"><stop stopColor="#a56b23" stopOpacity="0" /><stop offset=".32" stopColor="#e6ae4c" stopOpacity=".35" /><stop offset=".65" stopColor="#efbc63" stopOpacity=".16" /><stop offset="1" stopColor="#b47929" stopOpacity="0" /></linearGradient><filter id="client-ribbon-bloom"><feGaussianBlur stdDeviation="7" /></filter></defs>
      <path d="M -180 620 C 360 330 1030 570 1740 100" fill="none" stroke="url(#client-ribbon-gold)" strokeWidth="14" filter="url(#client-ribbon-bloom)" opacity=".48" />
      <path d="M -180 620 C 360 330 1030 570 1740 100" fill="none" stroke="url(#client-ribbon-gold)" strokeWidth="1.2" />
    </svg>
    <div className="client-light-grain" />
  </div>;
}
