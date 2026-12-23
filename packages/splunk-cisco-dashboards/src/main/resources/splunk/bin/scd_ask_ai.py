"""Ask AI transport. Never forward Splunk credentials, results or provider diagnostics."""
import http.client
import ipaddress
import json
import re
import socket
import ssl
from urllib.parse import quote

import splunk.rest as rest
from splunk.persistconn.application import PersistentServerConnectionApplication

BASE = "/servicesNS/nobody/splunk-cisco-dashboards/"
MAX_BYTES = 512 * 1024
MODEL = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.:/-]{0,150}")
PROBE = "Splunk connection test. Using the demo index, how many events did each host report? Return only a single line of simple Splunk SPL starting with index=demo and using the stats command. No aliases, markdown or explanation."
PROBES = {field: PROBE.replace("each host", "each " + field)
          for field in ("host", "source", "sourcetype")}


def _read(path, token):
    if not token:
        raise PermissionError()
    response, data = rest.simpleRequest(path, sessionKey=token, getargs={"output_mode": "json"}, rawResult=True)
    if response.status != 200:
        raise PermissionError()
    return json.loads(data)["entry"][0]["content"]


def _https(host):
    # Resolve once. Pin the verified public address while retaining TLS hostname checks.
    if not re.fullmatch(r"(?:[a-z0-9][a-z0-9-]{0,62}\.)+[a-z]{2,63}", host):
        raise ValueError()
    addresses = socket.getaddrinfo(host, 443, socket.AF_INET, socket.SOCK_STREAM)
    if not addresses or any(not ipaddress.ip_address(item[4][0]).is_global
                            or ipaddress.ip_address(item[4][0]).is_multicast for item in addresses):
        raise ValueError()
    connection = http.client.HTTPSConnection(host, timeout=50, context=ssl.create_default_context())
    address = addresses[0][4]
    connection._create_connection = lambda *args, **kwargs: socket.create_connection(address, timeout=50)
    return connection


def _request(path, body=None, host=None, key=None):
    headers = {"Accept": "application/json"}
    if key:
        headers["Authorization"] = "Bearer " + key
    if body is not None:
        headers["Content-Type"] = "application/json"
    conn = _https(host) if host else http.client.HTTPConnection("127.0.0.1", 11434, timeout=50)
    try:
        conn.request("GET" if body is None else "POST", path,
                     None if body is None else json.dumps(body).encode(), headers)
        response = conn.getresponse()
        if response.status != 200:
            raise OSError()
        raw = response.read(MAX_BYTES + 1)
        if len(raw) > MAX_BYTES:
            raise OSError()
        data = json.loads(raw)
        if not isinstance(data, dict) or data.get("error"):
            raise OSError()
        return data
    finally:
        conn.close()


def _local_models():
    models = _request("/api/tags")["models"]
    return ["ollama:" + m["name"] for m in models if MODEL.fullmatch(m["name"])
            and not m.get("remote_host") and not m.get("remote_model") and "cloud" not in m["name"].lower()]


def _hosted_id(config):
    host = config.get("api_host", "").strip().lower()
    model = config.get("api_model", "").strip()
    if host and MODEL.fullmatch(model):
        return "openai:" + host + ":" + model
    return None


def _hosted_completion(host, model, prompt, key):
    data = _request("/v1/chat/completions", {
        "model": model, "messages": [{"role": "user", "content": prompt}],
        "stream": False, "temperature": 0, "max_tokens": 4096,
    }, host, key)
    choice = data["choices"][0]
    if choice["finish_reason"] != "stop":
        raise OSError()
    return choice["message"]["content"]


def _setup_hosted(data, user):
    # As in Insights Suite's LLM catalog, credentials live in storage/passwords.
    # Create only, with the signed-in administrator's permissions. A new
    # connection can never rotate a key used by an existing connection.
    if set(data) - {"sample"} != {"action", "host", "model", "secret"}:
        raise ValueError()
    host, model, secret = data["host"], data["model"], data["secret"]
    if (not isinstance(host, str) or len(host) > 253
            or not re.fullmatch(r"(?:[a-z0-9][a-z0-9-]{0,62}\.)+[a-z]{2,63}", host)
            or not isinstance(model, str) or not MODEL.fullmatch(model)
            or not isinstance(secret, str) or not re.fullmatch(r"[!-~]{1,4096}", secret)):
        raise ValueError()
    field = data.get("sample", "host")
    if not isinstance(field, str) or field not in PROBES:
        raise ValueError()
    answer = _hosted_completion(host, model, PROBES[field], secret)
    if not isinstance(answer, str) or not answer.strip():
        raise OSError()
    # Never echo arbitrary endpoint output (or an echoed key) back to the client.
    sample = re.sub(r"^```(?:spl|splunk)?\s*|\s*```$", "", answer.strip(), flags=re.I)
    if not re.fullmatch(r'(?:search\s+)?index\s*=\s*(?:demo|"demo")\s*\|\s*stats\s+count\s+by\s+' + field, sample, re.I):
        return {"verified": False, "sample_failed": True}
    if data["action"] == "save_hosted":
        response, _ = rest.simpleRequest(
            BASE + "storage/passwords", sessionKey=user, method="POST",
            postargs={"realm": "ssne_ask_ai", "name": host, "password": secret},
            getargs={"output_mode": "json"}, rawResult=True)
        if response.status not in (200, 201):
            raise OSError()
    return {"verified": True, "sample_valid": True}


def _supports_effort(model_id):
    return model_id.split(":", 2)[:2] == ["ollama", "gpt-oss"]


def _complete(model_id, prompt, config, token, effort="low"):
    messages = [{"role": "user", "content": prompt}]
    if model_id.startswith("ollama:") and model_id in _local_models():
        body = {"model": model_id[7:], "messages": messages, "stream": False,
                "options": {"temperature": 0, "num_predict": 4096}}
        if prompt not in PROBES.values():
            body["format"] = "json"
        if model_id[7:].startswith("gpt-oss"):
            body["think"] = effort
        response = _request("/api/chat", body)
        if response.get("done") is not True or response.get("done_reason", "stop") != "stop":
            raise OSError()
        text = response["message"]["content"]
    elif model_id == _hosted_id(config):
        _, host, model = model_id.split(":", 2)
        credential = "ssne_ask_ai:" + host + ":"
        secret = _read(BASE + "storage/passwords/" + quote(credential, safe=""), token)
        if secret.get("realm") != "ssne_ask_ai" or secret.get("username") != host or not secret.get("clear_password"):
            raise PermissionError()
        text = _hosted_completion(host, model, prompt, secret["clear_password"])
    else:
        raise PermissionError()
    if not isinstance(text, str) or not text.strip() or len(text) > 65536:
        raise OSError()
    return text


def _source_hints(query, user):
    # Use the caller's session for the local MCP Server metadata endpoint.
    # Never use the app's system token or return counts and saved definitions.
    index = query.get("index", "")
    start, end = query.get("earliest", ""), query.get("latest", "")
    boundary = r"(?:now|[0-9]{1,11}(?:[.][0-9]+)?|-[0-9]{1,6}[smhdw](?:@[smhdw])?)"
    if (not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_-]{0,79}", index)
            or not all(re.fullmatch(boundary, value) for value in (start, end))
            or start in ("0", "now")):
        return []
    args = dict(index=index, earliest_time=start, latest_time=end, count="20", output_mode="json")
    response, data = rest.simpleRequest("/services/mcp_sourcetypes", sessionKey=user,
                                        getargs=args, rawResult=True, timeout=2)
    if response.status != 200 or len(data) > MAX_BYTES:
        return []
    hints = []
    for entry in json.loads(data)["entry"][:20]:
        row = entry["content"]
        name = row.get("sourcetype")
        if (row.get("index_scope") == [index] and isinstance(name, str)
                and re.fullmatch(r"[a-zA-Z_][a-zA-Z0-9_:.-]{0,79}", name) and name not in hints):
            hints.append(name)
    return hints


def _serve(request):
    user = request.get("session", {}).get("authtoken")
    context = _read("/services/authentication/current-context", user)
    admin = bool({"admin", "sc_admin"}.intersection(context.get("roles", [])))
    if not admin and "ssne_use_ask_ai" not in context.get("capabilities", []):
        raise PermissionError()
    token = request.get("system_authtoken")
    config = _read(BASE + "configs/conf-ask_ai/model", token)
    active = config.get("provider") == "standalone" and str(config.get("enabled")).lower() in ("true", "1")
    selected = config.get("standalone_model", "") if active else ""
    approved = [selected] if selected else []
    if selected and _supports_effort(selected):
        for item in config.get("additional_standalone_models", "").split(","):
            item = item.strip()
            if re.fullmatch(r"ollama:gpt-oss:[a-zA-Z0-9_.-]+", item) and item not in approved:
                approved.append(item)
    if request["method"] == "GET":
        query = dict(request.get("query") or [])
        if query.get("source_hints") == "1":
            if ("mcp_tool_execute" not in context.get("capabilities", [])
                    or str(config.get("enabled")).lower() not in ("true", "1")):
                return {"hints": []}
            try:
                return {"hints": _source_hints(query, user)}
            except Exception:
                # Optional app missing, inaccessible, or slow. Keep normal discovery.
                return {"hints": []}
        ids = approved
        if admin and dict(request.get("query") or []).get("discover") == "1":
            ids = []
            hosted = _hosted_id(config)
            if hosted:
                ids.append(hosted)
            try:
                ids.extend(_local_models())
            except (OSError, http.client.HTTPException, ValueError, KeyError):
                if not ids:
                    raise OSError()
        if selected and _supports_effort(selected) and query.get("selected") == "1":
            return {"models": ids, "reasoning_model": selected, "reasoning_models": approved}
        return {"models": ids}
    if request["method"] != "POST":
        raise ValueError()
    raw = request["payload"]
    if len(raw) > 180000:
        raise ValueError()
    data = json.loads(raw)
    if isinstance(data, dict) and data.get("action") in ("test_hosted", "save_hosted"):
        if not admin:
            raise PermissionError()
        return _setup_hosted(data, user)
    if not isinstance(data, dict) or set(data) - {"reasoning"} != {"model", "prompt", "test"}:
        raise ValueError()
    model, prompt = data["model"], data["prompt"]
    if not isinstance(model, str) or not model or not isinstance(prompt, str) or not prompt.strip() or len(prompt) > 14000:
        raise ValueError()
    if data["test"] is True and admin:
        prompt = prompt if prompt in PROBES.values() else PROBE
    elif data["test"] is not False or model not in approved:
        raise PermissionError()
    if "reasoning" in data and (data["test"] or not _supports_effort(model)
                                or data["reasoning"] not in ("low", "medium", "high")):
        raise ValueError()
    return {"response": _complete(model, prompt, config, token, data.get("reasoning", "low"))}


class AskAiHandler(PersistentServerConnectionApplication):
    def __init__(self, _command_line, _command_arg):
        PersistentServerConnectionApplication.__init__(self)

    def handle(self, in_string):
        try:
            return {"status": 200, "payload": _serve(json.loads(in_string))}
        except PermissionError:
            return {"status": 403, "payload": {"error": "Ask AI access unavailable."}}
        except Exception:
            return {"status": 502, "payload": {"error": "Check the configured model connection."}}
