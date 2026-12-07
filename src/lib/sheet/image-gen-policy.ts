/**
 * Player and GM image generation no longer calls xAI.
 * GPT makes the pictures. This site stores, previews, and applies them.
 * A future provider can replace this function. Do not add an OpenAI image client here.
 *
 * Video: `editMotionFn` in portrait-gen.ts still contains an xAI video call.
 * Whether new AI video stays, and which service it uses, is undecided.
 * Existing saved video keeps playing through the current cutout routes.
 */
export function imageGenerationClosed(): never {
  throw new Error("網站不再呼叫 Grok 生圖。請用已有圖片，或由 GM 上傳 GPT 成品。");
}
