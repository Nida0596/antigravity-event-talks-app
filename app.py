import time
import urllib.request
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# Thread-safe/simple in-memory cache for feed data
feed_cache = {
    "data": None,
    "last_fetched": 0
}
CACHE_TTL = 600  # 10 minutes cache TTL

def fetch_and_parse_feed():
    # Adding a realistic user-agent to bypass potential firewall blocking
    req = urllib.request.Request(
        FEED_URL,
        headers={
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        }
    )
    with urllib.request.urlopen(req) as response:
        xml_data = response.read()
    
    root = ET.fromstring(xml_data)
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    
    entries = []
    for entry in root.findall('atom:entry', ns):
        title_elem = entry.find('atom:title', ns)
        updated_elem = entry.find('atom:updated', ns)
        id_elem = entry.find('atom:id', ns)
        
        title = title_elem.text if title_elem is not None else 'Unknown Date'
        updated = updated_elem.text if updated_elem is not None else ''
        entry_id = id_elem.text if id_elem is not None else ''
        
        # Find alternate link or direct link
        link_elem = entry.find("atom:link[@rel='alternate']", ns)
        if link_elem is None:
            link_elem = entry.find("atom:link", ns)
        link = link_elem.attrib.get('href') if link_elem is not None else ''
        
        # Extract HTML content
        content_elem = entry.find('atom:content', ns)
        content = content_elem.text if content_elem is not None else ''
        
        entries.append({
            'id': entry_id,
            'title': title,
            'updated': updated,
            'link': link,
            'content': content
        })
        
    return entries

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/releases')
def get_releases():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    now = time.time()
    
    if force_refresh or not feed_cache["data"] or (now - feed_cache["last_fetched"] > CACHE_TTL):
        try:
            entries = fetch_and_parse_feed()
            feed_cache["data"] = entries
            feed_cache["last_fetched"] = now
            return jsonify({
                "success": True,
                "data": entries,
                "source": "live",
                "last_fetched": feed_cache["last_fetched"]
            })
        except Exception as e:
            # Fallback to cache if available
            if feed_cache["data"]:
                return jsonify({
                    "success": False,
                    "error": str(e),
                    "data": feed_cache["data"],
                    "source": "cache_fallback",
                    "last_fetched": feed_cache["last_fetched"]
                }), 200
            else:
                return jsonify({
                    "success": False,
                    "error": str(e)
                }), 500
    
    return jsonify({
        "success": True,
        "data": feed_cache["data"],
        "source": "cache",
        "last_fetched": feed_cache["last_fetched"]
    })

if __name__ == '__main__':
    app.run(debug=True, port=5000)
