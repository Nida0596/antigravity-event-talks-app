# BigQuery Release Notes Dashboard

A premium, fast, and interactive web application that fetches, caches, and aggregates Google Cloud BigQuery release notes from the official Atom RSS feed. Built on a lightweight Python Flask backend and a modern vanilla HTML5/CSS3/JavaScript frontend.

---

## Key Features

- **Dynamic Feed Aggregator:** Real-time retrieval and rendering of Google Cloud BigQuery releases.
- **Backend Caching (10-minute TTL):** Speeds up rendering, avoids rate-limiting, and integrates fallback mechanisms if offline.
- **Glassmorphic UI Design:** Translucent panels, smooth micro-animations, glowing backdrops, and full responsive layout.
- **Client-Side Segmenting:** Parses entry XML/HTML markup to separate and categorize daily releases into clean, color-coded badges:
  - **Feature** (Emerald Green)
  - **Announcement** (Indigo Blue)
  - **Breaking Change** (Rose Crimson with alert animation)
  - **Issue** (Amber Orange)
  - **Change** (Violet Purple)
- **Interactive Metrics Dashboard:** Displays running totals of active releases. Clicking statistics cards filters the feed automatically.
- **Safeguarded Text Highlighting:** Seamless text-node word highlighting that matches search parameters without corrupting link targets or markup.
- **Theme Selection:** Features Dark and Light styles that save preferences in LocalStorage.
- **Refresh Mechanism:** An active refresh command with inline SVG spinner states.

---

## Project Structure

```text
bq-releases-notes/
│
├── app.py                # Flask Server entry point & API controllers
├── templates/
│   └── index.html        # App layout and structure
├── static/
│   ├── css/
│   │   └── style.css     # CSS Variables, grid architectures, animations
│   └── js/
│       └── app.js        # Core Javascript state & DOM parsing
├── .gitignore            # Git exclusion settings
└── README.md             # Repository Documentation
```

---

## Installation & Setup

### Prerequisites

Ensure you have **Python 3.x** and **pip** installed.

### 1. Clone or Move to Directory
Navigate to the root project folder:
```bash
cd bq-releases-notes
```

### 2. Install Dependencies
Install Flask using pip:
```bash
pip install flask
```

### 3. Run the Development Server
Launch the application:
```bash
python app.py
```

By default, Flask will host the server at **`http://127.0.0.1:5000`**. Open this URL in your web browser.

---

## How It Works

### The Backend (`app.py`)
1. Fetches the RSS XML feed from `https://docs.cloud.google.com/feeds/bigquery-release-notes.xml`.
2. Parses the entries with standard library `xml.etree.ElementTree`.
3. Maintains a simple thread-safe in-memory cache. If requests occur within 10 minutes, the server serves the cached results.
4. If a user clicks "Refresh Feed", it forces a live fetch to update the cache.

### The Frontend (`app.js`)
1. Downloads the list of notes via the `/api/releases` JSON endpoint.
2. Slices daily entries by `<h3>` markup headings to divide multiple announcements into single, targetable releases.
3. Groups and matches search keywords dynamically, injecting the result into the timeline feed.
