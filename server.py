#!/usr/bin/env python3
"""
Threaded static + .env config server for Gemini Monopoly.
Uses a large socket backlog (request_queue_size = 128) bound to 127.0.0.1 so
concurrent ES module imports never hit ERR_CONNECTION_RESET.
"""
import json
import os
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
ENV_PATH = os.path.join(ROOT_DIR, ".env")
ROLES_PATH = os.path.join(ROOT_DIR, "data", "roles.json")


def load_roles_file(path):
    if not os.path.exists(path):
        return {}
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}


def resolve_role_definition(roles_map, role_name):
    if not role_name:
        return None, None
    if role_name in roles_map:
        return role_name, roles_map[role_name]
    lower_target = role_name.lower()
    for name, defn in roles_map.items():
        if name.lower() == lower_target:
            return name, defn
    for name, defn in roles_map.items():
        if isinstance(defn, dict) and str(defn.get("former_name", "")).lower() == lower_target:
            return name, defn
    return role_name, None


def parse_env_file(path):
    data = {}
    if not os.path.exists(path):
        return data
    with open(path, "r", encoding="utf-8") as f:
        for raw_line in f:
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            val = val.strip().strip('"').strip("'")
            data[key] = val
    return data


class MonopolyHandler(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "application/javascript; charset=utf-8",
        ".mjs": "application/javascript; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".html": "text/html; charset=utf-8",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT_DIR, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def copyfile(self, source, outputfile):
        try:
            super().copyfile(source, outputfile)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def do_GET(self):
        clean_path = self.path.split("?", 1)[0]

        # Block direct static downloads of raw .env files
        if os.path.basename(clean_path) == ".env":
            self.send_error(403, "Forbidden")
            return

        if clean_path == "/api/env":
            env = parse_env_file(ENV_PATH)
            roles_map = load_roles_file(ROLES_PATH)

            def agent_behavior(prefix, default_role):
                requested_role = env.get(f"{prefix}_ROLE", "") or default_role
                resolved_name, role_def = resolve_role_definition(roles_map, requested_role)
                role_def = role_def or {}

                colors_raw = env.get(f"{prefix}_FAVORED_COLORS", "")
                colors = (
                    [c.strip().lower() for c in colors_raw.split(",") if c.strip()]
                    if colors_raw
                    else [str(c).strip().lower() for c in role_def.get("favored_colors", [])]
                )
                reserve_raw = env.get(f"{prefix}_RESERVE_FLOOR", "")
                reserve_val = (
                    int(reserve_raw)
                    if reserve_raw.isdigit()
                    else role_def.get("reserve_floor")
                )
                behavior_prompt = env.get(f"{prefix}_BEHAVIOR", "") or role_def.get("behaviours", "")
                color_bias_raw = env.get(f"{prefix}_COLOR_BIAS", "")
                try:
                    color_bias_val = float(color_bias_raw) if color_bias_raw else float(role_def.get("color_bias", 0.5))
                except ValueError:
                    color_bias_val = float(role_def.get("color_bias", 0.5))

                return {
                    "role": resolved_name,
                    "difficultyLevel": role_def.get("difficulty_level", 3),
                    "difficulty": role_def.get("difficulty", "Medium"),
                    "reserveFloor": reserve_val,
                    "colorBias": color_bias_val,
                    "favoredColors": colors,
                    "personaPrompt": behavior_prompt,
                    "simParams": role_def.get("sim_params", {}),
                }

            if "GEMINI_FALLBACK_MODELS" in env:
                fallback_raw = env.get("GEMINI_FALLBACK_MODELS", "")
            else:
                fallback_raw = "gemma-4-31b-it,gemma-4-26b-a4b-it"
            fallback_models = [m.strip() for m in fallback_raw.split(",") if m.strip()]

            timeout_raw = env.get("GEMINI_TIMEOUT_MS", "6000").strip()
            timeout_ms = min(12000, max(1000, int(timeout_raw))) if timeout_raw.isdigit() else 6000

            groq_parts = []
            for env_key in ("GROQ_MODEL", "GROQ_MODELS", "GROQ_FALLBACK_MODELS"):
                raw_val = env.get(env_key, "")
                if raw_val:
                    groq_parts.extend([m.strip() for m in raw_val.split(",") if m.strip()])
            groq_models = list(dict.fromkeys(groq_parts)) or ["openai/gpt-oss-120b"]

            payload = json.dumps({
                "model": env.get("GEMINI_MODEL", "gemini-3.5-flash-lite"),
                "fallbackModels": fallback_models,
                "timeoutMs": timeout_ms,
                "groqApiKey": env.get("GROQ_API_KEY", ""),
                "groqModels": groq_models,
                "marcus": env.get("MARCUS_API_KEY", ""),
                "evelyn": env.get("EVELYN_API_KEY", ""),
                "leo": env.get("LEO_API_KEY", ""),
                "shared": env.get("SHARED_API_KEY", ""),
                "roles": roles_map,
                "behaviors": {
                    "marcus": agent_behavior("MARCUS", "The Shark"),
                    "evelyn": agent_behavior("EVELYN", "The Actuary"),
                    "leo": agent_behavior("LEO", "The Wildcard"),
                },
            }).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(payload)))
            self.end_headers()
            self.wfile.write(payload)
            return

        if clean_path == "/favicon.ico":
            self.send_response(204)
            self.end_headers()
            return

        super().do_GET()


class ReusableThreadingHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True
    request_queue_size = 128


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    server = ReusableThreadingHTTPServer(("127.0.0.1", port), MonopolyHandler)
    print(f"Monopoly Prime server running at http://127.0.0.1:{port}/index.html")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server.")
        server.server_close()