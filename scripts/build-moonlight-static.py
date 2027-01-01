#!/usr/bin/env python3
"""Copy Moonlight Medical scene assets into the standalone static site."""

from __future__ import annotations

import json
import os
import shutil
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "public" / "scenes" / "moonlight"
DEST = ROOT / "moonlight-static"
SCENE_DIR = DEST / "scenes" / "moonlight"

ALIASES = {
    "01": "01-moonlight-clinic.png",
    "02": "02-1f-lobby.png",
    "03": "03-1f-elevator.png",
    "04": "04-1f-security.png",
    "05": "05-1f-canteen.png",
    "06": "06-1f-locker.png",
    "07": "07-2f-nurse-station.png",
    "08": "08-2f-treatment-ward.png",
    "09": "09-2f-prep-room.png",
    "10": "10-2f-emergency-or.png",
    "11": "11-2f-fourth-bed.png",
    "12": "12-3f-monitor.png",
    "13": "13-3f-live-feed.png",
    "14": "14-3f-psych-test.png",
    "15": "15-3f-observation.png",
    "16": "16-3f-isolation.png",
    "17": "17-3f-elevator-replay.png",
    "18": "18-4f-admin-office.png",
    "19": "19-4f-director-door.png",
    "20": "20-4f-director-office.png",
    "21": "21-4f-meeting.png",
    "22": "22-4f-soft-sound.png",
    "23": "23-b1-mech-control.png",
    "24": "24-b1-workshop.png",
    "25": "25-b1-tool-cabinet.png",
    "26": "26-b1-mezzanine.png",
    "27": "27-b1-warehouse.png",
    "28": "28-b1-transport.png",
    "29": "29-b1-after-door.png",
    "30": "30-all-emergency-lights.png",
}

FLOORS = {
    "01": "外觀",
    "02": "1F",
    "03": "1F",
    "04": "1F",
    "05": "1F",
    "06": "1F",
    "07": "2F",
    "08": "2F",
    "09": "2F",
    "10": "2F",
    "11": "2F",
    "12": "3F",
    "13": "3F",
    "14": "3F",
    "15": "3F",
    "16": "3F",
    "17": "3F",
    "18": "4F",
    "19": "4F",
    "20": "4F",
    "21": "4F",
    "22": "4F",
    "23": "B1",
    "24": "B1",
    "25": "B1",
    "26": "B1",
    "27": "B1",
    "28": "B1",
    "29": "B1",
    "30": "全館",
}


def link_or_copy(src: Path, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() or dest.is_symlink():
        dest.unlink()
    try:
        os.link(src, dest)
    except OSError:
        shutil.copy2(src, dest)


def scene_title(filename: str) -> str:
    stem = Path(filename).stem
    parts = stem.split(" ", 1)
    return parts[1] if len(parts) == 2 else stem


def main() -> None:
    if not SRC.is_dir():
        raise SystemExit(f"missing source directory: {SRC}")

    SCENE_DIR.mkdir(parents=True, exist_ok=True)
    alias_dir = DEST / "scenes" / "districts" / "probe-fearless"
    alias_dir.mkdir(parents=True, exist_ok=True)

    scenes = []
    film = None
    for src in sorted(SRC.iterdir()):
        if not src.is_file():
            continue
        link_or_copy(src, SCENE_DIR / src.name)
        if src.suffix.lower() == ".mp4":
            film = {
                "id": "fourth-bed-film",
                "title": "2F｜第四張床",
                "file": src.name,
                "path": f"scenes/moonlight/{src.name}",
                "urlPath": "/scenes/moonlight/" + quote(src.name),
                "bytes": src.stat().st_size,
                "aliases": [
                    "scenes/moonlight/VELENKA_2F_The_Fourth_Bed.mp4",
                    "scenes/districts/probe-fearless/VELENKA_2F_The_Fourth_Bed.mp4",
                ],
            }
            link_or_copy(src, alias_dir / src.name)
            continue

        number = src.name[:2]
        alias = ALIASES[number]
        link_or_copy(src, SCENE_DIR / f"{number}.png")
        link_or_copy(src, alias_dir / alias)
        title = scene_title(src.name)
        scenes.append(
            {
                "id": number,
                "floor": FLOORS[number],
                "title": title,
                "file": src.name,
                "path": f"scenes/moonlight/{src.name}",
                "urlPath": "/scenes/moonlight/" + quote(src.name),
                "asciiPath": f"/scenes/moonlight/{number}.png",
                "aliasPath": f"/scenes/districts/probe-fearless/{alias}",
                "bytes": src.stat().st_size,
            }
        )

    if film is None or len(scenes) != 30:
        raise SystemExit(f"expected 30 scenes and 1 film, got {len(scenes)} scenes, film={film is not None}")

    manifest = {
        "id": "moonlight",
        "title": "月光醫學",
        "subtitle": "第七臨床研究中心",
        "source": "public/scenes/moonlight",
        "sceneBase": "/scenes/moonlight/",
        "aliasBase": "/scenes/districts/probe-fearless/",
        "film": film,
        "scenes": scenes,
    }
    (DEST / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"wrote {DEST} with {len(scenes)} scenes and film")


if __name__ == "__main__":
    main()
