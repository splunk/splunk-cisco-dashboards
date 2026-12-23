"""Offline transport and authorization contracts using the workspace Splunk stubs."""
import importlib.util
import json
from pathlib import Path
import runpy
import unittest
from unittest.mock import patch, MagicMock

runpy.run_path(str(Path(__file__).with_name("workspaceRestHandler.test.py")))
app = Path(__file__).resolve().parents[1] / "src/main/resources/splunk"
spec = importlib.util.spec_from_file_location("gateway", app / "bin/scd_ask_ai.py")
gateway = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gateway)
LOCAL = "ollama:local:1"
HOST = "example.org"
REMOTE = "openai:example.org:chat"


class GatewayTest(unittest.TestCase):
    def setUp(self):
        self.config = dict(provider="standalone", enabled="1", standalone_model=LOCAL)
        self.user = dict(capabilities=["ssne_use_ask_ai"])
        self.credential = dict(username=HOST, realm="ssne_ask_ai", clear_password="fixture")
        self.handler = gateway.AskAiHandler(None, None)
        reader = patch.object(gateway, "_read", side_effect=self.read)
        reader.start()
        self.addCleanup(reader.stop)
        transport = patch.object(gateway, "_request", side_effect=self.send)
        self.send_mock = transport.start()
        self.addCleanup(transport.stop)
        self.tags = [{"name": "local:1"}, {"name": "hosted", "remote_host": "remote"},
                     {"name": "example:cloud"}]
        self.done = True

    def read(self, path, token):
        if path.endswith("current-context"):
            self.assertEqual(token, "caller")
            return self.user
        self.assertEqual(token, "system")
        if path.startswith(gateway.BASE + "storage/passwords/"):
            self.assertEqual(path, gateway.BASE + "storage/passwords/ssne_ask_ai%3Aexample.org%3A")
            return self.credential
        self.assertEqual(path, gateway.BASE + "configs/conf-ask_ai/model")
        return self.config

    def send(self, path, body=None, host=None, key=None):
        if path == "/api/tags":
            return {"models": self.tags}
        if path == "/api/chat":
            return {"done": self.done, "message": {"content": "answer"}}
        self.assertEqual((path, host, key), ("/v1/chat/completions", HOST, "fixture"))
        return {"choices": [{"message": {"content": "index=demo | stats count by host" if body["messages"][0]["content"] == gateway.PROBE else "answer"}, "finish_reason": "stop"}]}

    def request(self, method="POST", **params):
        data = dict(model=LOCAL, prompt="demo", test=False)
        data.update(params)
        return self.handler.handle(json.dumps(dict(session=dict(authtoken="caller"),
            system_authtoken="system", method=method, query=[["discover", "1"]], payload=json.dumps(data))))

    def test_scoped_metadata_uses_caller_and_only_returns_safe_names(self):
        def lookup(index="payments"):
            return gateway._serve(dict(session=dict(authtoken="caller"), system_authtoken="system",
                method="GET", query=dict(source_hints="1", index=index, earliest="-24h@h", latest="now")))
        with patch.object(gateway.rest, "simpleRequest", create=True) as call:
            self.assertEqual(lookup(), {"hints": []})
            self.user["capabilities"].append("mcp_tool_execute")
            self.assertEqual(lookup("*"), {"hints": []})
            call.assert_not_called()
            call.return_value = MagicMock(status=200), json.dumps({"entry": [
                {"content": dict(index_scope=[idx], sourcetype=name, definitions=["private"])}
                for idx, name in [("payments", "pay:log"), ("other", "wrong"), ("payments", "bad | delete")]]})
            self.assertEqual(lookup(), {"hints": ["pay:log"]})
            self.assertEqual(call.call_args.kwargs["sessionKey"], "caller")
            call.side_effect = TimeoutError()
            self.assertEqual(lookup(), {"hints": []})

    def test_effort_only_for_selected_local_gpt_oss(self):
        model = "ollama:gpt-oss:20b"
        self.assertNotEqual(self.request(reasoning="high")["status"], 200)
        self.assertNotEqual(self.request(model=model, reasoning="high")["status"], 200)
        self.config["standalone_model"] = model
        self.tags.append({"name": "gpt-oss:20b"})
        info = gateway._serve(dict(session=dict(authtoken="caller"), system_authtoken="system",
                                   method="GET", query=dict(selected="1")))
        self.assertEqual(info["reasoning_model"], model)
        for bad in ["max", "High", None, {}, True]:
            self.assertNotEqual(self.request(model=model, reasoning=bad)["status"], 200)
        self.assertEqual(self.send_mock.call_count, 0)
        for level in ("low", "medium", "high"):
            self.assertEqual(self.request(model=model, reasoning=level)["status"], 200)
            self.assertEqual(self.send_mock.call_args.args[1]["think"], level)
        self.assertEqual(self.request(model=model)["status"], 200)
        self.assertEqual(self.send_mock.call_args.args[1]["think"], "low")

    def test_local_model_approval_and_revocation(self):
        small, large = "ollama:gpt-oss:20b", "ollama:gpt-oss:120b"
        self.tags.extend([{"name": small[7:]}, {"name": large[7:]}])
        self.config["additional_standalone_models"] = f" {large}, {small}, {large}, {REMOTE}, {LOCAL}"
        self.assertNotEqual(self.request(model=large)["status"], 200)
        self.config["standalone_model"] = small
        info = gateway._serve(dict(session=dict(authtoken="caller"), system_authtoken="system",
                                   method="GET", query=dict(selected="1")))
        self.assertEqual(info["models"], [small, large])
        self.assertEqual(info["reasoning_models"], [small, large])
        self.assertNotEqual(self.request(model=LOCAL)["status"], 200)
        for model in (large, small):
            for level in ("low", "medium", "high"):
                self.assertEqual(self.request(model=model, reasoning=level)["status"], 200)
                body = self.send_mock.call_args.args[1]
                self.assertEqual((body["model"], body["think"]), (model[7:], level))
        self.config["additional_standalone_models"] = ""
        self.assertNotEqual(self.request(model=large, reasoning="high")["status"], 200)

    def test_permission_rechecked_for_each_request(self):
        self.assertEqual(self.request()["payload"], {"response": "answer"})
        self.user.clear()
        self.assertEqual(self.request()["status"], 403)
        self.assertEqual(self.request("GET")["status"], 403)
        self.assertEqual(self.send_mock.call_count, 2)

    def test_admin_discovery_excludes_cloud_and_forces_fixed_probe(self):
        self.user = {"roles": ["sc_admin"]}
        self.config["provider"] = "toolkit"
        self.assertEqual(self.request("GET")["payload"], {"models": [LOCAL]})
        self.assertEqual(self.request()["status"], 403)
        self.assertEqual(self.request(test=True)["status"], 200)
        self.assertEqual(self.send_mock.call_args.args[1]["messages"][0]["content"], gateway.PROBE)
        for field in ("source", "sourcetype"):
            prompt = gateway.PROBES[field]
            self.assertEqual(self.request(test=True, prompt=prompt)["status"], 200)
            self.assertEqual(self.send_mock.call_args.args[1]["messages"][0]["content"], prompt)

    def test_unapproved_model_or_request_never_reaches_provider(self):
        for params in [dict(test=True), dict(test="true"), dict(model=REMOTE), dict(prompt="x"*14001),
                       dict(host="unapproved"), dict(model="ollama:other")]:
            self.assertNotEqual(self.request(**params)["status"], 200)
        self.config["enabled"] = "0"
        self.assertEqual(self.request()["status"], 403)
        self.send_mock.assert_not_called()

    def test_unavailable_model_or_truncation_never_returns_partial_text(self):
        self.done = False
        self.assertEqual(self.request()["status"], 502)
        self.tags = []
        self.assertEqual(self.request()["status"], 403)
        self.send_mock.side_effect = RuntimeError("sensitive")
        self.assertNotIn("sensitive", str(self.request()))

    def test_hosted_model_uses_only_host_bound_credential(self):
        self.config.update(standalone_model=REMOTE, api_host=HOST, api_model="chat")
        self.assertEqual(self.request(model=REMOTE)["payload"], {"response": "answer"})
        self.credential["username"] = "other"
        self.assertEqual(self.request(model=REMOTE)["status"], 403)
        self.assertEqual(self.send_mock.call_count, 1)

    def test_setup_only_takes_admin_fixed_probe_and_creates_a_host_bound_secret(self):
        def setup(**overrides):
            data = dict(action="test_hosted", host=HOST, model="chat", secret="fixture")
            data.update(overrides)
            return gateway._serve(dict(session=dict(authtoken="caller"),
                system_authtoken="system", method="POST", payload=json.dumps(data)))

        with patch.object(gateway.rest, "simpleRequest", create=True) as call:
            with self.assertRaises(PermissionError):
                setup()
            self.user = {"roles": ["admin"]}
            for params in [dict(prompt="injected"), dict(sample="host | delete"), dict(host="local/test"), dict(secret="a\nb"), dict(model="")]:
                with self.assertRaises(ValueError):
                    setup(**params)
            self.send_mock.assert_not_called()
            with patch.object(gateway, "_hosted_completion", return_value="index=demo | stats count by host | delete"):
                self.assertTrue(setup(action="save_hosted")["sample_failed"])
                call.assert_not_called()
            self.assertEqual(setup(), {"verified": True, "sample_valid": True})
            self.assertEqual(self.send_mock.call_args.args[1]["messages"][0]["content"], gateway.PROBE)
            call.assert_not_called()
            call.return_value = (MagicMock(status=201), b"")
            self.assertEqual(setup(action="save_hosted"), {"verified": True, "sample_valid": True})
            self.assertEqual(call.call_args.args, (gateway.BASE + "storage/passwords",))
            self.assertEqual(call.call_args.kwargs["sessionKey"], "caller")
            self.assertEqual(call.call_args.kwargs["postargs"],
                             {"name": HOST, "realm": "ssne_ask_ai", "password": "fixture"})
            call.reset_mock()
            self.send_mock.side_effect = TimeoutError()
            with self.assertRaises(TimeoutError):
                setup(action="save_hosted")
            call.assert_not_called()

    def test_private_addresses_and_redirects_refused(self):
        with patch.object(gateway.socket, "getaddrinfo", return_value=[(0, 0, 0, 0, ("127.0.0.1", 443))]):
            for host in ["bad/path", "127.0.0.1", HOST]:
                with self.assertRaises(ValueError):
                    gateway._https(host)
        with patch.object(gateway, "_request", new=real_request), patch.object(gateway, "_https") as conn:
            response = MagicMock(status=302)
            conn.return_value.getresponse.return_value = response
            with self.assertRaises(OSError):
                gateway._request("/v1/chat/completions", {}, HOST, "fixture")
            conn.return_value.close.assert_called_once()
            response.read.assert_not_called()


real_request = gateway._request
if __name__ == "__main__":
    import sys
    if sys.argv[1:] == ["--live-local"]:
        # Real provider transport with isolated local authorization, never a hosted endpoint.
        payload = json.load(sys.stdin)
        model = payload["model"]
        if not model.startswith("ollama:"):
            raise ValueError("Only a local Ollama model is allowed")
        config = {"provider": "standalone", "enabled": "1", "standalone_model": model}
        with patch.object(gateway, "_read", side_effect=[{"capabilities": ["ssne_use_ask_ai"]}, config]):
            print(json.dumps(gateway._serve({"method": "POST", "session": {"authtoken": "fixture"},
                                             "payload": json.dumps(payload)})))
    else:
        unittest.main()
