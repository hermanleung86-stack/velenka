# Filler28 fix
28 accounts (filler28-accounts.json, no password set - assign on import) + 28 cards src/data/hub/cards/. Images public/assets/filler28/*.webp. Head-body 6.60-6.83, fullbody 1150px same height. Import: copy src+public into Grok, seed accounts from json.

Images pushed as .webp.b64 (GitHub connector is UTF-8 only). Run: node scripts/decode-filler28-images.mjs to restore public/assets/filler28/*.webp before seeding.
