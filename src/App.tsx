import React, { useState } from 'react';
import { useVideoAnalysis } from './hooks/useVideoAnalysis';
import ReportView from './components/ReportView';
import ProgressBar from './components/ProgressBar';
import type { AnalysisReport } from './types';

const App: React.FC = () => {
  const [input, setInput] = useState('');
  const [report, setReport] = useState<AnalysisReport | null>(null);
  const { isAnalyzing, progress, stageLabel, error, analyze, reset } =
    useVideoAnalysis();

  const handleAnalyze = async () => {
    const url = input.trim();
    if (!url) return;
    setReport(null);
    const result = await analyze(url);
    if (result) setReport(result);
  };

  return (
    <div className="app">
      <header className="hero">
        <h1>BOLI</h1>
        <p className="subtitle">视频 · 歌词 · 爆款要素 智能拆解</p>
      </header>

      <main>
        <section className="input-section">
          <textarea
            placeholder="粘贴抖音分享文案或链接，例如：7.94 复制打开抖音… https://v.douyin.com/xxxxx/"
            value={input}
            rows={3}
            onChange={(e) => setInput(e.target.value)}
            disabled={isAnalyzing}
          />
          <div className="actions">
            <button onClick={handleAnalyze} disabled={isAnalyzing || !input.trim()}>
              {isAnalyzing ? '分析中…' : '开始拆解'}
            </button>
            <button
              className="ghost"
              onClick={() => {
                setInput('');
                reset();
                setReport(null);
              }}
              disabled={isAnalyzing}
            >
              清空
            </button>
          </div>
        </section>

        {isAnalyzing && <ProgressBar percent={progress} label={stageLabel} />}

        {error && (
          <section className="error-box">
            <strong>拆解失败</strong>
            <p>{error}</p>
          </section>
        )}

        {report && <ReportView report={report} />}
      </main>

      <footer>
        <span>本地运行 · 不上传任何素材</span>
      </footer>
    </div>
  );
};

export default App;
