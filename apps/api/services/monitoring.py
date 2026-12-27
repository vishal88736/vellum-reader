"""Opt-in hosted error monitoring with document content excluded from events."""

from __future__ import annotations


def scrub_event(event, hint):
    event.pop("request", None)
    event.pop("breadcrumbs", None)
    event.pop("user", None)
    event.pop("extra", None)
    event.pop("logentry", None)
    for exception in event.get("exception", {}).get("values", []):
        exception["value"] = "Error details omitted; inspect server logs."
        for frame in exception.get("stacktrace", {}).get("frames", []):
            frame.pop("vars", None)
    return event


def configure_monitoring(settings):
    if not settings.sentry_dsn:
        return
    import sentry_sdk

    sentry_sdk.init(
        dsn=settings.sentry_dsn,
        environment=settings.env,
        send_default_pii=False,
        include_local_variables=False,
        max_request_body_size="never",
        before_send=scrub_event,
        traces_sample_rate=0.0,
    )
