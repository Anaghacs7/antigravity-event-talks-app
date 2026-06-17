import urllib.request
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

def fetch_and_parse_feed():
    try:
        # Fetch the XML content with User-Agent to prevent blockages
        req = urllib.request.Request(
            FEED_URL, 
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'}
        )
        with urllib.request.urlopen(req) as response:
            xml_data = response.read()
            
        # Parse XML
        root = ET.fromstring(xml_data)
        
        # Atom namespace
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        
        entries = []
        for entry_node in root.findall('atom:entry', ns):
            title = entry_node.find('atom:title', ns).text
            updated = entry_node.find('atom:updated', ns).text
            
            link_node = entry_node.find('atom:link', ns)
            link = link_node.attrib.get('href') if link_node is not None else ""
            
            content_node = entry_node.find('atom:content', ns)
            content_html = content_node.text if content_node is not None else ""
            
            entries.append({
                'title': title.strip() if title else "",
                'updated': updated.strip() if updated else "",
                'link': link.strip() if link else "",
                'content': content_html.strip() if content_html else ""
            })
            
        return entries, None
    except Exception as e:
        return None, str(e)

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    entries, error = fetch_and_parse_feed()
    if error:
        return jsonify({'error': error}), 500
    return jsonify({'entries': entries})

if __name__ == '__main__':
    # Run locally on port 5000
    app.run(debug=True, host='127.0.0.1', port=5000)
