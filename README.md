## ©️ Ownership & License

**Copyright © 2026 [Yohankristian / @efbe2121]. All Rights Reserved.**

This repository is shared for viewing and portfolio purposes only. You may not copy, redistribute, sell, or reuse the source code, custom World Edition board data, or visual assets without written permission from the author.

*Disclaimer: This is an unofficial personal/educational project. "Monopoly" is a registered trademark of Hasbro, Inc.; this project is not affiliated with or endorsed by Hasbro.*

# 🎩 Gemini Monopoly — Classic & World Edition

An object-oriented, multi-agent **Monopoly** web application where you compete against three distinct AI opponents (**Marcus**, **Evelyn**, and **Leo**) powered by **Google Gemini** (with automatic **Groq** failover and a built-in **Heuristic** offline mode).

Play on the original **40-tile Classic Board** or switch to the high-stakes **96-tile World Edition** double-ring board—complete with live **Board Talk**, **AI-to-AI banter**, **Table Trade Debates**, **Bank Auctions**, and a Cyber-Navy & Gold glassmorphic interface.

---

## ✨ Key Features

### 🗺️ Two Playable Board Editions
Switch seamlessly between modes from the Main Menu (starting cash and bank supply auto-adjust):

| Feature | 🏛️ Classic Board | 🌍 World Edition |
|---|---|---|
| **Grid Layout** | 11×11 Perimeter (**40 Tiles**) | 14×14 Double-Ring Spiral (**96 Tiles**: 52 Outer + 44 Inner) |
| **Property Sets** | 8 Color Groups (22 streets) | 20 Countries (55 cities, Vietnam `$60` → Switzerland `$560`) |
| **Building Costs** | `$50` – `$200` | Steps `+$20` per country (`$40` → `$420`, Hotels up to `$4,500` rent) |
| **Transit** | 4 Railroads (`$25 / $50 / $100 / $200`) | 12 International Airports (Additive `$50 × owned`, up to `$600`) |
| **Utilities** | 2 Utilities (`4× / 10×` dice) | 4 Global Utilities (`4× / 10× / 20× / 30×` dice) |
| **Economy** | `$1,500` start • `+$200` GO • `32H / 12Ht` | `$2,500` start • `+$300` GO • `80H / 30Ht` |
| **Passive Income** | None | `+$5` per unmortgaged deed every 2 turns (no cap) |
| **Card Decks** | 16 Chance + 16 Community Chest | 32 World Chance + 32 World Chest (64 custom cards) |

### 🧠 Multi-Agent AI & Live Table Politics
* **Parallel Per-Agent API Keys:** Assign separate Gemini API keys to Marcus, Evelyn, and Leo so all three agents think, bid, debate trades, and reply in chat simultaneously.
* **Dynamic Personalities & Difficulty (`data/roles.json`):** Pick table difficulty presets (Lv.1–Lv.5 Nightmare, Random Mix) or customize each opponent's persona, cash reserve floor, and playstyle.
* **Live Trade Debates:** Every trade is announced to the entire table—bystander AIs (and you) can warn or influence the target before they accept or decline.
* **Offline Heuristic Fallback:** No API keys? The game still plays smoothly using persona-aware heuristic logic.

### 🎨 Luxury UI & Polish
* **Cyber-Navy & Gold Glassmorphism** with custom background support (`assets/bg/board-bg.png`).
* **Double-Door Transitions** & **Opening Turn-Order Roll-Off** with automatic tie-breakers and winner confetti.
* **Deed Inspector** with live rent tables, mortgage controls, and isometric artwork placeholders (ready for custom art in `assets/deeds/`).
* **Official Rules Support:** Even building/selling, Bank house/hotel scarcity, 3-doubles speeding to Jail, live Bank Auctions, and optional Free Parking Pot house rule.

---

## 🚀 How to Start

> **Note:** Because the app uses ES Modules and fetches JSON card/role databases, it must be served over HTTP rather than opened directly via `file://`.

### Prerequisites
* **Python 3.8+** (used by `server.py` to serve static files and read your `.env` safely)
* A modern web browser (Chrome, Edge, Firefox, or Safari)

### 1. Clone the Repository
```bash
git clone https://github.com/efbe2121/Monopoly-with-AI.git
cd Monopoly-with-AI
```

### 2. (Optional) Configure API Keys in `.env`
Create a `.env` file in the project root if you want LLM-powered AI agents. You can also enter keys directly in the in-game **AI Inspector & Keys** panel, or skip this step to play in **Heuristic Mode**.

```env
# Per-agent Gemini keys (enables true parallel thinking & banter)
MARCUS_API_KEY=your_gemini_key_here
EVELYN_API_KEY=your_gemini_key_here
LEO_API_KEY=your_gemini_key_here

# Or use a single shared key for all agents
SHARED_API_KEY=your_gemini_key_here

# Optional model & failover settings
GEMINI_MODEL=gemini-3.5-flash-lite
GROQ_API_KEY=your_groq_key_here
```

### 3. Launch the Local Server

**Option A — Terminal (macOS / Linux / Windows):**
```bash
python3 server.py
```

**Option B — macOS Quick Launch:**
Double-click `start_monopoly.command` in Finder (or run `./start_monopoly.command` in Terminal).

### 4. Open in Browser
Navigate to:
```text
http://127.0.0.1:8765/index.html
```

Select **🏛️ Classic Board** or **🌍 World Edition**, choose your AI personalities, and click **🚪 New Game**!

---

## 📁 Project Structure

```text
├── index.html                  # Main Menu, Roll-Off stage, Board HUD & Modals
├── server.py                   # Local Python HTTP server + /api/env config endpoint
├── start_monopoly.command      # macOS one-click launcher
├── css/
│   └── style.css               # 11x11 & 14x14 grids, glassmorphism, doors & animations
├── data/
│   ├── board.js                # Classic (40) & World Edition (96) tile definitions & configs
│   ├── chance.json             # Classic Chance deck (16 cards)
│   ├── chest.json              # Classic Community Chest deck (16 cards)
│   ├── world_chance.json       # World Edition Chance deck (32 cards)
│   ├── world_chest.json        # World Edition Community Chest deck (32 cards)
│   └── roles.json              # AI agent personalities, difficulty levels & sim params
├── assets/
│   └── bg/board-bg.png         # Custom backdrop image
└── js/
    ├── main.js                 # Top-level MonopolyApp controller
    ├── models/                 # GameState.js, Player.js, Tile.js
    ├── engines/                # TurnEngine.js, BuildEngine.js, TradeEngine.js
    ├── services/               # AgentMaster.js, BoardTalk.js, CardDatabase.js, VoiceDirector.js, SoundManager.js
    └── ui/                     # BoardRenderer.js, UIManager.js, AssetPlaceholders.js
```

---

## 🛠️ Tech Stack
* **Frontend:** Vanilla ES6+ JavaScript (OOP architecture), HTML5, Tailwind CSS (CDN), Custom CSS Grid
* **Backend:** Lightweight Python 3 `http.server`
* **AI:** Google Gemini REST API + Groq OpenAI-compatible failover

---

## 🔑 Getting Your API Keys

You can play offline in heuristic mode out of the box, or add free-tier API keys so all three AI opponents think, negotiate, and banter live.

### Google AI Studio (Primary — Gemini)
1. Open [Google AI Studio — API Keys](https://aistudio.google.com/api-keys) and sign in with your Google account.
2. Click **Create API key**, select (or import) a Google Cloud project, and copy the generated key (`AIzaSy...`).
3. Paste it into your `.env` file as `SHARED_API_KEY` — or create separate keys for `MARCUS_API_KEY`, `EVELYN_API_KEY`, and `LEO_API_KEY` so all three agents run in parallel without sharing rate limits.

### GroqCloud (Optional Fast Failover)
1. Create a free account or sign in at [Groq Console](https://console.groq.com) (no credit card required for the Free tier).
2. Go to [Groq API Keys](https://console.groq.com/keys) and click **Create API Key**.
3. Copy the generated key (`gsk_...`) into `GROQ_API_KEY` in your `.env` file so the game automatically fails over to Groq (e.g., `openai/gpt-oss-120b` or `openai/gpt-oss-20b`) if Gemini times out or rate-limits.

---

## 🛠️ Credits & Quality Assurance

- **AI Collaboration:** Made by **Claude Sonnet 5** in collaboration with **Gemini 4 Neon**.
- **Author Verification:** Checked, tested, manually fixed, and troubleshooted by the author.