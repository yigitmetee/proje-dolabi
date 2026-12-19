import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

HOST = "127.0.0.1"
PORT = 17420
DOWNLOADS_DIR = Path.home() / "Downloads"
DOWNLOADS_DIR.mkdir(parents=True, exist_ok=True)

YT_URL_RE = re.compile(
    r"^https?://(www\.|m\.|music\.)?(youtube\.com/(watch\?|shorts/|live/)|youtu\.be/)",
    re.IGNORECASE,
)
PERCENT_RE = re.compile(r"\[download\]\s+(\d+(?:\.\d+)?)%")
CREATE_NO_WINDOW = 0x08000000 if os.name == "nt" else 0

JOBS = {}
JOB_ORDER = []
JOBS_LOCK = threading.Lock()


def trim_old_jobs():
    while len(JOB_ORDER) > 12:
        old_id = JOB_ORDER.pop()
        JOBS.pop(old_id, None)


def run_download(job_id, url, fmt, quality):
    yt_dlp = shutil.which("yt-dlp")
    ffmpeg = shutil.which("ffmpeg")

    if not yt_dlp:
        with JOBS_LOCK:
            JOBS[job_id]["status"] = "error"
            JOBS[job_id]["detail"] = "yt-dlp bulunamadı (PATH kontrol et)"
        return

    if not ffmpeg:
        with JOBS_LOCK:
            JOBS[job_id]["status"] = "error"
            JOBS[job_id]["detail"] = "ffmpeg bulunamadı (PATH kontrol et)"
        return

    cmd = [
        yt_dlp,
        "--no-playlist",
        "--newline",
        "--progress",
        "--windows-filenames",
        "-P",
        str(DOWNLOADS_DIR),
        "-o",
        "%(title)s.%(ext)s",
    ]

    if fmt == "mp3":
        cmd += ["-x", "--audio-format", "mp3", "--audio-quality", "0"]
    else:
        if quality in ("1080", "720", "480"):
            selector = (
                f"bestvideo[height<={quality}][ext=mp4]+bestaudio[ext=m4a]/"
                f"bestvideo[height<={quality}]+bestaudio/best[height<={quality}]"
            )
        else:
            selector = "bestvideo[ext=mp4]+bestaudio[ext=m4a]/bestvideo+bestaudio/best"
        cmd += ["-f", selector, "--merge-output-format", "mp4"]

    cmd.append(url)

    env = os.environ.copy()
    env["PYTHONIOENCODING"] = "utf-8"

    with JOBS_LOCK:
        JOBS[job_id]["status"] = "downloading"
        JOBS[job_id]["detail"] = "Hazırlanıyor..."

    last_err = ""
    try:
        proc = subprocess.Popen(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            encoding="utf-8",
            errors="replace",
            creationflags=CREATE_NO_WINDOW,
            env=env,
        )

        for raw_line in proc.stdout:
            line = raw_line.strip()
            if not line:
                continue

            if line.startswith("ERROR:"):
                last_err = line.replace("ERROR:", "").strip()

            m = PERCENT_RE.search(line)
            if m:
                pct = float(m.group(1))
                with JOBS_LOCK:
                    JOBS[job_id]["status"] = "downloading"
                    JOBS[job_id]["percent"] = min(100.0, pct)
                    JOBS[job_id]["detail"] = f"İndiriliyor %{pct:.0f}"
                continue

            if "[Merger]" in line:
                with JOBS_LOCK:
                    JOBS[job_id]["status"] = "processing"
                    JOBS[job_id]["percent"] = 99.0
                    JOBS[job_id]["detail"] = "Video ve ses birleştiriliyor..."
            elif "[ExtractAudio]" in line:
                with JOBS_LOCK:
                    JOBS[job_id]["status"] = "processing"
                    JOBS[job_id]["percent"] = 99.0
                    JOBS[job_id]["detail"] = "MP3'e dönüştürülüyor..."
            elif "has already been downloaded" in line:
                with JOBS_LOCK:
                    JOBS[job_id]["percent"] = 100.0
                    JOBS[job_id]["detail"] = "Dosya zaten mevcut"

        rc = proc.wait()
        with JOBS_LOCK:
            if rc == 0:
                JOBS[job_id]["status"] = "done"
                JOBS[job_id]["percent"] = 100.0
                JOBS[job_id]["detail"] = "İndirilenler klasörüne kaydedildi"
            else:
                JOBS[job_id]["status"] = "error"
                JOBS[job_id]["detail"] = last_err or f"İndirme başarısız (kod {rc})"
    except Exception as exc:
        with JOBS_LOCK:
            JOBS[job_id]["status"] = "error"
            JOBS[job_id]["detail"] = str(exc)


class BridgeHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        # pythonw.exe ile sessiz çalışırken stderr hatasını önler
        pass

    def _allowed_origin(self):
        origin = self.headers.get("Origin", "")
        if not origin:
            return ""
        if origin.startswith("chrome-extension://"):
            return origin
        return None

    def _send_json(self, code, payload):
        origin = self._allowed_origin()
        if origin is None:
            self.send_response(403)
            self.end_headers()
            return

        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        if origin:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        origin = self._allowed_origin()
        if origin is None:
            self.send_response(403)
            self.end_headers()
            return
        self.send_response(204)
        if origin:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)

        if parsed.path == "/health":
            self._send_json(
                200,
                {
                    "ok": True,
                    "yt_dlp": bool(shutil.which("yt-dlp")),
                    "ffmpeg": bool(shutil.which("ffmpeg")),
                    "downloads_dir": str(DOWNLOADS_DIR),
                },
            )
            return

        if parsed.path == "/jobs":
            with JOBS_LOCK:
                items = [JOBS[jid] for jid in JOB_ORDER if jid in JOBS]
            self._send_json(200, {"jobs": items[:5]})
            return

        if parsed.path == "/status":
            qs = parse_qs(parsed.query)
            jid = qs.get("id", [""])[0]
            with JOBS_LOCK:
                job = JOBS.get(jid)
            if not job:
                self._send_json(404, {"error": "İş bulunamadı"})
                return
            self._send_json(200, job)
            return

        self._send_json(404, {"error": "Geçersiz yol"})

    def do_POST(self):
        parsed = urlparse(self.path)

        if parsed.path == "/open-folder":
            try:
                if os.name == "nt":
                    os.startfile(str(DOWNLOADS_DIR))
                self._send_json(200, {"ok": True})
            except Exception as exc:
                self._send_json(500, {"error": str(exc)})
            return

        if parsed.path == "/download":
            length = int(self.headers.get("Content-Length", "0") or 0)
            try:
                raw = self.rfile.read(length).decode("utf-8")
                data = json.loads(raw) if raw else {}
            except Exception:
                self._send_json(400, {"error": "Geçersiz JSON"})
                return

            url = str(data.get("url", "")).strip()
            fmt = str(data.get("format", "mp4")).lower()
            quality = str(data.get("quality", "1080")).lower()
            title = str(data.get("title", "")).strip() or "YouTube Videosu"

            if not YT_URL_RE.match(url):
                self._send_json(400, {"error": "Geçerli bir YouTube video linki değil"})
                return
            if fmt not in ("mp4", "mp3"):
                fmt = "mp4"
            if quality not in ("best", "1080", "720", "480"):
                quality = "1080"

            job_id = uuid.uuid4().hex[:10]
            job = {
                "id": job_id,
                "title": title[:70],
                "format": fmt,
                "quality": "320k" if fmt == "mp3" else (quality if quality == "best" else f"{quality}p"),
                "status": "queued",
                "percent": 0.0,
                "detail": "Sıraya alındı...",
                "created": time.time(),
            }

            with JOBS_LOCK:
                JOBS[job_id] = job
                JOB_ORDER.insert(0, job_id)
                trim_old_jobs()

            t = threading.Thread(
                target=run_download, args=(job_id, url, fmt, quality), daemon=True
            )
            t.start()

            self._send_json(202, job)
            return

        self._send_json(404, {"error": "Geçersiz yol"})


if __name__ == "__main__":
    server = ThreadingHTTPServer((HOST, PORT), BridgeHandler)
    if sys.stdout:
        print(f"YT Grab köprüsü çalışıyor: http://{HOST}:{PORT}")
        print(f"İndirme klasörü: {DOWNLOADS_DIR}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()