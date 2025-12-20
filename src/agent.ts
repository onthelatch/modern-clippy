import type { AgentData } from './types';

export class ModernClippy {
  private element!: HTMLElement;
  public container!: HTMLElement;
  private currentAnimation?: any;
  private queue: (() => void)[] = [];
  private data: AgentData;
  private overlay!: HTMLElement;
  
  constructor(agentData: AgentData) {
    this.data = agentData;
    this.setupDOM();
  }

  private setupDOM() {
    // Create container
    this.container = document.createElement('div');
    this.container.className = 'clippy-agent';
    this.container.style.cssText = `
      position: fixed;
      bottom: 20px;
      right: 20px;
      z-index: 1000;
    `;

    // Create main element
    this.element = document.createElement('div');
    this.element.className = 'clippy-main';
    this.element.style.cssText = `
      position: relative;
      width: ${this.data.framesize[0]}px;
      height: ${this.data.framesize[1]}px;
    `;

    // Create overlay for speech bubbles
    this.overlay = document.createElement('div');
    this.overlay.className = 'clippy-overlay';
    this.overlay.style.cssText = `
      position: absolute;
      top: 0;
      left: 0;
      pointer-events: none;
    `;

    this.container.appendChild(this.element);
    this.container.appendChild(this.overlay);
  }

  public show() {
    document.body.appendChild(this.container);
    this.play('Idle');
  }

  public hide() {
    this.container.remove();
  }

  public async play(animationName: string, holdDuration: number = 0): Promise<void> {
    const animation = this.data.animations[animationName];
    if (!animation) {
      console.error(`Animation ${animationName} not found`);
      return;
    }

    // Function to execute the animation sequence: forward -> reverse -> idle
    const runAnimationSequence = async () => {
      // 1. Play forward
      await this.playAnimation(animation.frames);

      // Hold if requested and if it's not a single-frame animation (like Idle)
      if (holdDuration > 0 && animation.frames.length > 1) {
        await new Promise((resolve) => setTimeout(resolve, holdDuration));
      }

      // 2. Play reverse (if it's not a single frame/idle animation and has multiple frames)
      if (animation.frames.length > 1) {
        // Create reversed frames (excluding the last one to avoid double-play of the peak frame)
        const reversedFrames = [...animation.frames].reverse().slice(1);
        if (reversedFrames.length > 0) {
           await this.playAnimation(reversedFrames);
        }
      }

      // 3. Return to Idle state explicitly
      const idleAnimation = this.data.animations['Idle'];
      if (idleAnimation && idleAnimation.frames.length > 0) {
        this.renderFrame(idleAnimation.frames[0]);
      }
    };

    const processNextInQueue = () => {
      if (this.queue.length > 0) {
        const next = this.queue.shift();
        next?.();
      }
    };

    if (this.currentAnimation) {
      if (animation.useQueue) {
        return new Promise((resolve) => {
          this.queue.push(async () => {
            await runAnimationSequence();
            processNextInQueue();
            resolve();
          });
        });
      } else {
        clearTimeout(this.currentAnimation);
        this.currentAnimation = undefined;
      }
    }

    return runAnimationSequence().then(() => {
        processNextInQueue();
    });
  }

  private async playAnimation(frames: any[]): Promise<void> {
    return new Promise((resolve) => {
      let frameIndex = 0;

      const animate = () => {
        const frame = frames[frameIndex];
        this.renderFrame(frame);

        frameIndex++;

        if (frameIndex < frames.length) {
          this.currentAnimation = setTimeout(animate, frame.duration);
        } else {
          this.currentAnimation = undefined;
          resolve();
        }
      };

      animate();
    });
  }

  private renderFrame(frame: any) {
    const { imageMap, position } = frame;
    this.element.style.cssText = `
      position: relative;
      width: ${imageMap.width}px;
      height: ${imageMap.height}px;
      background-image: url(${imageMap.source});
      background-position: -${imageMap.x}px -${imageMap.y}px;
      transform: translate(${position.x}px, ${position.y}px);
    `;
  }

  public speak(text: string, duration = 3000) {
    const bubble = document.createElement('div');
    bubble.className = 'clippy-bubble';
    bubble.style.cssText = `
      position: absolute;
      background: #ffffcc;
      border: 1px solid black;
      border-radius: 5px;
      padding: 8px;
      max-width: 500px;
      width: max-content;
      bottom: 100%;
      right: 0;
      margin-bottom: 20px;
      opacity: 0;
      transition: opacity 0.3s;
      box-shadow: 2px 2px 5px rgba(0,0,0,0.2);
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      font-size: 14px;
      color: black;
    `;
    bubble.textContent = text;

    // Create tail
    const tail = document.createElement('div');
    tail.style.cssText = `
      position: absolute;
      bottom: -10px;
      right: 20px;
      width: 0;
      height: 0;
      border-left: 10px solid transparent;
      border-right: 0 solid transparent;
      border-top: 10px solid black;
    `;

    // Create inner tail (for border effect)
    const tailInner = document.createElement('div');
    tailInner.style.cssText = `
      position: absolute;
      bottom: -8px;
      right: 21px;
      width: 0;
      height: 0;
      border-left: 8px solid transparent;
      border-right: 0 solid transparent;
      border-top: 8px solid #ffffcc;
    `;

    bubble.appendChild(tail);
    bubble.appendChild(tailInner);

    this.overlay.appendChild(bubble);
    requestAnimationFrame(() => {
      bubble.style.opacity = '1';
    });

    setTimeout(() => {
      bubble.style.opacity = '0';
      setTimeout(() => bubble.remove(), 300);
    }, duration);
  }

  public moveTo(x: number, y: number, duration = 1000) {
    const startX = parseInt(this.container.style.right) || 20;  // Default if not set
    const startY = parseInt(this.container.style.bottom) || 20; // Default if not set
    
    const animation = this.container.animate([
      { right: `${startX}px`, bottom: `${startY}px` },
      { right: `${x}px`, bottom: `${y}px` }
    ], {
      duration,
      easing: 'ease-in-out',
      fill: 'forwards'
    });

    animation.onfinish = () => {
      this.container.style.right = `${x}px`;
      this.container.style.bottom = `${y}px`;
    };

    // For immediate positioning, update styles right away if duration is 0
    if (duration === 0) {
      this.container.style.right = `${x}px`;
      this.container.style.bottom = `${y}px`;
    }
}
}