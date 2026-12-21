[model]
enabled = <boolean>
* Whether the app may use the selected model connection.
* Default: false

provider = <string>
* toolkit (default) uses Splunk AI Toolkit. standalone uses the app's own model connection.

standalone_model = <string>
* Model selected after a successful connection test. Do not enter credentials here.

additional_standalone_models = <string>
* Comma-separated approved local Ollama GPT-OSS IDs such as ollama:gpt-oss:120b.
* Only used with a local GPT-OSS default. Leave empty for one model.
* Switching these models preserves chat context on the same local server.

api_host = <string>
* Optional approved public HTTPS hostname only, with /v1/chat/completions on port 443.
* Store its bearer token in Splunk secure storage with realm ssne_ask_ai and this
* lowercase hostname as the username in the splunk-cisco-dashboards app.

api_model = <string>
* OpenAI-compatible chat model identifier at api_host.

connection = <string>
* The name of an existing LLM connection configured in Splunk AI Toolkit.
* The app stores the name only. Provider credentials are managed in AI Toolkit.

additional_connections = <string>
* Comma-separated additional AI Toolkit connection names approved for Ask AI.
* The connection setting remains the default. Leave empty for one connection.
* Set model and supported reasoning effort in AI Toolkit. Do not store credentials here.
