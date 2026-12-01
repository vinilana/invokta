---
name: refund-policy
description: Decide whether an order qualifies for a refund before calling orders_refund.
---

# Refund policy

Check the order age and amount, then call `orders_refund` only when
[the limits](references/limits.md) allow it.
