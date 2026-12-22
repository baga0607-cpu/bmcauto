"""Start the local Task-based BMC Agent service."""
from pathlib import Path
import sys

if __name__ == '__main__':
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'web_ui'))
    from app import app
    from operator_login import install, windows_account
    install(app, principal=windows_account())
    app.run(host='127.0.0.1', port=5000, debug=False, use_reloader=False, threaded=True)
