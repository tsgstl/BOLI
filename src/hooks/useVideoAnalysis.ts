import { useState, useCallback } from 'react';
import analysisService from '../services/analysisService';
import type { AnalysisReport, AnalysisProgress } from '../types';

const STAGE_WEIGHT: Record<string, number> = {
  parsing: 10,
  downloading: 25,
  'extracting-audio': 40,
  transcribing: 60,
  'aligning-lyrics': 75,
  'analyzing-emotion': 88,
  'generating-report': 96,
  done: 100
};

const STAGE_LABEL: Record<string, string> = {
  parsing: '解析链接',
  downloading: '下载视频',
  'extracting-audio': '分离音轨',
  transcribing: '语音转写',
  'aligning-lyrics': '歌词对齐',
  'analyzing-emotion': '情感分析',
  'generating-report': '生成报告',
  done: '完成'
};

export function useVideoAnalysis() {
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState<AnalysisProgress['stage']>('idle');
  const [stageLabel, setStageLabel] = useState('待开始');
  const [error, setError] = useState<string | null>(null);

  const setStageSafe = useCallback((s: AnalysisProgress['stage']) => {
    setStage(s);
    setStageLabel(STAGE_LABEL[s] ?? s);
    setProgress(STAGE_WEIGHT[s] ?? 0);
  }, []);

  const analyze = useCallback(
    async (videoUrl: string): Promise<AnalysisReport | null> => {
      setIsAnalyzing(true);
      setError(null);
      setStageSafe('parsing');

      try {
        const result = await analysisService.analyzeVideo(videoUrl, (s) =>
          setStageSafe(s as AnalysisProgress['stage'])
        );
        setStageSafe('done');
        return result;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : '未知错误';
        setError(msg);
        setStage('error');
        setStageLabel('失败');
        return null;
      } finally {
        setIsAnalyzing(false);
      }
    },
    [setStageSafe]
  );

  const reset = useCallback(() => {
    setIsAnalyzing(false);
    setProgress(0);
    setStage('idle');
    setStageLabel('待开始');
    setError(null);
  }, []);

  return { isAnalyzing, progress, stage, stageLabel, error, analyze, reset };
}
