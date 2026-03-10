const { EventEmitter } = require('events');

class IntegrationEventBus extends EventEmitter {
  emitEvent(type, payload = {}) {
    const event = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
      type,
      timestamp: new Date().toISOString(),
      ...payload,
    };
    this.emit(type, event);
    this.emit('event', event);
    return event;
  }
}

module.exports = { IntegrationEventBus };
