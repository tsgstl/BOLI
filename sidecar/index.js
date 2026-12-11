/**
 * BOLI sidecar — 本地 API 服务（纯 Node，无第三方依赖）
 * 默认端口 3000，Electron 主进程启动时自动拉起。
 */
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { URL } = require('url');

const PORT = Number(process.env.PORT || 3000);
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const WORK_DIR = path.join(os.tmpdir(), 'boli-work');
fs.mkdirSync(WORK_DIR, { recursive: true });

/* ------------------------------ 工具 ------------------------------ */

function json(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Access-Control-Allow-Origin': '*'
  });
  res.end(body);
}

function readBody(req, limit = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('invalid json'));
      }
    });
    req.on('error', reject);
  });
}

/** 跟随重定向的 GET，返回 { status, headers, stream } */
function followGet(targetUrl, headers = {}, maxHops = 6) {
  return new Promise((resolve, reject) => {
    const hop = (u, left) => {
      let parsed;
      try {
        parsed = new URL(u);
      } catch {
        return reject(new Error(`bad url: ${u}`));
      }
      const mod = parsed.protocol === 'https:' ? https : http;
      const req = mod.get(
        {
          protocol: parsed.protocol,
          hostname: parsed.hostname,
          port: parsed.port || 443,
          path: parsed.pathname + parsed.search,
          headers: { 'User-Agent': UA, Accept: '*/*', ...headers }
        },
        (res) => {
          const code = res.statusCode || 0;
          if ([301, 302, 303, 307, 308].includes(code) && res.headers.location && left > 0) {
            res.resume();
            const next = new URL(res.headers.location, u).toString();
            return hop(next, left - 1);
          }
          resolve({ status: code, headers: res.headers, stream: res });
        }
      );
      req.setTimeout(30000, () => req.destroy(new Error('upstream timeout')));
      req.on('error', reject);
    };
    hop(targetUrl, maxHops);
  });
}

/** 采集小体积文本响应 */
function fetchText(targetUrl, headers) {
  return new Promise((resolve, reject) => {
    followGet(targetUrl, headers)
      .then(({ status, stream }) => {
        let data = '';
        stream.setEncoding('utf8');
        stream.on('data', (c) => (data += c));
        stream.on('end', () => resolve({ status, body: data }));
        stream.on('error', reject);
      })
      .catch(reject);
  });
}

/* --------------------------- 抖音解析 --------------------------- */

/** 从分享文案里抠短链 */
function pickUrl(text) {
  const m = String(text || '').match(/https?:\/\/[^\s"'）)】]+/);
  return m ? m[0] : String(text || '').trim();
}

/**
 * 解析抖音链接。
 * 思路：短链 → 落地页（含 _ROUTER_DATA 或 RENDER_DATA）→ 取 play_addr / 无水印地址。
 */
async function parseDouyin(rawInput) {
  const shortUrl = pickUrl(rawInput);

  // 1. 跟随短链拿最终 URL
  const landing = await followGet(shortUrl, {
    'User-Agent': UA,
    Referer: 'https://www.douyin.com/'
  });
  landing.stream.resume();
  const finalUrl = shortUrl;

  // 2. 提取 video id
  const idMatch = finalUrl.match(/(?:video|note|share\/video)\/(\d{8,25})/);
  const videoId = idMatch ? idMatch[1] : '';

  if (!videoId) {
    throw new Error('无法从链接中提取视频 ID，可能为图文或已删除内容');
  }

  // 3. 请求 iesdouyin 分享页，解析 _ROUTER_DATA
  const sharePage = `https://www.iesdouyin.com/share/video/${videoId}/`;
  const { body } = await fetchText(sharePage, {
    Referer: 'https://www.douyin.com/',
    'Accept-Language': 'zh-CN,zh;q=0.9'
  });

  const routerMatch = body.match(
    /window\._ROUTER_DATA\s*=\s*(\{[\s\S]*?\});?\s*<\/script>/
  );
  if (!routerMatch) {
    throw new Error('分享页结构变更，未找到 _ROUTER_DATA');
  }

  let router;
  try {
    router = JSON.parse(routerMatch[1]);
  } catch {
    throw new Error('_ROUTER_DATA 解析失败');
  }

  const loader =
    router.loaderData?.['video_(id)/page'] ||
    router.loaderData?.['note_(id)/page'] ||
    Object.values(router.loaderData || {})[0];
  const item = loader?.videoInfoRes?.item_list?.[0];
  if (!item) {
    throw new Error('item_list 为空，需登录 Cookie 才能解析此视频');
  }

  const playAddr =
    item.video?.play_addr?.url_list?.[0] ||
    item.video?.play_addr_h264?.url_list?.[0] ||
    '';

  if (!playAddr) {
    throw new Error('未取到 play_addr');
  }

  return {
    url: finalUrl,
    videoId,
    title: item.desc || `douyin_${videoId}`,
    author: item.author?.nickname || 'unknown',
    duration: (item.video?.duration || 0) / 1000,
    playUrl: playAddr.replace('playwm', 'play'),
    cover: item.video?.cover?.url_list?.[0] || '',
    playUrlExpireAt: Date.now() + 30 * 60 * 1000
  };
}

/* --------------------------- 音频分析 --------------------------- */

/** 把请求转发到本机已部署的模型服务（由环境变量指定） */
async function proxyToModel(route, payload) {
  const base = process.env.BOLI_MODEL_BASE;
  if (!base) {
    throw new Error(
      'BOLI_MODEL_BASE 未配置。请设置 ASR / 歌词 / 情感服务的地址，例如 http://127.0.0.1:9100'
    );
  }
  const resp = await fetch(`${base}${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!resp.ok) {
    throw new Error(`模型服务 ${route} 返回 ${resp.status}`);
  }
  return resp.json();
}

/* ---------------------------- 媒体处理 ---------------------------- */

const { spawn } = require('child_process');

/** 跑子进程，返回 stdout；失败抛 stderr */
function run(cmd, args, timeoutMs = 300000) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { windowsHide: true });
    let out = '';
    let err = '';

    const timer = setTimeout(() => {
      p.kill();
      reject(new Error(`${cmd} 超时 ${timeoutMs}ms`));
    }, timeoutMs);

    p.stdout.on('data', (d) => (out += d.toString()));
    p.stderr.on('data', (d) => (err += d.toString()));

    p.on('error', (e) => {
      clearTimeout(timer);
      reject(new Error(`无法执行 ${cmd}：${e.message}。请安装 ffmpeg 并加入 PATH`));
    });

    p.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve(out);
      else reject(new Error(`${cmd} 退出码 ${code}\n${err.slice(-800)}`));
    });
  });
}

/** ffprobe 读时长（秒） */
async function probeDuration(filePath) {
  const out = await run(
    'ffprobe',
    [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      filePath
    ],
    30000
  );
  return parseFloat(out.trim()) || 0;
}

/* ---------------------------- 路由 ---------------------------- */

const server = http.createServer(async (req, res) => {
  const { method, url } = req;

  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    return res.end();
  }

  const pathname = url.split('?')[0];

  try {
    if (pathname === '/health') {
      return json(res, 200, { ok: true, port: PORT, workDir: WORK_DIR });
    }

    if (pathname === '/api/douyin/parse' && method === 'POST') {
      const body = await readBody(req);
      if (!body.url) return json(res, 400, { error: 'missing url' });
      const info = await parseDouyin(body.url);
      return json(res, 200, info);
    }

    if (pathname === '/api/douyin/download' && method === 'POST') {
      const body = await readBody(req);
      if (!body.playUrl) return json(res, 400, { error: 'missing playUrl' });

      const { status, headers, stream } = await followGet(body.playUrl, {
        Referer: 'https://www.douyin.com/'
      });

      if (status !== 200) {
        stream.resume();
        return json(res, 502, { error: `upstream ${status}` });
      }

      const name = String(body.fileName || `boli_${Date.now()}.mp4`).replace(
        /[\\/:*?"<>|]/g,
        '_'
      );
      const outPath = path.join(WORK_DIR, name);
      const writer = fs.createWriteStream(outPath);
      stream.pipe(writer);

      return new Promise((resolve) => {
        writer.on('finish', async () => {
          const size = fs.statSync(outPath).size;
          let duration = 0;
          try {
            duration = await probeDuration(outPath);
          } catch {
            /* ffprobe 缺失不影响主流程 */
          }
          json(res, 200, { path: outPath, size, duration });
          resolve();
        });
        writer.on('error', (e) => {
          json(res, 500, { error: e.message });
          resolve();
        });
        stream.on('error', (e) => {
          json(res, 502, { error: e.message });
          resolve();
        });
      });
    }

    if (pathname === '/api/video/extract-audio' && method === 'POST') {
      const body = await readBody(req);
      if (!body.videoPath) return json(res, 400, { error: 'missing videoPath' });
      if (!fs.existsSync(body.videoPath)) {
        return json(res, 400, { error: 'video file not found' });
      }

      const audioPath = body.videoPath.replace(/\.(mp4|mov|mkv|webm|flv)$/i, '.wav');
      await run('ffmpeg', [
        '-y',
        '-i',
        body.videoPath,
        '-vn',
        '-ac',
        '1',
        '-ar',
        '16000',
        '-c:a',
        'pcm_s16le',
        audioPath
      ]);

      if (!fs.existsSync(audioPath)) {
        return json(res, 500, { error: 'ffmpeg 未产出 wav' });
      }
      return json(res, 200, {
        audioPath,
        size: fs.statSync(audioPath).size
      });
    }

    if (pathname === '/api/video/probe' && method === 'POST') {
      const body = await readBody(req);
      if (!body.videoPath) return json(res, 400, { error: 'missing videoPath' });
      const duration = await probeDuration(body.videoPath);
      return json(res, 200, { duration });
    }

    if (pathname.startsWith('/api/audio/') && method === 'POST') {
      const body = await readBody(req);
      if (!body.audioPath) return json(res, 400, { error: 'missing audioPath' });
      if (!fs.existsSync(body.audioPath)) {
        return json(res, 400, { error: 'audio file not found' });
      }

      const routeMap = {
        '/api/audio/transcribe': '/transcribe',
        '/api/audio/lyrics': '/lyrics',
        '/api/audio/emotions': '/emotions',
        '/api/audio/bgm': '/bgm'
      };
      const target = routeMap[pathname];
      const data = await proxyToModel(target, body);
      return json(res, 200, data);
    }

    return json(res, 404, { error: 'not found' });
  } catch (err) {
    return json(res, 500, { error: err.message });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`BOLI sidecar listening on http://127.0.0.1:${PORT}`);
});
