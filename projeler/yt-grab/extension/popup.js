const BRIDGE = "http://127.0.0.1:17420";
const YT_RE = /^https?:\/\/(www\.|m\.|music\.)?(youtube\.com\/(watch\?|shorts\/|live\/)|youtu\.be\/)/i;

const bridgeDot = document.getElementById("bridgeDot");
const bridgeText = document.getElementById("bridgeText");
const bridgeWarn = document.getElementById("bridgeWarn");
const btnFolder = document.getElementById("btnFolder");
const videoState = document.getElementById("videoState");
const videoTitle = document.getElementById("videoTitle");
const formatTabs = document.getElementById("formatTabs");
const qualityRow = document.getElementById("qualityRow");
const btnDownload = document.getElementById("btnDownload");
const jobsWrap = document.getElementById("jobsWrap");
const jobsList = document.getElementById("jobsList");

let state = {
  bridgeOk: false,
  url: "",
  title: "",
  format: "mp4",
  quality: "1080"
};

let pollTimer = null;
let lastJobsSig = "";

function cleanYouTubeTitle(raw) {
  return (raw || "")
    .replace(/^\(\d+\)\s*/, "")
    .replace(/\s*-\s*YouTube$/i, "")
    .trim();
}

function updateButtonState() {
  btnDownload.disabled = !(state.bridgeOk && Boolean(state.url));
  btnDownload.textContent =
    state.format === "mp3"
      ? "MP3 Olarak İndir"
      : `MP4 İndir (${state.quality === "best" ? "En İyi" : state.quality + "p"})`;
}

function applySelectionUI() {
  formatTabs.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.format === state.format);
  });
  qualityRow.classList.toggle("hidden", state.format === "mp3");
  qualityRow.querySelectorAll(".q-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.q === state.quality);
  });
  updateButtonState();
}

function savePrefs() {
  chrome.storage.local.set({
    ytGrabPrefs: { format: state.format, quality: state.quality }
  });
}

function loadPrefs() {
  return new Promise((resolve) => {
    chrome.storage.local.get(["ytGrabPrefs"], (res) => {
      if (res.ytGrabPrefs) {
        if (res.ytGrabPrefs.format === "mp4" || res.ytGrabPrefs.format === "mp3") {
          state.format = res.ytGrabPrefs.format;
        }
        if (["best", "1080", "720", "480"].includes(res.ytGrabPrefs.quality)) {
          state.quality = res.ytGrabPrefs.quality;
        }
      }
      applySelectionUI();
      resolve();
    });
  });
}

async function detectActiveVideo() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = tab?.url || "";

  if (YT_RE.test(url)) {
    state.url = url;
    state.title = cleanYouTubeTitle(tab.title) || "YouTube Videosu";
    videoState.textContent = "AKTİF VİDEO";
    videoTitle.textContent = state.title;
    videoTitle.classList.remove("muted");
  } else {
    state.url = "";
    state.title = "";
    videoState.textContent = "VİDEO BULUNAMADI";
    videoTitle.textContent = "İndirmek için bir YouTube videosu açın.";
    videoTitle.classList.add("muted");
  }
  updateButtonState();
}

async function checkBridge() {
  try {
    const res = await fetch(`${BRIDGE}/health`, { cache: "no-store" });
    const data = await res.json();

    if (!data.yt_dlp || !data.ffmpeg) {
      state.bridgeOk = false;
      bridgeDot.className = "dot err";
      bridgeText.textContent = "Eksik araç";
      const missing = [
        !data.yt_dlp ? "yt-dlp" : "",
        !data.ffmpeg ? "ffmpeg" : ""
      ].filter(Boolean).join(" ve ");
      bridgeWarn.textContent = `Yerel köprü açık ama ${missing} bulunamadı. Kurup bilgisayarı veya köprüyü yeniden başlatın.`;
      bridgeWarn.classList.remove("hidden");
    } else {
      state.bridgeOk = true;
      bridgeDot.className = "dot ok";
      bridgeText.textContent = "Köprü aktif";
      bridgeWarn.classList.add("hidden");
    }
  } catch {
    state.bridgeOk = false;
    bridgeDot.className = "dot err";
    bridgeText.textContent = "Köprü kapalı";
    bridgeWarn.textContent =
      "Yerel köprü çalışmıyor. bridge klasöründeki start_silent.vbs dosyasını çalıştırın.";
    bridgeWarn.classList.remove("hidden");
  }
  updateButtonState();
}

async function openJobInFolder(jobId) {
  if (!state.bridgeOk) return;
  try {
    await fetch(`${BRIDGE}/open-folder`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ job_id: jobId })
    });
  } catch {}
}

function renderJobs(jobs) {
  if (!jobs || jobs.length === 0) {
    lastJobsSig = "";
    jobsWrap.classList.add("hidden");
    return;
  }

  const sig = JSON.stringify(
    jobs.map((j) => [j.id, j.status, Math.round(j.percent || 0), j.detail])
  );
  if (sig === lastJobsSig) return;
  lastJobsSig = sig;

  jobsWrap.classList.remove("hidden");
  jobsList.innerHTML = "";

  for (const job of jobs) {
    const card = document.createElement("div");
    card.className = "job-card";

    const head = document.createElement("div");
    head.className = "job-head";

    const title = document.createElement("span");
    title.className = "job-title";
    title.textContent = job.title;

    const tag = document.createElement("span");
    tag.className = "job-tag";
    tag.textContent = `${job.format} · ${job.quality}`;

    head.appendChild(title);
    head.appendChild(tag);

    const barBg = document.createElement("div");
    barBg.className = "bar-bg";

    const barFill = document.createElement("div");
    barFill.className = "bar-fill" + (job.status === "error" ? " err" : "");
    barFill.style.width = `${Math.max(0, Math.min(100, job.percent || 0))}%`;
    barBg.appendChild(barFill);

    const detail = document.createElement("div");
    detail.className = "job-detail" + (job.status === "error" ? " err" : "");
    detail.textContent = job.detail || "";

    card.appendChild(head);
    card.appendChild(barBg);
    card.appendChild(detail);

    if (job.status === "done") {
      const openBtn = document.createElement("button");
      openBtn.className = "job-open-btn";
      openBtn.textContent = "📁 Klasörü Aç";
      openBtn.addEventListener("click", () => openJobInFolder(job.id));
      card.appendChild(openBtn);
    }

    jobsList.appendChild(card);
  }
}

async function fetchJobs() {
  if (!state.bridgeOk) return;
  try {
    const res = await fetch(`${BRIDGE}/jobs`, { cache: "no-store" });
    const data = await res.json();
    const jobs = data.jobs || [];
    renderJobs(jobs);

    const hasActive = jobs.some(
      (j) => j.status === "queued" || j.status === "downloading" || j.status === "processing"
    );
    if (hasActive && !pollTimer) {
      pollTimer = setInterval(fetchJobs, 700);
    } else if (!hasActive && pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  } catch {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }
}

formatTabs.addEventListener("click", (e) => {
  const btn = e.target.closest(".seg-btn");
  if (!btn) return;
  state.format = btn.dataset.format;
  applySelectionUI();
  savePrefs();
});

qualityRow.addEventListener("click", (e) => {
  const btn = e.target.closest(".q-btn");
  if (!btn) return;
  state.quality = btn.dataset.q;
  applySelectionUI();
  savePrefs();
});

btnDownload.addEventListener("click", async () => {
  if (!state.bridgeOk || !state.url) return;

  btnDownload.disabled = true;
  try {
    const res = await fetch(`${BRIDGE}/download`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url: state.url,
        title: state.title,
        format: state.format,
        quality: state.quality
      })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      bridgeWarn.textContent = err.error || "İndirme başlatılamadı.";
      bridgeWarn.classList.remove("hidden");
    } else {
      bridgeWarn.classList.add("hidden");
      await fetchJobs();
    }
  } catch {
    await checkBridge();
  } finally {
    updateButtonState();
  }
});

btnFolder.addEventListener("click", async () => {
  if (!state.bridgeOk) return;
  try {
    await fetch(`${BRIDGE}/open-folder`, { method: "POST" });
  } catch {}
});

(async () => {
  await loadPrefs();
  await detectActiveVideo();
  await checkBridge();
  if (state.bridgeOk) {
    await fetchJobs();
  }
})();