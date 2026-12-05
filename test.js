(() => {
  "use strict";
  const config = window.R2_PILOT_CONFIG || {};
  const video = document.querySelector("#video");
  const playButton = document.querySelector("#play");
  const status = document.querySelector("#status");
  const range = document.querySelector("#range-result");
  const diagnostic = document.querySelector("#diagnostic");
  const seekButtons = [...document.querySelectorAll("[data-seek]")];
  let startedAt = null;
  let firstFrame = false;
  let buffering = 0;
  let waiting = false;
  let checkingRange = false;
  if (config.title) document.querySelector("#video-title").textContent = config.title;
  let source;
  try {
    source = new URL(config.videoUrl);
    if (source.protocol !== "https:") throw new Error("HTTPS required");
  } catch {
    status.textContent = "测试页已准备好，等待连接 R2 视频后开始试播。";
    range.textContent = "待连接";
    return;
  }
  video.src = source.href;
  playButton.disabled = false;
  status.textContent = "已就绪。点击播放视频，开始本次测试。";
  async function checkRange() {
    if (checkingRange) return;
    checkingRange = true;
    range.textContent = "检查中";
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch(source.href, {headers: {Range: "bytes=0-0"}, signal: controller.signal});
      const contentRange = response.headers.get("content-range");
      const type = response.headers.get("content-type") || "";
      if (response.body) await response.body.cancel();
      if (response.status === 206 && /^bytes 0-0\//i.test(contentRange || "")) {
        range.textContent = "已支持";
        diagnostic.textContent = `字节范围请求返回 206；视频类型：${type || "未提供"}。请继续实际拖动进度条，观察跳转后的等待时间。`;
      } else {
        range.textContent = "需复查";
        diagnostic.textContent = `范围请求返回 ${response.status}，请检查存储端的进度跳转支持。`;
      }
    } catch {
      range.textContent = "暂不可读取";
      diagnostic.textContent = "未能读取范围请求结果，可能是网络或跨域配置。请仍尝试播放及拖动进度条，以实际表现为准。";
    } finally {
      clearTimeout(timeout);
    }
  }
  video.addEventListener("play", () => {
    if (startedAt === null) startedAt = performance.now();
    playButton.textContent = "继续播放";
    status.textContent = "正在加载视频…";
    void checkRange();
  });
  video.addEventListener("playing", () => {
    if (!firstFrame) {
      firstFrame = true;
      const elapsed = Math.max(0, (performance.now() - (startedAt ?? performance.now())) / 1000);
      document.querySelector("#first-frame").textContent = `${elapsed.toFixed(1)} 秒`;
    }
    waiting = false;
    status.textContent = "正在播放。可以拖动进度条或点击下方跳转按钮。";
  });
  video.addEventListener("waiting", () => {
    if (firstFrame && !video.seeking && !waiting && !video.paused) {
      buffering += 1;
      document.querySelector("#buffer-count").textContent = String(buffering);
    }
    waiting = true;
    status.textContent = "正在缓冲，请留意等待时间。";
  });
  video.addEventListener("loadedmetadata", () => {
    for (const button of seekButtons) button.disabled = !(Number.isFinite(video.duration) && video.duration > 0);
  });
  video.addEventListener("seeking", () => { status.textContent = "正在跳转到新位置…"; });
  video.addEventListener("seeked", () => { status.textContent = "进度已跳转。请继续播放，观察是否顺畅。"; });
  video.addEventListener("ended", () => { status.textContent = "播放结束。可重新播放，或拖动到任意位置测试。"; });
  video.addEventListener("error", () => {
    status.textContent = "视频暂时无法播放，请检查视频链接及网络后刷新重试。";
    diagnostic.textContent = `播放器错误代码：${video.error?.code ?? "未知"}。`;
  });
  playButton.addEventListener("click", async () => {
    if (startedAt === null) startedAt = performance.now();
    try { await video.play(); } catch { status.textContent = "请点击播放器里的播放按钮重试。"; }
  });
  for (const button of seekButtons) button.addEventListener("click", () => {
    if (Number.isFinite(video.duration)) video.currentTime = video.duration * Number(button.dataset.seek);
  });
})();
