import axios from 'axios';
import type { VideoInfo } from '../types';

const SIDECAR = (import.meta as any).env?.VITE_BOLI_API_BASE || 'http://127.0.0.1:3000';

/** 渲染层只做 HTTP，所有文件 IO / ffmpeg 都在 sidecar 里 */
export class VideoService {
  /** 解析抖音链接，拿无水印 play_url */
  async parseDouyinUrl(url: string): Promise<VideoInfo> {
    const resp = await axios.post(
      `${SIDECAR}/api/douyin/parse`,
      { url },
      { timeout: 25000, headers: { 'Content-Type': 'application/json' } }
    );

    if (!resp.data || !resp.data.playUrl) {
      throw new Error('解析返回为空，链接可能已失效');
    }
    return resp.data as VideoInfo;
  }

  /** 由 sidecar 下载到临时目录，返回本地路径与体积 */
  async downloadToTemp(
    playUrl: string,
    fileName: string
  ): Promise<{ path: string; size: number; duration: number }> {
    const resp = await axios.post(
      `${SIDECAR}/api/video/download`,
      { playUrl, fileName },
      { timeout: 300000 }
    );
    return resp.data;
  }

  /** 由 sidecar 调 ffmpeg 分离 16k 单声道 wav */
  async extractAudio(videoPath: string): Promise<string> {
    const resp = await axios.post(
      `${SIDECAR}/api/video/extract-audio`,
      { videoPath },
      { timeout: 300000 }
    );
    return resp.data.audioPath;
  }

  /** ffprobe 读时长 */
  async probeDuration(videoPath: string): Promise<number> {
    const resp = await axios.post(
      `${SIDECAR}/api/video/probe`,
      { videoPath },
      { timeout: 60000 }
    );
    return resp.data.duration || 0;
  }
}

export default new VideoService();
