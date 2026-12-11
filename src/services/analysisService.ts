import videoService from './videoService';
import audioService from './audioService';
import type {
  AnalysisReport,
  AnalysisProgress,
  RhythmPoint,
  BgmSegment,
  BgmInfo
} from '../types';
import { extractUrl, safeFileName } from '../utils/format';

type StageCallback = (stage: AnalysisProgress['stage']) => void;

export class AnalysisService {
  /**
   * 完整拆解流程：解析 → 下载 → 分离 → 转写 → 对齐 → 情感 → 报告
   */
  async analyzeVideo(
    rawInput: string,
    onStage: StageCallback = () => {}
  ): Promise<AnalysisReport> {
    const url = extractUrl(rawInput) ?? rawInput;

    // 1. 解析
    onStage('parsing');
    const videoInfo = await videoService.parseDouyinUrl(url);

    // 2. 下载
    onStage('downloading');
    const fileName = `${safeFileName(videoInfo.title || videoInfo.videoId)}.mp4`;
    const dl = await videoService.downloadToTemp(videoInfo.playUrl, fileName);
    const videoPath = dl.path;
    if (!videoInfo.duration && dl.duration) {
      videoInfo.duration = dl.duration;
    }

    // 3. 分离音轨
    onStage('extracting-audio');
    const audioPath = await videoService.extractAudio(videoPath);

    // 4. 转写
    onStage('transcribing');
    const transcript = await audioService.transcribeAudio(audioPath);

    // 5. 歌词对齐
    onStage('aligning-lyrics');
    const lyrics = await audioService.extractLyrics(audioPath);

    // 6. 情感
    onStage('analyzing-emotion');
    const emotions = await audioService.analyzeEmotions(audioPath);
    const bgmInfo = await audioService.extractBGMInfo(audioPath);

    // 7. 报告
    onStage('generating-report');
    const rhythmPoints = this.detectRhythmPoints(videoInfo.duration, transcript, emotions);
    const copywritingStructure = this.analyzeCopywriting(transcript);
    const segments = this.segmentBgmUsage(bgmInfo, videoInfo.duration, emotions);

    return {
      videoInfo,
      audioAnalysis: { transcript, lyrics, emotions, bgmInfo },
      breakdown: {
        rhythmPoints,
        copywritingStructure,
        bgmUsage: { segments }
      },
      insights: this.generateInsights(rhythmPoints, copywritingStructure, bgmInfo),
      createdAt: new Date().toISOString()
    };
  }

  /** 基于情感突变 + 文本间距推断节奏点 */
  private detectRhythmPoints(
    duration: number,
    transcript: string[],
    emotions: Array<{ timestamp: number; emotion: string; intensity: number }>
  ): RhythmPoint[] {
    const points: RhythmPoint[] = [];

    for (let i = 1; i < emotions.length; i++) {
      const prev = emotions[i - 1];
      const cur = emotions[i];
      const delta = Math.abs(cur.intensity - prev.intensity);

      if (delta > 0.35) {
        points.push({
          timestamp: cur.timestamp,
          description: `情绪由「${prev.emotion}」转为「${cur.emotion}」`,
          type: '高潮',
          energy: cur.intensity
        });
      }
    }

    // 静音段落 → 停顿
    const gaps: number[] = [];
    for (let i = 1; i < transcript.length; i++) {
      if (transcript[i].trim().length === 0) gaps.push(i);
    }
    gaps.forEach((idx) => {
      points.push({
        timestamp: (idx / Math.max(transcript.length, 1)) * duration,
        description: '人声停顿，留白换气',
        type: '停顿'
      });
    });

    return points.sort((a, b) => a.timestamp - b.timestamp).slice(0, 20);
  }

  /** 文案结构：钩子 / 痛点 / 方案 / 号召 */
  private analyzeCopywriting(transcript: string[]): string[] {
    const rules: Array<[string, RegExp]> = [
      ['开场钩子', /^(大家好|哈喽|今天|你知道|有没有|别再|千万别)/],
      ['痛点挖掘', /(问题|痛点|烦恼|困扰|不会|总是|一直)/],
      ['解决方案', /(方法|技巧|步骤|怎么做|如何|教你|一招)/],
      ['行动号召', /(关注|点赞|收藏|评论区|私信|主页)/]
    ];

    return rules.map(([name, re]) => {
      const hits = transcript.filter((line) => re.test(line.trim()));
      return `${name}：${hits.length} 处${hits[0] ? `（例：${hits[0].slice(0, 24)}）` : ''}`;
    });
  }

  /** BGM 分段：按情感曲线切段 */
  private segmentBgmUsage(
    bgmInfo: BgmInfo,
    duration: number,
    emotions: Array<{ timestamp: number; emotion: string }>
  ): BgmSegment[] {
    if (duration <= 0) {
      return [{ start: 0, end: 0, mood: '未知' }];
    }

    if (emotions.length < 3) {
      const third = duration / 3;
      return [
        { start: 0, end: third, mood: '引入' },
        { start: third, end: third * 2, mood: '展开' },
        { start: third * 2, end: duration, mood: '收尾' }
      ];
    }

    const segments: BgmSegment[] = [];
    let segStart = 0;
    let curEmotion = emotions[0].emotion;

    for (let i = 1; i < emotions.length; i++) {
      if (emotions[i].emotion !== curEmotion) {
        segments.push({ start: segStart, end: emotions[i].timestamp, mood: curEmotion });
        segStart = emotions[i].timestamp;
        curEmotion = emotions[i].emotion;
      }
    }
    segments.push({ start: segStart, end: duration, mood: curEmotion });

    return segments.slice(0, 8);
  }

  /** 洞察：从拆解结果里提炼可执行建议 */
  private generateInsights(
    rhythmPoints: RhythmPoint[],
    copywriting: string[],
    bgmInfo: BgmInfo
  ): string[] {
    const out: string[] = [];

    const climaxes = rhythmPoints.filter((p) => p.type === '高潮').length;
    const pauses = rhythmPoints.filter((p) => p.type === '停顿').length;

    if (climaxes >= 3) {
      out.push(`情绪转折 ${climaxes} 次，节奏密度偏高，适合 15–30 秒强钩子结构`);
    } else if (climaxes === 0) {
      out.push('情绪曲线平缓，缺少记忆点，建议在第 3 秒或第 8 秒插入一次转折');
    }

    if (pauses === 0) {
      out.push('全程无留白，观感偏赶，建议在高潮前留 0.3–0.5 秒静音');
    }

    const hookLine = copywriting.find((s) => s.startsWith('开场钩子'));
    if (hookLine && hookLine.includes('：0 处')) {
      out.push('缺少开场钩子，前 3 秒流失风险高，建议改为提问式或结果前置');
    }

    const ctaLine = copywriting.find((s) => s.startsWith('行动号召'));
    if (ctaLine && ctaLine.includes('：0 处')) {
      out.push('未见行动号召，互动率会偏低，结尾补一句引导评论');
    }

    if (bgmInfo.confidence > 0.8 && bgmInfo.title) {
      out.push(`BGM 识别为《${bgmInfo.title}》，可直接复用同款音频蹭流量池`);
    }

    return out.length ? out : ['拆解完成，未发现明显问题'];
  }
}

export default new AnalysisService();
