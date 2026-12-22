"""Ordered, acknowledged Case events. The journal is scoped by Task, Case and attempt."""
import hashlib
import json
import re
from datetime import datetime

from taipei_time import TAIPEI


class Interrupted(Exception):
    pass


class CaseError(Exception):
    pass


class PlatformError(Exception):
    pass


SECRET = re.compile(r'password|passwd|token|authorization|cookie|secret|api[-_]?key|credential', re.I)
FIELD = re.compile(r'''(?ix)(?<![\w-])(["']?(?:[\w-]*(?:password|passwd|token|authorization|cookie|secret|api[-_]?key|credential))["']?\s*[:=]\s*)(?:"(?:\\.|[^"\\])*"|'[^']*'|(?:basic\s+|bearer\s+)?[^\s,;&}]+)''')


def secrets(config):
    found = set()
    if isinstance(config, dict):
        for k, v in config.items():
            if SECRET.search(k) and isinstance(v, str) and v:
                found.add(v)
            elif isinstance(v, dict):
                found.update(secrets(v))
    return found


def mask(value, private=()):
    if isinstance(value, dict):
        return {k: '[redacted]' if SECRET.search(str(k)) else mask(v, private)
                for k, v in value.items()}
    if isinstance(value, (tuple, list)):
        if len(value) == 2 and isinstance(value[0], str) and SECRET.search(value[0]) and isinstance(value[1], str):
            return [value[0], '[redacted]']
        return [mask(v, private) for v in value]
    if not isinstance(value, str):
        return value
    for term in sorted(private, key=len, reverse=True):
        if term:
            value = (value.replace(term, '[redacted]') if len(term) >= 4 else
                     re.sub(r'(?<!\w)' + re.escape(term) + r'(?!\w)', '[redacted]', value))
    value = FIELD.sub(r'\1[redacted]', value)
    value = re.sub(r'(?i)(https?://)[^/\s@]+@', r'\1[redacted]@', value)
    return re.sub(r'(?i)(--password[ =]|(?<!\S)(?-i:-P)\s*|Bearer\s+)\S+', r'\1[redacted]', value)


def canonical(data):
    return json.dumps(data, allow_nan=False, sort_keys=True, separators=(',', ':'))


def digest(data):
    return hashlib.sha256(canonical(data).encode()).hexdigest()


CONTROL = {'interruption', 'recovery', 'log_path', 'input_required', 'input_resolved', 'write_resolved'}
KINDS = {'begin', 'step_start', 'step_finish', 'dispose', 'record', 'outcome',
         'cp_start', 'cp_finish', 'observation', 'block', 'command', 'verification',
         'input', 'final', 'fault', 'cleanup_register', 'cleanup_state', 'cleanup_probe'}


class Journal:
    def __init__(self, history, write, private):
        self.write, self.private = write, private
        self.events = []
        self.position = 0
        self.failure = None
        previous = ''
        for row in history:
            if isinstance(row, dict) and row.get('type') in CONTROL and 'serial' not in row:
                continue
            if not isinstance(row, dict) or row.get('type') not in KINDS:
                raise PlatformError('Unrecognized recovery event')
            event = dict(row)
            event.pop('time', None)  # Server commit clock is outside the worker envelope.
            checksum = event.pop('checksum', None)
            if (event.get('serial') != len(self.events)+1 or event.get('previous') != previous
                    or checksum != digest(event)):
                raise PlatformError('Damaged recovery record at event %d' % (len(self.events)+1))
            previous = checksum
            self.events.append(row)
        self.saved = len(self.events)

    def abort(self, error):
        self.failure = self.failure or error
        raise self.failure

    def require(self, condition, message):
        if self.failure:
            raise self.failure
        if not condition:
            self.abort(CaseError(message))

    def peek(self):
        return self.events[self.position] if self.position < self.saved else None

    def accept(self, kind, values, *, generated=None):
        self.require(kind in KINDS, 'Unknown event')
        try:
            if json.loads(canonical(values)) != values:
                self.abort(CaseError('Expected JSON-compatible data'))
            encoded = canonical(mask(values, self.private))
        except (TypeError, ValueError, RecursionError):
            self.abort(CaseError('Expected JSON-compatible data'))
        row = self.peek()
        if row:
            if row['type'] != kind or canonical(row['data']) != encoded:
                self.abort(CaseError(f"Replay diverged at {row['serial']}: expected {row['type']}, got {kind}"))
        else:
            row = dict(type=kind, serial=self.position+1, data=json.loads(encoded),
                       timestamp=datetime.now(TAIPEI).isoformat(timespec='microseconds'),
                       previous=self.events[-1]['checksum'] if self.events else '')
            if generated is not None:
                row['generated'] = mask(generated, self.private)
            row['checksum'] = digest(row)
            try:
                self.write(json.loads(canonical(row)))
            except Interrupted as exc:
                self.abort(exc)
            except Exception as exc:
                self.abort(PlatformError(f'Event persistence failed ({type(exc).__name__})'))
            self.events.append(row)
        self.position += 1
        return row
