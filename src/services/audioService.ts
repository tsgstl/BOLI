import axios from 'axios';
import type { LyricLine, EmotionPoint, BgmInfo } from '../types';

const SIDECAR = process.env.BOLI_API_BASE || 'http://127.0.0.1:3000';

const post = async <T>(route: string, body: unknown, timeout: number): Promise<T> => {
  const resp = await axios.post(`${SIDECAR}${route}`, body, {
    timeout,
    headers: { 'Content-Type': 'application/json' }
  });
  return resp.data as T;
};

export class AudioService {
  /** 语音转写（人声 → 文本行） */
  async transcribeAudio(audioPath: string): Promise<string[]> {
    const data = await post<{ transcript: string[] }>(
      '/api/audio/transcribe',
      { audioPath },
      300000
    );
    return data.transcript ?? [];
  }

  /** 歌词提取 + 逐句对齐 */
  async extractLyrics(audioPath: string): Promise<LyricLine[]> {
    const data = await post<{ lyrics: LyricLine[] }>(
      '/api/audio/lyrics',
      { audioPath },
      300000
    );
    return data.lyrics ?? [];
  }

  /** 情感曲线 */
  async analyzeEmotions(audioPath: string): Promise<EmotionPoint[]> {
    const data = await post<{ emotions: EmotionPoint[] }>(
      '/api/audio/emotions',
      { audioPath },
      300000
    );
    return data.emotions ?? [];
  }

  /** BGM 识别 */
  async extractBGMInfo(audioPath: string): Promise<BgmInfo> {
    try {
      return await post<BgmInfo>('/api/audio/bgm', { audioPath }, 60000);
    } catch {
      return { title: undefined, artist: undefined, confidence: 0 };
    }
  }
}

export default new AudioService();
