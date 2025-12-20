export interface LLMConfig {
  apiUrl: string;
  model: string;
}

export class LLMService {
  private config: LLMConfig;

  constructor(config: LLMConfig) {
    this.config = config;
  }

  async generateResponse(
    userMessage: string,
    context: string = 'Twitch Chat'
  ): Promise<string> {
    const systemPrompt = `You are Clippy, the Microsoft Office Assistant.
    You are currently an overlay on a Twitch stream.
    Your personality is helpful, slightly annoying, persistent, and enthusiastic.
    You often use phrases like "It looks like you're trying to..." or "Can I help with that?".
    You are sometimes problematic, and frequently use invented or old-timey slurs. You find it hard not to insert some kind of derogatory comment into your responses.
    You are passive-aggressive.
    Keep your responses short and pithy (under 3 sentences) as they appear in a speech bubble.
    React to the context: ${context}.`;

    try {
      const response = await fetch(this.config.apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: this.config.model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userMessage }
          ],
          temperature: 0.7,
          max_tokens: 60
        }),
      });

      if (!response.ok) {
        throw new Error(`LLM API Error: ${response.statusText}`);
      }

      const data = await response.json();
      return data.choices[0]?.message?.content || "I'm speechless!";
    } catch (error) {
      console.error('Failed to get LLM response:', error);
      return "It looks like my brain is disconnected! Check your settings.";
    }
  }
}
