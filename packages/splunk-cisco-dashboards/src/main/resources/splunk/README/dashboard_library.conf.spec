# Dashboard Manager library visibility for shared dashboards in this app.
[library]
schema_version = <integer>
* Configuration version. Use 1.

[view.<dashboard_id>]
hidden = <boolean>
* Hide the dashboard in Dashboard Manager. Defaults to false.
* This does not change dashboard access, private copies or direct links.
