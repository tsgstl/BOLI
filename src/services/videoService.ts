import axios from 'axios';
import { createWriteStream, promises as fs } from 'fs';
import { spawn } from 'child_process';
import path from 'path';
import os from 'os';
import type { VideoInfo } from '../types';

const SIDECAR = process.env.BOLI_API_BASE || 'http://127.0.0.1:3000';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export class VideoService {
  /** 临时工作目录 */
  private workDir = path.join(os.tmpdir(), 'boli-work');

  private async ensureWorkDir(): Promise<string> {
    await fs.mkdir(this.workDir, { recursive: true });
    return this.workDir;
  }

  /** 解析抖音链接，拿无水印 play_url */
  async parseDouyinUrl(url: string): Promise<VideoInfo> {
    const resp = await axios.post(
      `${SIDECAR}/api/douyin/parse`,
      { url },
      { timeout: 20000, headers: { 'Content-Type': 'application/json' } }
    );

    if (!resp.data || !resp.data.playUrl) {
      throw new Error('解析返回为空，链接可能已失效');
    }
    return resp.data as VideoInfo;
  }

  /** 流式下载到临时目录，返回本地路径 */
  async downloadToTemp(playUrl: string, fileName: string): Promise<string> {
    const dir = await this.ensureWorkDir();
    const outPath = path.join(dir, fileName);

    const resp = await axios.get(playUrl, {
      timeout: 120000,
      responseType: 'stream',
      maxContentLength: 500 * 1024 * 1024,
      headers: { 'User-Agent': UA, Referer: 'https://www.douyin.com/' }
    });

    await new Promise<void>((resolve, reject) => {
      const writer = createWriteStream(outPath);
      resp.data.pipe(writer);
      writer.on('finish', () => resolve());
      writer.on('error', reject);
      resp.data.on('error', reject);
    });

    const stat = await fs.stat(outPath);
    if (stat.size < 10240) {
      await fs.unlink(outPath).catch(() => {});
      throw new Error('下载文件过小，play_url 可能已过期');
    }
    return outPath;
  }

  /** ffmpeg 分离 16k 单声道 wav */
  async extractAudio(videoPath: string): Promise<string> {
    const audioPath = videoPath.replace(/\.mp4$/i, '.wav');
    await this.run('ffmpeg', [
      '-y',
      '-i',
      videoPath,
      '-vn',
      '-ac',
      '1',
      '-ar',
      '16000',
      '-c:a',
      'pcm_s16le',
      audioPath
    ]);
    return audioPath;
  }

  /** ffprobe 读取时长 */
  async probeDuration(videoPath: string): Promise<number> {
    const out = await this.run('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      videoPath
    ]);
    return parseFloat(out.trim()) || 0;
  }

  /** 子进程封装，捕获 stderr */
  private run(cmd: string, args: string[]): Promise<string> {
    return new Promise((resolve, reject) => {
      const p = spawn(cmd, args, { windowsHide: true });
      let stdout = '';
      let stderr = '';

      p.stdout.on('data', (d) => (stdout += d.toString()));
      p.stderr.on('data', (d) => (stderr += d.toString()));

      p.on('error', (err) =>
        reject(new Error(`无法执行 ${cmd}：${err.message}，请先安装并加入 PATH`))
      );

      p.on('close', (code) => {
        if (code === 0) resolve(stdout);
        else reject(new Error(`${cmd} 退出码 ${code}\n${stderr.slice(-800)}`));
      });
    });
  }
}

export default new VideoService();
