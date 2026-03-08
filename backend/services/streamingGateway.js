const EventEmitter = require('events');

/**
 * Mock Streaming Gateway (Kafka Emulation)
 * Implements a high-fidelity Topic/Producer/Consumer pattern using EventEmitter.
 * Simulates asynchronous delivery and partitioned topics.
 */
class StreamingGateway extends EventEmitter {
    constructor() {
        super();
        this.topics = new Set(['traffic', 'air_quality', 'transport', 'energy', 'environment', 'system_alerts']);
    }

    /**
     * Emulates Kafka Producer
     * @param {string} topic 
     * @param {object} message 
     */
    async produce(topic, message) {
        if (!this.topics.has(topic)) {
            console.warn(`[Kafka Emulation] Warning: Producing to unknown topic: ${topic}`);
            this.topics.add(topic);
        }

        const payload = {
            topic,
            key: message.sensor_id || 'system',
            value: message,
            timestamp: Date.now(),
            offset: Math.floor(Math.random() * 1000000)
        };

        // Simulate async network latency
        setTimeout(() => {
            this.emit(`topic:${topic}`, payload);
        }, Math.random() * 50); // 0-50ms latency

        return payload;
    }

    /**
     * Emulates Kafka Consumer
     * @param {string} topic 
     * @param {function} callback 
     */
    async consume(topic, callback) {
        this.on(`topic:${topic}`, (data) => {
            callback(data.value, data.metadata = { offset: data.offset, timestamp: data.timestamp });
        });
        console.log(`[Kafka Emulation] Consumer registered for topic: ${topic}`);
    }
}

// Singleton instance
module.exports = new StreamingGateway();
