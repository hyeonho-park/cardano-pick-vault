# Contracts

This folder is the Aiken project for Outcome Draw Escrow.

The first validator is intentionally a scaffold. It fixes the datum/redeemer
shape and ownership model before implementing all value-preservation checks.

Required next checks before Preview deployment:

- market output value conservation,
- participant ticket ownership,
- oracle signature on resolution,
- close slot and challenge-window enforcement,
- winner pro-rata claim math,
- sponsor prize draw winner check,
- treasury refund after claim expiry.
