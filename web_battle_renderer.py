from __future__ import annotations

import base64
import json
import logging
import os
import shutil
import socket
import struct
import subprocess
import tempfile
import time
import urllib.request
import uuid
from contextlib import contextmanager, suppress
from io import BytesIO
from itertools import pairwise
from pathlib import Path
from typing import Any

import psutil
from PIL import GifImagePlugin, Image, ImageChops
from websockets.exceptions import ConnectionClosed
from websockets.sync.client import connect

try:
    from .spectator_replay import battle_payload as _battle_payload
except ImportError:
    from spectator_replay import battle_payload as _battle_payload

logger = logging.getLogger(__name__)

# GIF delays are stored in centiseconds.
GIF_FRAME_INTERVAL_MS = 80


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _cdp_call(
    ws: Any, state: dict[str, int], method: str, params: dict[str, Any] | None = None
) -> dict[str, Any]:
    state["id"] += 1
    request_id = state["id"]
    ws.send(json.dumps({"id": request_id, "method": method, "params": params or {}}))
    while True:
        message = json.loads(ws.recv(timeout=30))
        if message.get("id") == request_id:
            if "error" in message:
                raise RuntimeError(f"Chrome {method}: {message['error']}")
            return message


def _evaluate(ws: Any, state: dict[str, int], expression: str) -> Any:
    result = _cdp_call(
        ws,
        state,
        "Runtime.evaluate",
        {
            "expression": expression,
            "returnByValue": True,
            "awaitPromise": True,
        },
    )["result"]
    if "exceptionDetails" in result:
        raise RuntimeError(f"Battle export failed: {result['exceptionDetails']}")
    return result["result"].get("value")


def _devtools_endpoint(port: int) -> str:
    url = f"http://127.0.0.1:{port}/json"
    for _ in range(100):
        try:
            with urllib.request.urlopen(url, timeout=1) as response:
                pages = json.load(response)
            for page in pages:
                if page.get("type") == "page" and page.get("webSocketDebuggerUrl"):
                    return str(page["webSocketDebuggerUrl"])
        except (OSError, ValueError):
            pass
        time.sleep(0.05)
    raise RuntimeError("Chrome DevTools endpoint unavailable")


def _active_children(children):
    active = []
    for child in children:
        with suppress(psutil.NoSuchProcess):
            if child.is_running() and child.status() != psutil.STATUS_ZOMBIE:
                active.append(child)
    return active


def _stop_browser(process, ws=None, state=None):
    children = []
    with suppress(psutil.NoSuchProcess):
        children = psutil.Process(process.pid).children(recursive=True)
    if ws is not None and state is not None:
        state["id"] += 1
        with suppress(OSError, ConnectionClosed):
            ws.send(json.dumps({"id": state["id"], "method": "Browser.close"}))
    try:
        process.wait(timeout=5)
    except subprocess.TimeoutExpired:
        process.terminate()
        try:
            process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait(timeout=5)
    _, remaining = psutil.wait_procs(_active_children(children), timeout=3)
    for action in ("terminate", "kill"):
        for child in _active_children(remaining):
            with suppress(psutil.NoSuchProcess):
                getattr(child, action)()
        _, remaining = psutil.wait_procs(_active_children(remaining), timeout=3)
    if _active_children(remaining):
        raise RuntimeError("Chromium child processes did not stop before profile cleanup")


@contextmanager
def _browser():
    chrome = os.environ.get("NAME_FIGHT_CHROME", "/opt/google/chrome/chrome")
    if not Path(chrome).exists():
        chrome = shutil.which("google-chrome") or shutil.which("chromium") or shutil.which("chromium-browser") or ""
    if not chrome:
        raise RuntimeError("Chrome is not installed")
    port = _free_port()
    with tempfile.TemporaryDirectory(prefix="namefight-chrome-") as profile_dir:
        process = subprocess.Popen(
            [
                chrome,
                "--headless=new",
                "--no-sandbox",
                "--disable-gpu",
                "--window-size=900,760",
                "--disable-dev-shm-usage",
                "--no-first-run",
                "--no-default-browser-check",
                "--disable-breakpad",
                "--allow-file-access-from-files",
                f"--user-data-dir={profile_dir}",
                f"--remote-debugging-port={port}",
                "about:blank",
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        try:
            endpoint = _devtools_endpoint(port)
            # Keep local pixel traffic off environment-configured HTTP proxies.
            with (
                socket.create_connection(("127.0.0.1", port), timeout=10) as transport,
                connect(
                    endpoint,
                    sock=transport,
                    max_size=50_000_000,
                    open_timeout=10,
                    compression=None,
                ) as ws,
            ):
                state = {"id": 0}
                _cdp_call(ws, state, "Page.enable")
                try:
                    yield ws, state
                finally:
                    _stop_browser(process, ws, state)
        finally:
            if process.poll() is None:
                _stop_browser(process)


def _capture_frames(
    ws: Any, state: dict[str, int], page: Path, video: bool, spool: Any
) -> tuple[list[tuple[int, int]], list[int]]:
    _cdp_call(ws, state, "Page.navigate", {"url": page.as_uri()})
    for _ in range(100):
        if _evaluate(
            ws,
            state,
            f"location.href === {json.dumps(page.as_uri())} && document.body?.dataset.ready === '1' && typeof window.prepareExport === 'function'",
        ):
            break
        time.sleep(0.05)
    else:
        raise RuntimeError("Web battle canvas did not finish loading")
    clip = _evaluate(ws, state, "window.prepareExport()")
    # The renderer shares its presentation clock with the HUD and sound.
    times = _frame_times(int(clip.pop("duration")))
    if video:
        times = list(range(0, times[-1], 50)) + [times[-1]]
    result = _cdp_call(
        ws,
        state,
        "Page.captureScreenshot",
        {
            "format": "png",
            "fromSurface": True,
            "captureBeyondViewport": True,
            "clip": clip,
        },
    )
    background = result["result"]["data"]
    _evaluate(ws, state, f"window.initializeExport({json.dumps(background)})")
    offsets = []
    previous = None
    for frame_time in times:
        raw = _evaluate(ws, state, f"window.exportRawFrame({frame_time})")
        previous = _apply_frame_patch(previous, raw)
        if raw["patchWidth"] == 0:
            offsets.append(offsets[-1])
            continue
        data = b"NFR1" + struct.pack("<II", *previous.size) + previous.tobytes()
        offsets.append((spool.tell(), len(data)))
        spool.write(data)
    return offsets, times


def _apply_frame_patch(
    previous: Image.Image | None, raw: dict[str, Any]
) -> Image.Image:
    values = [
        raw[key] for key in ("width", "height", "x", "y", "patchWidth", "patchHeight")
    ]
    if any(type(value) is not int for value in values):
        raise ValueError("Invalid raw frame dimensions")
    width, height, x, y, patch_width, patch_height = values
    if not (0 < width <= 720 and 0 < height <= 2048):
        raise ValueError("Raw frame exceeds export bounds")
    if not (
        0 <= x <= width
        and 0 <= y <= height
        and 0 <= patch_width <= width - x
        and 0 <= patch_height <= height - y
    ):
        raise ValueError("Raw frame patch is outside the canvas")
    if (patch_width == 0) != (patch_height == 0):
        raise ValueError("Invalid empty raw frame patch")
    pixels = base64.b64decode(raw["data"], validate=True)
    if len(pixels) != patch_width * patch_height * 4:
        raise ValueError("Truncated raw frame patch")
    if previous is None:
        if (x, y, patch_width, patch_height) != (0, 0, width, height):
            raise ValueError("First raw frame must cover the full canvas")
        previous = Image.new("RGBA", (width, height))
    elif previous.size != (width, height):
        raise ValueError("Raw frame canvas changed within a bout")
    if patch_width:
        patch = Image.frombytes("RGBA", (patch_width, patch_height), pixels)
        previous.paste(patch, (x, y))
    return previous


def _read_frame(spool: Any, offset: tuple[int, int]) -> Image.Image:
    spool.seek(offset[0])
    data = spool.read(offset[1])
    if data[:4] == b"NFR1":
        width, height = _frame_size(data[:12])
        if len(data) != 12 + width * height * 4:
            raise ValueError("Truncated raw frame")
        return Image.frombytes("RGBA", (width, height), data[12:]).convert("RGB")
    with Image.open(BytesIO(data)) as frame:
        return frame.convert("RGB")


def _frame_size(header: bytes) -> tuple[int, int]:
    if header[:4] == b"NFR1":
        if len(header) < 12:
            raise ValueError("Truncated raw frame header")
        width, height = struct.unpack("<II", header[4:12])
        if not (0 < width <= 720 and 0 < height <= 2048):
            raise ValueError("Invalid raw frame size")
        return width, height
    with Image.open(BytesIO(header)) as frame:
        return frame.size


def _write_gif(
    spool: Any, offsets: list[tuple[int, int]], durations: list[int], output_path: Path
) -> None:
    # Sample across every bout; reserve index 255 for unchanged pixels.
    count = min(24, len(offsets))
    samples = []
    for index in range(count):
        frame = _read_frame(
            spool, offsets[index * (len(offsets) - 1) // max(1, count - 1)]
        )
        frame.thumbnail((240, 180), Image.Resampling.BILINEAR)
        samples.append(frame)
    contact = Image.new("RGB", (240 * count, 180), "white")
    for index, frame in enumerate(samples):
        contact.paste(frame, (index * 240, 0))
    # Reserve palette capacity for colored effects instead of the gray background.
    base_count = 95
    effect_count = 32
    base = contact.quantize(
        colors=base_count, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE
    )
    colorful = [
        pixel
        for pixel in contact.getdata()
        if max(pixel) - min(pixel) >= 35 and max(pixel) >= 70
    ]
    if colorful:
        effects = Image.new("RGB", (len(colorful), 1))
        effects.putdata(colorful)
        effects = effects.quantize(
            colors=effect_count,
            method=Image.Quantize.MEDIANCUT,
            dither=Image.Dither.NONE,
        )
        colors = (
            base.getpalette()[: base_count * 3]
            + effects.getpalette()[: effect_count * 3]
        )
    else:
        colors = contact.quantize(
            colors=127, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE
        ).getpalette()[:381]
    palette = Image.new("P", (1, 1))
    palette.putpalette(colors + colors[:3] * 129)
    # Different bouts can wrap their HUD text to different heights.
    width = height = 0
    for position, length in offsets:
        spool.seek(position)
        frame_width, frame_height = _frame_size(spool.read(min(length, 128)))
        width, height = max(width, frame_width), max(height, frame_height)
    previous = None
    pending = None
    pending_duration = 0
    with output_path.open("wb") as output:

        def emit(frame: Image.Image, duration: int) -> None:
            nonlocal previous
            if previous is None:
                header, _ = GifImagePlugin.getheader(frame, info={"loop": 0})
                for block in header:
                    output.write(block)
                encoded = frame
                origin = (0, 0)
            else:
                # Compare palette indices, including colors with equal luminance.
                delta = ImageChops.difference(
                    Image.frombytes("L", frame.size, frame.tobytes()),
                    Image.frombytes("L", previous.size, previous.tobytes()),
                )
                box = delta.getbbox()
                if box is None:
                    return
                encoded = frame.crop(box)
                unchanged = delta.crop(box).point(
                    lambda value: 255 if value == 0 else 0
                )
                encoded.paste(255, mask=unchanged)
                origin = box[:2]
            for block in GifImagePlugin.getdata(
                encoded, offset=origin, duration=duration, disposal=1, transparency=255
            ):
                output.write(block)
            previous = frame

        last_offset = None
        for offset, duration in zip(offsets, durations):
            if offset == last_offset:
                pending_duration += duration
                continue
            last_offset = offset
            rgb = _read_frame(spool, offset)
            if rgb.size != (width, height):
                padded = Image.new("RGB", (width, height), "white")
                padded.paste(rgb, (0, 0))
                rgb = padded
            frame = rgb.quantize(palette=palette, dither=Image.Dither.NONE)
            # Keep the transparency slot out of opaque frame data.
            frame = frame.point(list(range(127)) + [0] * 129)
            frame.putpalette(palette.getpalette())
            if pending is not None and frame.tobytes() == pending.tobytes():
                pending_duration += duration
            else:
                if pending is not None:
                    emit(pending, pending_duration)
                pending, pending_duration = frame, duration
        if pending is not None:
            emit(pending, pending_duration)
        output.write(b";")


def _frame_times(duration_ms: int) -> list[int]:
    """Sample the entire replay, retaining its exact final timestamp."""
    duration_ms = ((max(1900, duration_ms) + 9) // 10) * 10
    interval = 100 if duration_ms >= 25000 else GIF_FRAME_INTERVAL_MS
    return list(range(0, duration_ms, interval)) + [duration_ms]


def _video_encoder() -> str | None:
    """Use an installed H.264 encoder, without downloading at render time."""
    system = shutil.which("ffmpeg")
    if system:
        return system
    try:
        import imageio_ffmpeg

        return imageio_ffmpeg.get_ffmpeg_exe()
    except (ImportError, RuntimeError, OSError):
        return None


def _write_sound_replay(ws, state, encoder, spool, offsets, durations, output, work_dir):
    # The shared JS timeline runs inside the same isolated page as the frames.
    audio = Path(__file__).resolve().parent / "web" / "frontend" / "src" / "audio"
    effects = base64.b64encode((audio / "effects.mp3").read_bytes()).decode("ascii")
    cues = json.loads((audio / "cues.json").read_text(encoding="utf-8"))
    length = sum(durations)
    pcm = _evaluate(
        ws, state, f"window.exportBattleSound({length}, {json.dumps(effects)}, {json.dumps(cues)})"
    )
    samples = base64.b64decode(pcm, validate=True)
    if len(samples) != length * 48:
        raise ValueError("Unexpected battle audio length")
    track = Path(work_dir) / "battle.pcm"
    track.write_bytes(samples)
    width, height = _read_frame(spool, offsets[0]).size
    args = [
        encoder, "-nostdin", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", f"{width}x{height}", "-framerate", "20", "-i", "pipe:0",
        "-f", "s16le", "-ar", "24000", "-ac", "1", "-i", str(track),
        "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2", "-c:v", "libx264", "-preset", "veryfast",
        "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-movflags", "+faststart",
        "-shortest", str(output),
    ]
    with subprocess.Popen(args, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL) as process:
        try:
            elapsed = written = 0
            for offset, duration in zip(offsets, durations):
                elapsed += duration
                rgb = _read_frame(spool, offset).tobytes()
                while written < elapsed:
                    process.stdin.write(rgb)
                    written += 50
            process.stdin.close()
            if process.wait(timeout=60):
                raise RuntimeError("FFmpeg could not encode the replay")
        finally:
            if process.poll() is None:
                process.kill()


def _render_payloads(payloads: list[dict[str, Any]], data_dir: str, *, sound: bool = False) -> str | None:
    if not payloads:
        return None
    static_dir = Path(__file__).resolve().parent / "web_animation"
    template = static_dir / "index_hud.html"
    if not template.exists():
        return None
    Path(data_dir).mkdir(parents=True, exist_ok=True)
    output_path = Path(data_dir) / f"tmp_battle_{uuid.uuid4().hex[:8]}.gif"
    encoder = _video_encoder() if sound and len(payloads) == 1 and any(
        event.get("type") == "attack" and event.get("martialArtId") in
        ("sword_ittoryu", "sword_xiaoyaowuxiang", "staff_yuejiaqiang")
        for event in payloads[0]["events"]
    ) else None
    started = time.perf_counter()
    try:
        with (
            tempfile.TemporaryDirectory(prefix="namefight-render-") as work_dir,
            tempfile.SpooledTemporaryFile(max_size=32 * 1024 * 1024) as spool,
        ):
            offsets: list[tuple[int, int]] = []
            durations: list[int] = []
            with _browser() as (ws, state):
                for index, payload in enumerate(payloads):
                    inline = json.dumps(payload, ensure_ascii=True).replace(
                        "<", "\\u003c"
                    )
                    html = template.read_text(encoding="utf-8")
                    html = html.replace(
                        "<head>", f'<head><base href="{static_dir.as_uri()}/">', 1
                    )
                    html = html.replace(
                        '<script src="./battle-inline.js"></script>',
                        f"<script>window.__BATTLE__={inline};</script>",
                        1,
                    )
                    page = Path(work_dir) / f"battle-{index}.html"
                    page.write_text(html, encoding="utf-8")
                    frames, times = _capture_frames(ws, state, page, bool(encoder), spool)
                    offsets.extend(frames)
                    durations.extend([b - a for a, b in pairwise(times)] + [500])
                if encoder:
                    video = output_path.with_suffix(".mp4")
                    try:
                        _write_sound_replay(
                            ws, state, encoder, spool, offsets, durations, video, work_dir
                        )
                        return str(video)
                    except Exception as exc:
                        video.unlink(missing_ok=True)
                        logger.warning("[name_fight] Video export failed, using GIF: %s", exc)
            captured = time.perf_counter()
            _write_gif(spool, offsets, durations, output_path)
        logger.info(
            "[name_fight] GIF frames=%d capture=%.2fs encode=%.2fs bytes=%d",
            len(offsets),
            captured - started,
            time.perf_counter() - captured,
            output_path.stat().st_size,
        )
        return str(output_path)
    except BaseException:
        output_path.unlink(missing_ok=True)
        raise


def render_battle_animation(
    fighter_a: dict[str, Any],
    fighter_b: dict[str, Any],
    result: dict[str, Any],
    data_dir: str,
    title: str = "江湖对决回放",
    sound: bool = False,
) -> str | None:
    del title
    payload = _battle_payload(fighter_a, fighter_b, result)
    return _render_payloads([payload], data_dir, sound=sound) if payload else None


def render_battle_sequence(
    segments: list[dict[str, Any]],
    data_dir: str,
    title: str = "江湖对决回放",
) -> str | None:
    del title
    payloads = []
    for segment in segments:
        payload = _battle_payload(
            segment.get("fighter_a") or {},
            segment.get("fighter_b") or {},
            segment.get("result") or {},
        )
        if payload is not None:
            payloads.append(payload)
    return _render_payloads(payloads, data_dir)
