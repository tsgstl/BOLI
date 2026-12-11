export interface VideoInfo {
  url: string;
  videoId: string;
  title: string;
  author: string;
  duration: number;
  playUrl: string;
  cover: string;
  playUrlExpireAt?: number;
}

export interface LyricLine {
  text: string;
  startTime: number;
  endTime: number;
  confidence?: number;
}

export interface EmotionPoint {
  timestamp: number;
  emotion: '平静' | '激昂' | '舒缓' | '紧张' | '欢快' | '悲伤';
  intensity: number;
}

export type RhythmType = '转场' | '高潮' | '停顿' | '加速';

export interface RhythmPoint {
  timestamp: number;
  description: string;
  type: RhythmType;
  energy?: number;
}

export interface BgmSegment {
  start: number;
  end: number;
  mood: string;
}

export interface BgmInfo {
  title?: string;
  artist?: string;
  confidence: number;
}

export interface AudioAnalysisResult {
  transcript: string[];
  lyrics: LyricLine[];
  emotions: EmotionPoint[];
  bgmInfo: BgmInfo;
}

export interface Breakdown {
  rhythmPoints: RhythmPoint[];
  copywritingStructure: string[];
  bgmUsage: { segments: BgmSegment[] };
}

export interface AnalysisReport {
  videoInfo: VideoInfo;
  audioAnalysis: AudioAnalysisResult;
  breakdown: Breakdown;
  insights: string[];
  createdAt: string;
}

export interface AnalysisProgress {
  stage:
    | 'idle'
    | 'parsing'
    | 'downloading'
    | 'extracting-audio'
    | 'transcribing'
    | 'aligning-lyrics'
    | 'analyzing-emotion'
    | 'generating-report'
    | 'done'
    | 'error';
  percent: number;
  message: string;
}
