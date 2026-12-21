#!/usr/bin/env python3
"""YouTube Data API v3 + Analytics API helper for the Painel do Criador.

Credential lives in the registered connection custom.youtube; this helper only
ever holds a surrogate placed by dynamic_credentials.
"""
import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, timedelta

sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request, read_json_response

HOSTS = ["www.googleapis.com", "youtubeanalytics.googleapis.com"]


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise RuntimeError("redirect refused, verify the endpoint")


def get(url):
    request = urllib.request.Request(url, headers={"Accept": "application/json"})
    add_surrogate_to_request(request, "custom.youtube", allowed_hosts=HOSTS)
    try:
        with urllib.request.build_opener(NoRedirect()).open(request, timeout=30) as response:
            return read_json_response(response)
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", "replace")[:2000]
        print(json.dumps({"error": e.code, "body": body}, ensure_ascii=False))
        sys.exit(1)


def channel():
    q = urllib.parse.urlencode({
        "part": "snippet,statistics,contentDetails",
        "mine": "true",
    })
    data = get(f"https://www.googleapis.com/youtube/v3/channels?{q}")
    items = data.get("items") or []
    if not items:
        print(json.dumps({"error": "no_channel", "raw": data}, ensure_ascii=False))
        return
    c = items[0]
    sn, st = c.get("snippet", {}), c.get("statistics", {})
    uploads = (c.get("contentDetails", {}).get("relatedPlaylists", {}) or {}).get("uploads")
    print(json.dumps({
        "channel_id": c.get("id"),
        "title": sn.get("title"),
        "handle": sn.get("customUrl"),
        "published_at": sn.get("publishedAt"),
        "country": sn.get("country"),
        "subscribers": st.get("subscriberCount"),
        "views": st.get("viewCount"),
        "videos": st.get("videoCount"),
        "uploads_playlist": uploads,
    }, ensure_ascii=False))


def videos(playlist_id, max_results=10):
    q = urllib.parse.urlencode({
        "part": "snippet,contentDetails",
        "playlistId": playlist_id,
        "maxResults": max_results,
    })
    data = get(f"https://www.googleapis.com/youtube/v3/playlistItems?{q}")
    out = []
    for it in data.get("items", []):
        sn = it.get("snippet", {})
        out.append({
            "video_id": sn.get("resourceId", {}).get("videoId"),
            "title": sn.get("title"),
            "published_at": sn.get("publishedAt"),
            "thumbnail": (sn.get("thumbnails", {}).get("medium") or {}).get("url"),
        })
    ids = ",".join(v["video_id"] for v in out if v["video_id"])
    if ids:
        q2 = urllib.parse.urlencode({"part": "statistics", "id": ids})
        stats = get(f"https://www.googleapis.com/youtube/v3/videos?{q2}")
        by_id = {v["id"]: v.get("statistics", {}) for v in stats.get("items", [])}
        for v in out:
            s = by_id.get(v["video_id"], {})
            v["views"] = s.get("viewCount")
            v["likes"] = s.get("likeCount")
            v["comments"] = s.get("commentCount")
    print(json.dumps({"videos": out}, ensure_ascii=False))


def analytics(days=28):
    end = date.today() - timedelta(days=1)
    start = end - timedelta(days=days - 1)
    q = urllib.parse.urlencode({
        "ids": "channel==MINE",
        "startDate": start.isoformat(),
        "endDate": end.isoformat(),
        "metrics": "views,estimatedMinutesWatched,averageViewDuration,subscribersGained,subscribersLost,likes,comments,shares",
    })
    data = get(f"https://youtubeanalytics.googleapis.com/v2/reports?{q}")
    headers = [h.get("name") for h in data.get("columnHeaders", [])]
    rows = data.get("rows") or []
    print(json.dumps({
        "start": start.isoformat(), "end": end.isoformat(),
        "metrics": dict(zip(headers, rows[0])) if rows else {},
    }, ensure_ascii=False))


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "channel"
    if cmd == "channel":
        channel()
    elif cmd == "videos":
        videos(sys.argv[2], int(sys.argv[3]) if len(sys.argv) > 3 else 10)
    elif cmd == "analytics":
        analytics(int(sys.argv[2]) if len(sys.argv) > 2 else 28)
    else:
        print("usage: youtube.py channel|videos <uploads_playlist> [n]|analytics [days]")
        sys.exit(2)
