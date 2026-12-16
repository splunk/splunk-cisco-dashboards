[model]
enabled = <boolean>
* Whether the app may use the selected model connection.
* Default: false

provider = <string>
* toolkit (default) uses Splunk AI Toolkit. insights uses the Insights Suite
* for Splunk AI gateway on the same Splunk deployment.

insights_llm_id = <string>
* Connection ID authorized by Insights AI. Provider credentials stay in Insights Suite.

connection = <string>
* The name of an existing LLM connection configured in Splunk AI Toolkit.
* The app stores the name only. Provider credentials are managed in AI Toolkit.
