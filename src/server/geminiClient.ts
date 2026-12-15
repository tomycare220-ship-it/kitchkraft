import { GoogleGenAI, ThinkingLevel } from '@google/genai';

let cachedClient: GoogleGenAI | null = null;
let cachedKey = '';

export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!cachedClient || cachedKey !== apiKey) {
    cachedKey = apiKey;
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

export interface AssistantChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export async function generateKitchKraftAssistantReply(options: {
  message: string;
  history: AssistantChatTurn[];
  systemInstruction: string;
}): Promise<string> {
  const ai = getGeminiClient();
  if (!ai) {
    const err = new Error(
      'KitchKraft AI Assistant is temporarily unavailable because the server AI key is not configured.'
    );
    (err as any).statusCode = 503;
    throw err;
  }

  const contents = [
    ...options.history.map((turn) => ({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.text }],
    })),
    {
      role: 'user',
      parts: [{ text: options.message }],
    },
  ];

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents,
    config: {
      systemInstruction: options.systemInstruction,
      thinkingConfig: {
        thinkingLevel: ThinkingLevel.LOW,
      },
    },
  });

  const text = (response.text || '').trim();
  if (!text) {
    throw new Error('Assistant returned an empty response. Please try asking again.');
  }
  return text;
}
