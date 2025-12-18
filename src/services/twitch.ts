import tmi from 'tmi.js';

export interface TwitchConfig {
  username: string;
  token: string; // OAuth token
  channel: string;
}

export type EventCallback = (type: string, data: any) => void;

export class TwitchService {
  private client: tmi.Client | null = null;
  private config: TwitchConfig;
  private callbacks: EventCallback[] = [];

  // Context Monitoring state
  private messageHistory: { text: string; timestamp: number }[] = [];
  private readonly WINDOW_MS = 10000; // 10 seconds sliding window

  constructor(config: TwitchConfig) {
    this.config = config;
  }

  public async connect() {
    if (this.client) {
      await this.client.disconnect();
    }

    this.client = new tmi.Client({
      identity: {
        username: this.config.username,
        password: this.config.token
      },
      channels: [this.config.channel]
    });

    this.client.on('message', this.handleMessage.bind(this));

    try {
      await this.client.connect();
      console.log('Connected to Twitch!');
      this.emit('connected', { channel: this.config.channel });
    } catch (err) {
      console.error('Failed to connect to Twitch:', err);
      this.emit('error', err);
    }
  }

  public on(event: string, callback: (data: any) => void) {
    this.callbacks.push((type, data) => {
      if (type === event) {
        callback(data);
      }
    });
  }

  private emit(type: string, data: any) {
    this.callbacks.forEach(cb => cb(type, data));
  }

  private handleMessage(target: string, context: tmi.ChatUserstate, msg: string, self: boolean) {
    if (self) return;

    // Direct Mention Detection
    if (msg.toLowerCase().includes('@clippy')) {
      this.emit('mention', { user: context['display-name'], message: msg });
    }

    // Context Monitoring
    this.monitorContext(msg);
  }

  private monitorContext(msg: string) {
    const now = Date.now();
    this.messageHistory.push({ text: msg, timestamp: now });

    // Prune old messages
    this.messageHistory = this.messageHistory.filter(m => now - m.timestamp < this.WINDOW_MS);

    // Analysis
    const recentMessages = this.messageHistory.map(m => m.text.toLowerCase());

    // Check for success/celebration
    const successKeywords = ['pog', 'gg', 'ez', 'clap', 'win'];
    const successCount = recentMessages.filter(text =>
      successKeywords.some(kw => text.includes(kw))
    ).length;

    // Check for failure
    const failKeywords = ['f', 'rip', 'sad', 'lost', 'fail'];
    const failCount = recentMessages.filter(text =>
      failKeywords.some(kw => text.includes(kw))
    ).length;

    // Thresholds
    if (successCount >= 3) { // Lower threshold for testing
      this.emit('context', { type: 'success', count: successCount });
      // Clear history to prevent spamming the event
      this.messageHistory = [];
    } else if (failCount >= 3) {
      this.emit('context', { type: 'fail', count: failCount });
      this.messageHistory = [];
    }
  }
}
