# 模型接入契约

BOLI 本体不含模型。所有推理走 `BOLI_MODEL_BASE` 指向的本地 HTTP 服务，只要实现下面 4 个端点即可替换任意后端（SenseVoice / Whisper / FunASR / 自研）。

## 1. POST /transcribe

**请求**

```json
{ "audioPath": "C:\\Users\\...\\Temp\\boli-work\\xxx.wav" }
```

**响应**

```json
{ "transcript": ["第一句人声", "第二句人声"] }
```

## 2. POST /lyrics

演唱段落逐句对齐。若实现方无法区分演唱与人声，可复用 ASR 结果 + 强制对齐。

**请求**

```json
{ "audioPath": "..." }
```

**响应**

```json
{
  "lyrics": [
    { "text": "第一句歌词", "startTime": 0.0, "endTime": 3.2, "confidence": 0.91 }
  ]
}
```

## 3. POST /emotions

**请求**

```json
{ "audioPath": "..." }
```

**响应**

```json
{
  "emotions": [
    { "timestamp": 0.0, "emotion": "平静", "intensity": 0.32 },
    { "timestamp": 4.5, "emotion": "激昂", "intensity": 0.88 }
  ]
}
```

`emotion` 取值需落在：`平静 | 激昂 | 舒缓 | 紧张 | 欢快 | 悲伤`。
`intensity` 为 0..1 浮点。

## 4. POST /bgm

**请求**

```json
{ "audioPath": "..." }
```

**响应**

```json
{ "title": "曲名", "artist": "艺人", "confidence": 0.87 }
```

识别失败时返回 `{"title": null, "confidence": 0}`，不要报错。

---

## 参考实现骨架

```python
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI()

class AudioReq(BaseModel):
    audioPath: str

@app.post("/transcribe")
def transcribe(req: AudioReq):
    # 调 SenseVoice / Whisper，返回分段文本
    return {"transcript": []}

@app.post("/lyrics")
def lyrics(req: AudioReq):
    return {"lyrics": []}

@app.post("/emotions")
def emotions(req: AudioReq):
    return {"emotions": []}

@app.post("/bgm")
def bgm(req: AudioReq):
    return {"title": None, "artist": None, "confidence": 0.0}
```

启动后设置：

```bash
set BOLI_MODEL_BASE=http://127.0.0.1:9100
```

方案 A：独立容器，端口 9100；方案 B：与 Ollama 同机不同端口，注意 VRAM 争抢，跑 9B 模型时别同时加载 ASR。
