#!/usr/bin/env python3
"""Compatibility entry point. Symphony has no outbound notifications."""
import json
print(json.dumps({"notification": "DISABLED_BY_OWNER"}))
raise SystemExit(0)
