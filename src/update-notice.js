// 标题页的版本号与更新提示。
// 桌面版：外壳（electron/main.cjs）在后台下载好新版再告诉这里。网页版：隔几分钟看一眼线上版本。
// 只在标题页提示，点了才换，绝不打断战斗。
const POLL_MS = 5 * 60 * 1000;

export function describeUpdate({ version, next, app, failed, blocked }) {
  if (next) return { text: `新版${next.version === version ? "" : ` v${next.version} `}已就绪，点这里换上`, ready: true };
  if (app) return { text: `新程序 v${app} 已下载，退出游戏时自动安装`, ready: false };
  if (failed) return { text: `新程序 v${failed} 没有装上，请到 ensis.pages.dev 重新下载安装`, ready: false };
  if (blocked) return { text: "把游戏移到「应用程序」文件夹，才能自动更新", ready: false };
  return null;
}

async function readVersion() {
  const response = await fetch("./package.json", { cache: "no-store" });
  return response.ok ? response.json() : null;
}

// 定时看，切回这个页面时也看
function pollRegularly(look) {
  setInterval(look, POLL_MS);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) look(); });
}

export function watchUpdates({
  version, notice, desktop = window.starbladeDesktop, read = readVersion, every = pollRegularly, reload = () => location.reload(),
}) {
  const show = state => {
    if (state.version) version.textContent = `版本 v${state.version}${state.local ? " · 本机项目" : ""}`;
    const update = describeUpdate(state);
    notice.textContent = update?.text || "";
    notice.disabled = !update?.ready;
    notice.classList.toggle("hidden", !update);
  };
  if (desktop) {
    notice.addEventListener("click", () => desktop.applyUpdate());
    desktop.onUpdate?.(show); // 4.4.0 及更早的外壳没有这个接口
    return;
  }
  notice.addEventListener("click", reload);
  watchSite({ show, read, every });
}

// starbladeBuild 是发布脚本写进去的提交时间，本机开发时没有，也就不轮询。
async function watchSite({ show, read, every }) {
  const mine = await read().catch(() => null);
  if (!mine) return;
  show({ version: mine.version });
  if (!mine.starbladeBuild) return;
  every(async () => {
    const live = await read().catch(() => null); // 断网时下次再看
    if (live?.starbladeBuild > mine.starbladeBuild) show({ version: mine.version, next: { version: live.version } });
  });
}
