import React from 'react';

interface Props {
  percent: number;
  label: string;
}

const ProgressBar: React.FC<Props> = ({ percent, label }) => {
  return (
    <section className="progress-box">
      <div className="progress-head">
        <span>{label}</span>
        <span className="mono">{percent}%</span>
      </div>
      <div className="progress-track">
        <div className="progress-fill" style={{ width: `${percent}%` }} />
      </div>
    </section>
  );
};

export default ProgressBar;
