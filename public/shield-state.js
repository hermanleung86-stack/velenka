var previewShieldKey = "velenka-card-" + (new URLSearchParams(location.search).get("id") || "sample") + "-shield";
var previewShields = [
  {name:'未持盾', durability:0},
  {name:'小盾', durability:5},
  {name:'中盾', durability:10},
  {name:'大盾', durability:15},
];

function readPreviewShield() {
  try {
    const shield = JSON.parse(localStorage.getItem(previewShieldKey));
    if (shield && Number.isInteger(shield.level) && shield.level > 0 && previewShields[shield.level]
      && Number.isSafeInteger(shield.current) && Number.isSafeInteger(shield.max)
      && shield.current >= 0 && shield.current <= shield.max) return shield;
  } catch {
    // A missing or unreadable local save leaves the character without a shield.
  }
  return null;
}

function writePreviewShield(level, durability) {
  try {
    if (level) localStorage.setItem(previewShieldKey, JSON.stringify({level,...durability}));
    else localStorage.removeItem(previewShieldKey);
  } catch {
    // Changes still work in the current equipment view without local storage.
  }
}
