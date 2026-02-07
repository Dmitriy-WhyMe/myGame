export interface WSMessage {
  type: string;
  data?: any;
  timestamp?: number;
}

type ConnectionState = 'disconnected' | 'connecting' | 'connected';

class WSService {
  private ws: WebSocket | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private connectionCallbacks: ((connected: boolean) => void)[] = [];
  private messageCallbacks = new Map<string, ((data: any) => void)[]>();

  private lastServerUrl: string | undefined;

  connect(serverUrl = 'ws://localhost:8080/ws'): void {
    this.lastServerUrl = serverUrl;

    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.ws.url === serverUrl) {
      return;
    }

    if (
      this.ws &&
      this.ws.readyState === WebSocket.CONNECTING &&
      this.ws.url === serverUrl
    ) {
      return;
    }

    // иначе — переподключаемся
    this.disconnect();

    console.log('🔗 Подключение:', serverUrl);

    try {
      this.ws = new WebSocket(serverUrl);
      this.setupEventListeners();
    } catch (error) {
      console.error('❌ Ошибка:', error);
      this.attemptReconnect(serverUrl);
    }
  }

  private setupEventListeners(): void {
    if (!this.ws) return;

    this.ws.onopen = () => {
      console.log('✅ Подключено');
      this.reconnectAttempts = 0;
      this.notifyConnectionChange(true);

      // Запрашиваем состояние
      setTimeout(() => this.send('get-game-state'), 100);
    };

    this.ws.onmessage = (event) => {
      try {
        const message: WSMessage = JSON.parse(event.data);
        this.handleMessage(message);
      } catch (error) {
        console.error('❌ Ошибка парсинга:', error);
      }
    };

    this.ws.onclose = (event) => {
      console.log('🔌 Отключено:', {
        code: event.code,
        reason: event.reason,
        wasClean: event.wasClean,
        attempts: this.reconnectAttempts,
      });

      this.notifyConnectionChange(false);

      if (event.code !== 1000 && this.reconnectAttempts < this.maxReconnectAttempts) {
        this.attemptReconnect(this.lastServerUrl);
      }
    };

    this.ws.onerror = (error) => console.error('❌ WS ошибка:', error);
  }

  private attemptReconnect(serverUrl?: string): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) return;

    this.reconnectAttempts++;
    const delay = 2000 * Math.pow(1.5, this.reconnectAttempts - 1);

    console.log(
      `🔄 Переподключение ${this.reconnectAttempts}/${this.maxReconnectAttempts} через ${delay}мс`,
    );

    setTimeout(() => {
      if (!this.ws || this.ws.readyState === WebSocket.CLOSED) {
        this.connect(serverUrl);
      }
    }, delay);
  }

  private handleMessage(message: WSMessage): void {
    const { type, data } = message;
    console.log('📩 Сообщение:', { type, data });

    if (type === 'pong') {
      console.log('🏓 Pong');
      return;
    }

    if (this.messageCallbacks.has(type)) {
      this.messageCallbacks.get(type)!.forEach((cb) => cb(data));
    }

    if (this.messageCallbacks.has('*')) {
      this.messageCallbacks.get('*')!.forEach((cb) => cb({ type, data }));
    }
  }

  send(type: string, data: any = {}): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      console.warn('⚠️ Не подключен:', type);
      return false;
    }

    try {
      this.ws.send(JSON.stringify({ type, data, timestamp: Date.now() }));
      return true;
    } catch (error) {
      console.error('❌ Ошибка отправки:', error);
      return false;
    }
  }

  disconnect(): void {
    if (this.ws) {
      this.ws.close(1000, 'Пользователь отключился');
      this.ws = null;
      this.notifyConnectionChange(false);
    }
  }

  on(type: string, callback: (data: any) => void): () => void {
    if (!this.messageCallbacks.has(type)) {
      this.messageCallbacks.set(type, []);
    }
    this.messageCallbacks.get(type)!.push(callback);

    return () => {
      const callbacks = this.messageCallbacks.get(type);
      if (callbacks) {
        const index = callbacks.indexOf(callback);
        if (index > -1) callbacks.splice(index, 1);
      }
    };
  }

  onConnectionChange(callback: (connected: boolean) => void): () => void {
    this.connectionCallbacks.push(callback);
    return () => {
      const index = this.connectionCallbacks.indexOf(callback);
      if (index > -1) this.connectionCallbacks.splice(index, 1);
    };
  }

  getConnectionState(): ConnectionState {
    if (!this.ws) return 'disconnected';
    switch (this.ws.readyState) {
      case WebSocket.CONNECTING:
        return 'connecting';
      case WebSocket.OPEN:
        return 'connected';
      default:
        return 'disconnected';
    }
  }

  private notifyConnectionChange(connected: boolean): void {
    this.connectionCallbacks.forEach((cb) => cb(connected));
  }
}

export const wsService = new WSService();
