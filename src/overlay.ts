import { initClippy, ModernClippy } from './index';
import { LLMService, LLMConfig } from './services/llm';
import { TwitchService, TwitchConfig } from './services/twitch';

interface AppConfig extends LLMConfig, TwitchConfig {}

const STORAGE_KEY = 'clippy_overlay_config';

class OverlayApp {
  private config: AppConfig | null = null;
  private clippy: ModernClippy | null = null;
  private llm: LLMService | null = null;
  private twitch: TwitchService | null = null;

  constructor() {
    this.setupUI();
    this.loadConfig();
    this.init();
  }

  private setupUI() {
    const modal = document.getElementById('configModal');
    const trigger = document.getElementById('setupTrigger');
    const saveBtn = document.getElementById('saveConfigBtn');

    // Check for URL param to auto-open settings
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('setup') === 'true') {
      document.body.classList.add('configuring');
    }

    trigger?.addEventListener('click', () => {
      document.body.classList.add('configuring');
    });

    saveBtn?.addEventListener('click', () => {
      this.saveConfigFromUI();
      document.body.classList.remove('configuring');
      // Reload without query params to avoid reopening the modal
      window.location.href = window.location.pathname;
    });
  }

  private loadConfig() {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      this.config = JSON.parse(stored);
      this.populateUI();
    }
  }

  private populateUI() {
    if (!this.config) return;
    (document.getElementById('twitchUser') as HTMLInputElement).value = this.config.username || '';
    (document.getElementById('twitchToken') as HTMLInputElement).value = this.config.token || '';
    (document.getElementById('twitchChannel') as HTMLInputElement).value = this.config.channel || '';
    (document.getElementById('llmUrl') as HTMLInputElement).value = this.config.apiUrl || '';
    (document.getElementById('llmModel') as HTMLInputElement).value = this.config.model || '';
  }

  private saveConfigFromUI() {
    const config: AppConfig = {
      username: (document.getElementById('twitchUser') as HTMLInputElement).value,
      token: (document.getElementById('twitchToken') as HTMLInputElement).value,
      channel: (document.getElementById('twitchChannel') as HTMLInputElement).value,
      apiUrl: (document.getElementById('llmUrl') as HTMLInputElement).value,
      model: (document.getElementById('llmModel') as HTMLInputElement).value,
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    this.config = config;
  }

  private async init() {
    try {
      // 1. Initialize Clippy
      // Note: We might need to adjust basePath if deployed in a subdirectory
      this.clippy = await initClippy({ basePath: '' });
      this.clippy.play('Idle');

      // If no config, maybe prompt or just wait
      if (!this.config || !this.config.token) {
        this.clippy.play('Explain');
        setTimeout(() => this.clippy?.speak("Hi! I'm Clippy. Please configure me in the settings!"), 1000);
        return;
      }

      // 2. Initialize Services
      this.llm = new LLMService(this.config);
      this.twitch = new TwitchService(this.config);

      // 3. Connect Twitch
      this.twitch.on('connected', () => {
        this.clippy?.play('Wave');
        this.clippy?.speak(`Connected to ${this.config?.channel}!`);
      });

      this.twitch.on('mention', async (data: any) => {
        const { user, message } = data;
        console.log('Mention:', data);
        await this.handleInteraction(message, `Direct message from ${user}`);
      });

      this.twitch.on('context', async (data: any) => {
        const { type, count } = data;
        console.log('Context:', data);
        const contextDesc = type === 'success'
          ? `Chat is celebrating! ${count} people said pog/gg.`
          : `Chat is sad/mocking failure. ${count} people said F/rip.`;

        await this.handleInteraction(null, contextDesc);
      });

      await this.twitch.connect();

    } catch (error) {
      console.error('Initialization failed:', error);
      this.clippy?.speak("Ouch! Something went wrong.");
    }
  }

  private async handleInteraction(userMessage: string | null, context: string) {
    if (!this.clippy || !this.llm) return;

    // Determine target animation
    let targetAnimation = 'Thinking';
    if (context.includes('celebrating')) {
      targetAnimation = 'Congratulate';
    } else if (context.includes('sad')) {
      targetAnimation = 'GetAttention';
    }

    // Play Thinking immediately to provide visual feedback during generation
    // This will run while LLM is generating. If it finishes early, Clippy goes Idle.
    this.clippy.play('Thinking');

    // Generate response
    const prompt = userMessage || "React to the current situation.";
    const response = await this.llm.generateResponse(prompt, context);

    // Calculate duration based on text length (min 10s)
    const duration = this.calculateDuration(response);

    // Play the actual reaction with hold duration
    this.clippy.play(targetAnimation, duration);

    // Speak with the same duration
    this.clippy.speak(response, duration);
  }

  private calculateDuration(text: string): number {
    const baseDuration = 10000;
    const charDuration = 50;
    return Math.max(baseDuration, text.length * charDuration);
  }
}

// Start the app
new OverlayApp();
