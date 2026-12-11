import React from 'react';
import type { AnalysisReport } from '../types';
import { formatTime } from '../utils/format';

interface Props {
  report: AnalysisReport;
}

const TAG_CLASS: Record<string, string> = {
  高潮: 'tag-gaochao',
  转场: 'tag-zhuanchang',
  停顿: 'tag-tingdun',
  加速: 'tag-jiasu'
};

const ReportView: React.FC<Props> = ({ report }) => {
  const { videoInfo, audioAnalysis, breakdown, insights } = report;

  return (
    <section className="report">
      <div className="card video-card">
        <h2>{videoInfo.title || '未命名视频'}</h2>
        <p className="meta">
          @{videoInfo.author} · {formatTime(videoInfo.duration)}
        </p>
      </div>

      <div className="card">
        <h3>节奏拆解</h3>
        {breakdown.rhythmPoints.length === 0 ? (
          <p className="empty">未检测到明显节奏点</p>
        ) : (
          <ul className="timeline">
            {breakdown.rhythmPoints.map((p, i) => (
              <li key={i}>
                <span className="mono ts">{formatTime(p.timestamp)}</span>
                <span className={`tag ${TAG_CLASS[p.type] ?? ''}`}>{p.type}</span>
                <span>{p.description}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="card">
        <h3>文案结构</h3>
        <ul className="plain">
          {breakdown.copywritingStructure.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
      </div>

      <div className="card">
        <h3>歌词 / 转写</h3>
        {audioAnalysis.lyrics.length > 0 ? (
          <ul className="lyrics">
            {audioAnalysis.lyrics.map((l, i) => (
              <li key={i}>
                <span className="mono ts">{formatTime(l.startTime)}</span>
                <span>{l.text}</span>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="plain">
            {audioAnalysis.transcript.slice(0, 50).map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        )}
      </div>

      <div className="card">
        <h3>BGM 分段</h3>
        <ul className="timeline">
          {breakdown.bgmUsage.segments.map((s, i) => (
            <li key={i}>
              <span className="mono ts">
                {formatTime(s.start)}–{formatTime(s.end)}
              </span>
              <span>{s.mood}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="card insight-card">
        <h3>洞察建议</h3>
        <ul className="plain">
          {insights.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
      </div>
    </section>
  );
};

export default ReportView;
