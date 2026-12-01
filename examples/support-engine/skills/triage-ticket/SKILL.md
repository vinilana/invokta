---
name: triage-ticket
description: Triage a support ticket by classifying it with support_classify-ticket and routing it to the right queue. Use when a user asks what to do with a ticket ID.
---

# Triage a support ticket

1. Call the `support_classify-ticket` tool with the ticket ID, for example
   `{ "ticketId": "T-100" }`.
2. Route the ticket with the category it returns, using
   [the routing table](references/routing.md).
3. When `confidence` is below 0.6, do not route automatically: summarize the
   `rationale` and ask a person to confirm the category.

If the tool reports the `TICKET_NOT_FOUND` domain error, tell the user that the
ticket ID does not exist and ask for the correct one. Do not retry with a
guessed ID.
