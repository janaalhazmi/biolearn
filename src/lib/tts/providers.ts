import "server-only";

export type Voice = { id: string; label: string; lang: "en" | "ar"; provider: "azure" | "elevenlabs" };

const AZURE_VOICES: Voice[] = [
  { id: "en-US-AvaMultilingualNeural", label: "Ava (US, warm)", lang: "en", provider: "azure" },
  { id: "en-US-AndrewMultilingualNeural", label: "Andrew (US, calm)", lang: "en", provider: "azure" },
  { id: "en-GB-SoniaNeural", label: "Sonia (UK)", lang: "en", provider: "azure" },
  // Arabic: native Saudi neural voices first, then multilingual voices that switch
  // smoothly into English for the scientific terms kept in parentheses.
  { id: "ar-SA-HamedNeural", label: "حامد — سعودي", lang: "ar", provider: "azure" },
  { id: "ar-SA-ZariyahNeural", label: "زارية — سعودية", lang: "ar", provider: "azure" },
  { id: "en-US-AvaMultilingualNeural", label: "آفا — متعددة اللغات (أفضل للمصطلحات الإنجليزية)", lang: "ar", provider: "azure" },
  { id: "en-US-AndrewMultilingualNeural", label: "أندرو — متعدد اللغات", lang: "ar", provider: "azure" },
];

const ELEVEN_VOICES: Voice[] = [
  { id: "21m00Tcm4TlvDq8ikWAM", label: "Rachel (calm narrator)", lang: "en", provider: "elevenlabs" },
  { id: "pNInz6obpgDQGcFmaJgB", label: "Adam (deep)", lang: "en", provider: "elevenlabs" },
  { id: "ErXwobaYiN019PkySvjV", label: "Antoni (friendly)", lang: "en", provider: "elevenlabs" },
  { id: "21m00Tcm4TlvDq8ikWAM", label: "راشيل — متعددة اللغات", lang: "ar", provider: "elevenlabs" },
  { id: "pNInz6obpgDQGcFmaJgB", label: "آدم — متعدد اللغات", lang: "ar", provider: "elevenlabs" },
];

export function ttsProvider(): "azure" | "elevenlabs" | null {
  if (process.env.AZURE_SPEECH_KEY && process.env.AZURE_SPEECH_REGION) return "azure";
  if (process.env.ELEVENLABS_API_KEY) return "elevenlabs";
  return null;
}

export function availableVoices(): Voice[] {
  const p = ttsProvider();
  return p === "azure" ? AZURE_VOICES : p === "elevenlabs" ? ELEVEN_VOICES : [];
}

const xml = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);

export async function synthesize(text: string, voice: Voice): Promise<ArrayBuffer> {
  if (voice.provider === "azure") {
    const locale = voice.lang === "ar" ? "ar-SA" : voice.id.slice(0, 5);
    const multilingual = voice.id.includes("Multilingual");
    // Multilingual voices are told the passage is Arabic so they don't read it with an English accent.
    const body = multilingual && voice.lang === "ar" ? `<lang xml:lang="ar-SA">${xml(text)}</lang>` : xml(text);
    const rate = voice.lang === "ar" ? "-2%" : "-4%";
    const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${locale}"><voice name="${voice.id}"><prosody rate="${rate}">${body}</prosody><break time="250ms"/></voice></speak>`;
    const res = await fetch(`https://${process.env.AZURE_SPEECH_REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": process.env.AZURE_SPEECH_KEY!,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-96kbitrate-mono-mp3",
        "User-Agent": "biolearn",
      },
      body: ssml,
    });
    if (!res.ok) throw new Error(`Azure TTS ${res.status}`);
    return res.arrayBuffer();
  }
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice.id}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY!, "Content-Type": "application/json" },
    body: JSON.stringify({
      text,
      model_id: "eleven_multilingual_v2",
      ...(voice.lang === "ar" ? { language_code: "ar" } : {}),
      voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0.15 },
    }),
  });
  if (!res.ok) throw new Error(`ElevenLabs TTS ${res.status}`);
  return res.arrayBuffer();
}
